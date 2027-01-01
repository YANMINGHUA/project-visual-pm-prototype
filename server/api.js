/* =====================================================================
 * server/api.js — REST 接口与权限校验
 * 权限口径与前端 PM_AUTH 保持一致：
 *   pmo / admin  → 全部项目全权
 *   pm           → 项目负责人或被指派为「项目经理」的成员：维护成员 / 任务 / 提交变更
 *   member       → 项目组成员：协作任务、评论
 *   viewer       → 观察者：只读，任何写操作返回 403
 * 读接口按身份过滤可见项目，任务随项目一起过滤。
 * ===================================================================== */
'use strict';

const db = require('./db');

function fail(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}
function needAuth(user) {
  if (!user) { throw fail(401, '未登录或登录状态已过期，请重新登录'); }
  return user;
}
function isPMO(user) { return !!user && (user.role === 'pmo' || user.role === 'admin'); }

/* 与前端 PM_AUTH.projectRole 同构 */
function roleOf(user, project) {
  if (!user || !project) { return null; }
  if (isPMO(user)) { return 'pmo'; }
  const pmId = project.pmId || project.ownerId;
  if (pmId === user.id) { return 'pm'; }
  const roles = project.memberRoles || {};
  const explicit = roles[user.id];
  if (explicit === 'none') { return null; }
  if (explicit === 'viewer') { return 'viewer'; }
  if (explicit === 'pm') { return 'pm'; }
  if ((project.memberIds || []).indexOf(user.id) >= 0) { return 'member'; }
  return null;
}
function canManageMembers(user, project) {
  if (isPMO(user)) { return true; }
  return roleOf(user, project) === 'pm';
}
function canEditTask(user, task, project) {
  const role = roleOf(user, project);
  if (!role) { return false; }
  if (role === 'viewer') { return false; }
  if (role === 'pmo' || role === 'pm') { return true; }
  return task.ownerId === user.id || (task.assigneeIds || []).indexOf(user.id) >= 0;
}
function visibleProjectIds(user, projects, tasks) {
  const all = {};
  projects.forEach(function (p) { all[p.id] = true; });
  if (isPMO(user)) { return all; }
  const ids = {};
  projects.forEach(function (p) {
    if (roleOf(user, p)) { ids[p.id] = true; }
  });
  /* 任务负责人 / 参与人同样视为可见（与前端 projectMemberIds 口径一致） */
  (tasks || []).forEach(function (t) {
    if (t.ownerId === user.id || (t.assigneeIds || []).indexOf(user.id) >= 0) { ids[t.projectId] = true; }
  });
  return ids;
}
function activeDelegation(delegatorId, delegateId) {
  const today = (db.getMeta() || {}).today || '2026-12-24';
  return db.listDelegations().some(function (d) {
    return d.delegatorId === delegatorId && d.delegateId === delegateId &&
      d.status !== 'revoked' &&
      (!d.startDate || d.startDate <= today) && (!d.endDate || d.endDate >= today);
  });
}
function audit(user, moduleName, action, target, extra) {
  const entry = {
    id: db.nextAuditId(),
    time: db.nowText(),
    userId: user ? user.id : 'system',
    module: moduleName,
    action: action,
    target: target || '—',
    ip: 'server'
  };
  if (extra) { Object.keys(extra).forEach(function (k) { entry[k] = extra[k]; }); }
  return db.addAudit(entry);
}

/* ============================================================
 * 一、账号 / 会话
 * ============================================================ */
function health() {
  return { ok: true, mode: 'server', version: 'v1.0-server', time: db.nowText() };
}

function register(ctx) {
  const body = ctx.body || {};
  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (name.length < 2) { return { ok: false, error: '请输入至少 2 个字的名字' }; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { return { ok: false, error: '请输入有效的邮箱地址' }; }
  if (password.length < 6) { return { ok: false, error: '密码至少 6 位' }; }
  if (db.getUserRowByEmail(email)) { return { ok: false, error: '该邮箱已注册，请直接登录' }; }
  const user = db.createUser({ name: name, email: email, password: password, department: body.department });
  const token = db.createSession(user.id);
  audit(user, '账号', '注册新账号 ' + user.email, user.id);
  return { ok: true, token: token, user: user };
}

function login(ctx) {
  const body = ctx.body || {};
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!email || !password) { return { ok: false, error: '请输入邮箱与密码' }; }
  const res = db.verifyUserPassword(email, password);
  if (!res.ok) { return res; }
  if (res.user.status === 'disabled') { return { ok: false, error: '该账号已被停用，请联系管理员' }; }
  const token = db.createSession(res.user.id);
  audit(res.user, '账号', '邮箱密码登录', res.user.id);
  return { ok: true, token: token, user: res.user };
}

function logout(ctx) {
  if (ctx.token) { db.deleteSession(ctx.token); }
  return { ok: true };
}

function me(ctx) {
  const user = needAuth(ctx.user);
  return { ok: true, user: user };
}

/* ============================================================
 * 二、启动数据（一次拉取，前端覆盖内存 DB）
 * ============================================================ */
function bootstrap(ctx) {
  const user = needAuth(ctx.user);
  const allProjects = db.listProjects();
  const allTasks = db.listTasks();
  const visible = visibleProjectIds(user, allProjects, allTasks);
  const projects = allProjects.filter(function (p) { return visible[p.id]; });
  const tasks = allTasks.filter(function (t) { return visible[t.projectId]; });
  const taskIds = {};
  tasks.forEach(function (t) { taskIds[t.id] = true; });
  /* 项目集为组织级目录，对所有登录账号返回（新建项目需要选择所属项目集） */
  const programs = db.listPrograms();
  const comments = {};
  const allComments = db.listComments();
  Object.keys(allComments).forEach(function (taskId) {
    if (taskIds[taskId]) { comments[taskId] = allComments[taskId]; }
  });
  const approvals = db.listApprovals().filter(function (a) {
    return isPMO(user) || a.applicantId === user.id || a.approverId === user.id ||
      activeDelegation(a.approverId, user.id) || visible[a.relatedProjectId];
  });
  return {
    ok: true,
    me: user,
    users: db.listUsers(),
    programs: programs,
    projects: projects,
    tasks: tasks,
    comments: comments,
    approvals: approvals,
    delegations: db.listDelegations(),
    auditLogs: db.listAuditLogs(200),
    meta: db.getMeta()
  };
}

/* ============================================================
 * 三、项目集 / 项目 / 成员
 * ============================================================ */
function listProjects(ctx) {
  const user = needAuth(ctx.user);
  const all = db.listProjects();
  const visible = visibleProjectIds(user, all, db.listTasks());
  return { ok: true, projects: all.filter(function (p) { return visible[p.id]; }) };
}

function createProject(ctx) {
  const user = needAuth(ctx.user);
  const body = ctx.body || {};
  const name = String(body.name || '').trim();
  if (!name) { throw fail(400, '请填写项目名称'); }
  const programs = db.listPrograms();
  const programId = (body.programId && programs.some(function (pg) { return pg.id === body.programId; }))
    ? body.programId : (programs[0] || {}).id;
  const id = db.nextProjectId();
  const ownerId = (body.ownerId && db.getUserById(body.ownerId)) ? body.ownerId : user.id;
  const project = {
    id: id,
    code: id,
    name: name,
    programId: programId,
    ownerId: ownerId,
    pmId: ownerId,
    memberIds: [ownerId],
    memberRoles: {},
    status: 'in_progress',
    health: 'green',
    progress: 0,
    start: body.start || (db.getMeta() || {}).today,
    end: body.end || (db.getMeta() || {}).today,
    budget: Number(body.budget) || 0,
    actual: 0,
    taskCount: 0,
    description: body.description || '新建项目，将通过标准模板初始化 WBS。'
  };
  if (project.memberRoles) { project.memberRoles[ownerId] = 'pm'; }
  const saved = db.saveProject(project);
  audit(user, '项目管理', '新建项目 ' + name, id);
  return { ok: true, project: saved };
}

function updateProject(ctx) {
  const user = needAuth(ctx.user);
  const project = db.getProject(ctx.params.id);
  if (!project) { throw fail(404, '项目不存在：' + ctx.params.id); }
  if (roleOf(user, project) !== 'pmo') {
    throw fail(403, '仅项目集 PMO 可直接修改项目，子项目经理请提交变更申请');
  }
  const patch = Object.assign({}, ctx.body || {});
  delete patch.id;
  delete patch.memberIds;
  delete patch.memberRoles;
  const saved = db.updateProject(project.id, patch);
  audit(user, '项目管理', 'PMO 直接修改项目「' + project.name + '」：' + Object.keys(patch).join('、'), project.id);
  return { ok: true, project: saved };
}

function saveMembers(ctx) {
  const user = needAuth(ctx.user);
  const project = db.getProject(ctx.params.id);
  if (!project) { throw fail(404, '项目不存在：' + ctx.params.id); }
  if (!canManageMembers(user, project)) {
    throw fail(403, '仅项目经理 / 项目负责人 / PMO 可维护项目成员');
  }
  const body = ctx.body || {};
  const before = { memberIds: (project.memberIds || []).slice(), roles: JSON.parse(JSON.stringify(project.memberRoles || {})) };
  const memberIds = Array.isArray(body.memberIds) ? body.memberIds.filter(function (uid) { return !!db.getUserById(uid); }) : (project.memberIds || []);
  const memberRoles = Object.assign({}, project.memberRoles || {}, body.memberRoles || {});
  const patch = { memberIds: memberIds, memberRoles: memberRoles };
  if (body.pmId && db.getUserById(body.pmId)) {
    patch.pmId = body.pmId;
    if (memberIds.indexOf(body.pmId) < 0) { memberIds.push(body.pmId); }
    memberRoles[body.pmId] = 'pm';
  }
  const saved = db.updateProject(project.id, patch);
  audit(user, '项目管理', '维护项目成员「' + project.name + '」：' + memberIds.length + ' 人', project.id,
    { before: JSON.stringify(before.memberIds), after: JSON.stringify(memberIds) });
  return { ok: true, project: saved };
}

function submitProjectChange(ctx) {
  const user = needAuth(ctx.user);
  const project = db.getProject(ctx.params.id);
  if (!project) { throw fail(404, '项目不存在：' + ctx.params.id); }
  const role = roleOf(user, project);
  if (role !== 'pmo' && role !== 'pm') { throw fail(403, '无权对该项目发起变更'); }
  const body = ctx.body || {};
  const patch = body.patch || {};
  const labelMap = { name: '项目名称', start: '计划开始日期', end: '计划完成日期', budget: '项目预算', description: '项目说明', ownerId: '项目经理' };
  const fields = Object.keys(patch).map(function (k) {
    return { label: labelMap[k] || k, from: project[k], to: patch[k] };
  });
  const program = db.getProgram(project.programId);
  const approverId = (program && program.pmId) || 'u09';
  const approval = {
    id: db.nextApprovalId(),
    code: 'APR-2026-' + String(30 + db.approvalCount()).padStart(3, '0'),
    type: 'project_change',
    title: user.name + ' · ' + project.name + '关键信息变更申请',
    applicantId: user.id,
    approverId: approverId,
    summary: body.reason || ('申请变更：' + fields.map(function (f) { return f.label; }).join('、')),
    hours: null,
    amount: patch.budget != null ? Number(patch.budget) : null,
    status: 'pending',
    submittedAt: db.nowText().slice(0, 16),
    sla: '等待 ' + ((db.getUserById(approverId) || {}).name || 'PMO') + ' 审批',
    slaLevel: 'soon',
    relatedProjectId: project.id,
    payload: { projectId: project.id, patch: patch, reason: body.reason || '', fields: fields },
    comment: ''
  };
  const saved = db.saveApproval(approval);
  audit(user, '项目管理', '提交项目变更申请 ' + saved.code + '（' + project.name + '）', project.id);
  return { ok: true, approval: saved };
}

/* ============================================================
 * 四、任务 / 评论
 * ============================================================ */
function createTask(ctx) {
  const user = needAuth(ctx.user);
  const body = ctx.body || {};
  const project = db.getProject(body.projectId);
  if (!project) { throw fail(404, '项目不存在：' + body.projectId); }
  const role = roleOf(user, project);
  if (!role) { throw fail(403, '无权访问该项目（仅项目组成员可见）'); }
  if (role === 'viewer') { throw fail(403, '观察者为只读身份，不能新建任务'); }
  const title = String(body.title || '').trim();
  if (!title) { throw fail(400, '请填写任务名称'); }

  const projectTasks = db.listTasks(project.id);
  const seq = db.nextTaskSeq();
  const parent = body.parentId ? db.getTask(body.parentId) : null;
  let level = 1;
  let wbs;
  if (parent) {
    level = Math.min((parent.level || 1) + 1, 3);
    wbs = parent.wbs + '.' + (projectTasks.filter(function (t) { return t.parentId === parent.id; }).length + 1);
  } else {
    wbs = String(projectTasks.filter(function (t) { return !t.parentId; }).length + 1);
  }
  const today = (db.getMeta() || {}).today || db.nowText().slice(0, 10);
  const task = {
    id: 't' + seq,
    code: String(project.id).replace('-', '') + '-T-' + seq,
    projectId: project.id,
    parentId: body.parentId || null,
    level: level,
    wbs: wbs,
    type: level === 1 ? 'phase' : (body.type || 'task'),
    title: title,
    status: body.status || 'not_started',
    priority: body.priority || 'medium',
    ownerId: body.ownerId || user.id,
    assigneeIds: body.assigneeIds || [],
    watcherIds: [],
    start: body.start || today,
    due: body.due || today,
    durationDays: body.durationDays || 1,
    progress: body.progress || 0,
    estimateHours: Number(body.estimateHours) || 8,
    spentHours: 0,
    tags: body.tags || ['新建'],
    description: body.description || '',
    checklist: [],
    dependencies: body.dependencies || [],
    syncStatus: 'pending'
  };
  const saved = db.saveTask(task);
  audit(user, 'WBS', '新建任务「' + saved.title + '」（WBS ' + wbs + '）', project.id);
  return { ok: true, task: saved };
}

function loadTaskForWrite(ctx) {
  const user = needAuth(ctx.user);
  const task = db.getTask(ctx.params.id);
  if (!task) { throw fail(404, '任务不存在：' + ctx.params.id); }
  const project = db.getProject(task.projectId);
  if (!project) { throw fail(404, '任务所属项目不存在'); }
  if (!canEditTask(user, task, project)) {
    throw fail(403, '无权修改该任务（观察者或非项目成员）');
  }
  return { user: user, task: task, project: project };
}

function updateTask(ctx) {
  const ctxw = loadTaskForWrite(ctx);
  const patch = Object.assign({}, ctx.body || {});
  delete patch.id;
  delete patch.projectId;
  const saved = db.updateTask(ctxw.task.id, patch);
  audit(ctxw.user, 'WBS', '更新任务「' + saved.title + '」：' + Object.keys(patch).join('、'), ctxw.project.id);
  return { ok: true, task: saved };
}

function taskStatus(ctx) {
  const ctxw = loadTaskForWrite(ctx);
  const status = String((ctx.body || {}).status || '');
  if (!status) { throw fail(400, '缺少目标状态'); }
  const patch = { status: status };
  if (status === 'done') { patch.progress = 100; }
  else if (status === 'in_progress' && !ctxw.task.progress) { patch.progress = 10; }
  const saved = db.updateTask(ctxw.task.id, patch);
  audit(ctxw.user, 'WBS', '任务「' + saved.title + '」状态 → ' + status, ctxw.project.id);
  return { ok: true, task: saved };
}

function taskSchedule(ctx) {
  const ctxw = loadTaskForWrite(ctx);
  const body = ctx.body || {};
  const patch = {};
  if (body.start) { patch.start = body.start; }
  if (body.due) { patch.due = body.due; }
  const saved = db.updateTask(ctxw.task.id, patch);
  audit(ctxw.user, 'WBS', '调整任务「' + saved.title + '」计划日期 → ' + saved.start + ' 至 ' + saved.due, ctxw.project.id);
  return { ok: true, task: saved };
}

function addComment(ctx) {
  const ctxw = loadTaskForWrite(ctx);
  const text = String((ctx.body || {}).text || '').trim();
  if (!text) { throw fail(400, '评论内容不能为空' ); }
  const comment = db.addComment({
    id: 'cm' + Date.now(),
    taskId: ctxw.task.id,
    userId: ctxw.user.id,
    time: db.nowText().slice(0, 16),
    text: text
  });
  return { ok: true, comment: comment };
}

function toggleChecklist(ctx) {
  const ctxw = loadTaskForWrite(ctx);
  const checklist = ctxw.task.checklist || [];
  const item = checklist.filter(function (c) { return c.id === ctx.params.itemId; })[0];
  if (!item) { throw fail(404, '清单项不存在：' + ctx.params.itemId); }
  item.done = !item.done;
  db.updateTask(ctxw.task.id, { checklist: checklist });
  return { ok: true, item: item };
}

/* ============================================================
 * 五、审批
 * ============================================================ */
function actApproval(ctx) {
  const user = needAuth(ctx.user);
  const approval = db.getApproval(ctx.params.id);
  if (!approval) { throw fail(404, '审批不存在'); }
  if (approval.status !== 'pending') { throw fail(409, '该审批已处理'); }
  const isApprover = approval.approverId === user.id;
  const delegated = !isApprover && activeDelegation(approval.approverId, user.id);
  if (!isApprover && !delegated) {
    throw fail(403, '仅指定审批人或其有效代理人可处理该申请');
  }
  const body = ctx.body || {};
  const action = body.action === 'approve' ? 'approve' : 'reject';
  const patch = {
    status: action === 'approve' ? 'approved' : 'rejected',
    comment: body.comment || (action === 'approve' ? '同意。' : '请补充材料后重新提交。'),
    handledAt: db.nowText().slice(0, 16),
    actedBy: user.id,
    delegatedFrom: delegated ? approval.approverId : null
  };
  let savedProject = null;
  if (action === 'approve' && approval.type === 'project_change' && approval.payload && approval.payload.patch) {
    savedProject = db.updateProject(approval.payload.projectId || approval.relatedProjectId, approval.payload.patch);
  }
  const saved = db.updateApproval(approval.id, patch);
  audit(user, '审批中心', (action === 'approve' ? '同意 ' : '驳回 ') + saved.code, saved.title);
  return { ok: true, approval: saved, project: savedProject };
}

/* ============================================================
 * 六、路由表
 * ============================================================ */
const ROUTES = [
  ['GET', '/api/health', health],
  ['POST', '/api/auth/register', register],
  ['POST', '/api/auth/login', login],
  ['POST', '/api/auth/logout', logout],
  ['GET', '/api/me', me],
  ['GET', '/api/bootstrap', bootstrap],
  ['GET', '/api/projects', listProjects],
  ['POST', '/api/projects', createProject],
  ['PATCH', '/api/projects/:id', updateProject],
  ['PUT', '/api/projects/:id/members', saveMembers],
  ['POST', '/api/projects/:id/changes', submitProjectChange],
  ['POST', '/api/tasks', createTask],
  ['PATCH', '/api/tasks/:id', updateTask],
  ['POST', '/api/tasks/:id/status', taskStatus],
  ['POST', '/api/tasks/:id/schedule', taskSchedule],
  ['POST', '/api/tasks/:id/comments', addComment],
  ['POST', '/api/tasks/:id/checklist/:itemId/toggle', toggleChecklist],
  ['POST', '/api/approvals/:id/actions', actApproval]
];

const compiled = ROUTES.map(function (r) {
  const keys = [];
  const re = new RegExp('^' + r[1].replace(/:[A-Za-z0-9_]+/g, function (m) {
    keys.push(m.slice(1));
    return '([^/]+)';
  }) + '/?$');
  return { method: r[0], path: r[1], re: re, keys: keys, handler: r[2] };
});

function readBody(req) {
  return new Promise(function (resolve, reject) {
    let raw = '';
    let size = 0;
    req.on('data', function (chunk) {
      size += chunk.length;
      if (size > 1024 * 1024) { reject(fail(413, '请求体过大')); req.destroy(); return; }
      raw += chunk;
    });
    req.on('end', function () {
      if (!raw) { return resolve({}); }
      try { resolve(JSON.parse(raw)); } catch (e) { resolve({}); }
    });
    req.on('error', reject);
  });
}

function tokenOf(req) {
  const h = String(req.headers.authorization || '');
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : '';
}

function sendJSON(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

async function handle(req, res, url) {
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const route = compiled.filter(function (r) { return r.method === req.method && r.re.test(pathname); })[0];
  if (!route) {
    if (pathname.indexOf('/api/') === 0) { return sendJSON(res, 404, { error: '接口不存在：' + req.method + ' ' + pathname }); }
    return false;
  }
  const matched = pathname.match(route.re);
  const params = {};
  route.keys.forEach(function (k, i) { params[k] = decodeURIComponent(matched[i + 1]); });
  let body = {};
  if (req.method !== 'GET') {
    try { body = await readBody(req); } catch (err) { return sendJSON(res, err.status || 400, { error: err.message }); }
  }
  const token = tokenOf(req);
  const user = db.sessionUser(token);
  try {
    const out = await route.handler({ params: params, body: body, user: user, token: token, req: req, url: url });
    sendJSON(res, 200, out === undefined ? { ok: true } : out);
  } catch (err) {
    sendJSON(res, err.status || 500, { error: err.message || '服务端异常' });
  }
  return true;
}

module.exports = { handle: handle, ROUTES: ROUTES, sendJSON: sendJSON };
