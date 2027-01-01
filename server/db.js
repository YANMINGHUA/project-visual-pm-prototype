/* =====================================================================
 * server/db.js — SQLite 数据访问层
 * 设计要点：
 *   1) 三级 SQLite 驱动：Node 22.5+ 内置 node:sqlite → better-sqlite3 →
 *      node-sqlite3-wasm（纯 WASM，Node 20 云托管环境无需编译原生模块）。
 *   2) 账号表存 scrypt 加盐摘要；会话表存 Bearer token。
 *   3) 业务实体（项目/任务/审批）同时落「索引列 + data JSON」：
 *      索引列用于服务端鉴权与筛选，data 保留原型完整字段，前端零改造消费。
 *   4) 项目成员为独立关联表 project_members，是成员共享的唯一事实来源；
 *      读取项目时再投影成前端熟悉的 memberIds / memberRoles 结构。
 * ===================================================================== */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

let DATA_DIR = process.env.PM_DATA_DIR ? path.resolve(process.env.PM_DATA_DIR) : path.join(__dirname, 'data');
let DB_FILE = process.env.PM_DB_FILE ? path.resolve(process.env.PM_DB_FILE) : path.join(DATA_DIR, 'app.db');
const SEED_PASSWORD = process.env.PM_SEED_PASSWORD || 'demo1234';
const SESSION_TTL_MS = 7 * 24 * 3600 * 1000;

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  salt TEXT,
  hash TEXT,
  role TEXT DEFAULT 'member',
  role_label TEXT DEFAULT '项目成员',
  department TEXT DEFAULT '',
  title TEXT DEFAULT '',
  color TEXT DEFAULT '#2563EB',
  status TEXT DEFAULT 'active',
  is_seed INTEGER DEFAULT 0,
  data TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT,
  expires_at INTEGER
);
CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT
);
CREATE TABLE IF NOT EXISTS programs (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  program_id TEXT,
  owner_id TEXT,
  pm_id TEXT,
  status TEXT,
  data TEXT NOT NULL,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS project_members (
  project_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL,
  PRIMARY KEY (project_id, user_id)
);
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  parent_id TEXT,
  owner_id TEXT,
  status TEXT,
  due TEXT,
  data TEXT NOT NULL,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS task_comments (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  user_id TEXT,
  time TEXT,
  text TEXT
);
CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY,
  code TEXT,
  type TEXT,
  status TEXT,
  applicant_id TEXT,
  approver_id TEXT,
  data TEXT NOT NULL,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS delegations (
  id TEXT PRIMARY KEY,
  delegator_id TEXT,
  delegate_id TEXT,
  start_date TEXT,
  end_date TEXT,
  status TEXT,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  time TEXT,
  user_id TEXT,
  module TEXT,
  action TEXT,
  target TEXT,
  ip TEXT,
  data TEXT
);
CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_members_project ON project_members(project_id);
CREATE INDEX IF NOT EXISTS idx_approvals_status ON approvals(status);
`;

let db = null;

/* ---------------- 基础工具 ---------------- */
/* 三级 SQLite 驱动：Node 内置 → better-sqlite3 → 纯 WASM。
 * 托管环境的运行时可能是 Node 20（无 node:sqlite，且不宜编译原生模块），
 * 因此用 node-sqlite3-wasm 兜底，保证同一份代码在自托管与云托管都能跑。 */
function wrapWasm(raw) {
  return {
    exec: function (sql) { return raw.exec(sql); },
    close: function () { return raw.close(); },
    prepare: function (sql) {
      const st = raw.prepare(sql);
      const args = function (a) { return Array.prototype.slice.call(a); };
      return {
        run: function () { return st.run(args(arguments)); },
        get: function () { return st.get(args(arguments)); },
        all: function () { return st.all(args(arguments)); }
      };
    }
  };
}

function openDatabase(file) {
  const force = process.env.PM_SQLITE_DRIVER || '';
  if (force !== 'wasm' && force !== 'better-sqlite3') {
    try {
      const { DatabaseSync } = require('node:sqlite');
      return new DatabaseSync(file);
    } catch (err) { /* Node < 22.5：继续向下回退 */ }
  }
  if (force !== 'wasm') {
    try {
      const Better = require('better-sqlite3');
      return new Better(file);
    } catch (err) { /* 未安装原生驱动：继续向下回退 */ }
  }
  const { Database } = require('node-sqlite3-wasm');
  return wrapWasm(new Database(file));
}

function pad2(n) { return (n < 10 ? '0' : '') + n; }

function nowText(date) {
  const d = date || new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
    ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
}

function hashPassword(password, salt) {
  const s = salt || crypto.randomBytes(12).toString('hex');
  return { salt: s, hash: crypto.scryptSync(String(password), s, 64).toString('hex') };
}

function checkPassword(password, row) {
  if (!row || !row.salt || !row.hash) { return false; }
  try {
    const h = crypto.scryptSync(String(password), row.salt, 64).toString('hex');
    const a = Buffer.from(h, 'hex');
    const b = Buffer.from(row.hash, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch (e) { return false; }
}

function parseJSON(raw, fallback) {
  try { return raw ? JSON.parse(raw) : fallback; } catch (e) { return fallback; }
}

/* ---------------- 行 → 前端实体 ---------------- */
function userFromRow(row) {
  if (!row) { return null; }
  const extra = parseJSON(row.data, {});
  return Object.assign({}, extra, {
    id: row.id,
    name: row.name,
    email: row.email,
    department: row.department || '',
    role: row.role || 'member',
    roleLabel: row.role_label || '项目成员',
    title: row.title || '',
    color: row.color || '#2563EB',
    status: row.status || 'active',
    registered: !row.is_seed,
    createdAt: row.created_at || ''
  });
}

function memberRows(projectId) {
  return db.prepare('SELECT user_id, role FROM project_members WHERE project_id = ?').all(projectId);
}

function projectFromRow(row) {
  if (!row) { return null; }
  const p = parseJSON(row.data, {});
  const rows = memberRows(row.id);
  const ids = [];
  const roles = {};
  rows.forEach(function (r) {
    roles[r.user_id] = r.role;
    if (r.role !== 'none') { ids.push(r.user_id); }
  });
  p.id = row.id;
  p.programId = row.program_id || p.programId;
  p.ownerId = row.owner_id || p.ownerId;
  p.pmId = row.pm_id || p.pmId || p.ownerId;
  p.status = row.status || p.status;
  p.memberIds = ids;
  p.memberRoles = roles;
  return p;
}

/* ---------------- 建表 + 首次种子导入 ---------------- */
function seedAll() {
  /* 原型内置演示数据（mock.js 同时兼容 node require）作为首启种子，
     之后的读写全部落在 SQLite，不再依赖内存数组。 */
  const seed = require(path.join(__dirname, '..', 'mock.js'));
  const insUser = db.prepare(
    'INSERT INTO users (id,email,name,salt,hash,role,role_label,department,title,color,status,is_seed,data,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
  );
  const insProgram = db.prepare('INSERT OR REPLACE INTO programs (id,data) VALUES (?,?)');
  const insProject = db.prepare(
    'INSERT OR REPLACE INTO projects (id,program_id,owner_id,pm_id,status,data,updated_at) VALUES (?,?,?,?,?,?,?)'
  );
  const insMember = db.prepare('INSERT OR REPLACE INTO project_members (project_id,user_id,role) VALUES (?,?,?)');
  const insTask = db.prepare(
    'INSERT OR REPLACE INTO tasks (id,project_id,parent_id,owner_id,status,due,data,updated_at) VALUES (?,?,?,?,?,?,?,?)'
  );
  const insComment = db.prepare('INSERT OR REPLACE INTO task_comments (id,task_id,user_id,time,text) VALUES (?,?,?,?,?)');
  const insApproval = db.prepare(
    'INSERT OR REPLACE INTO approvals (id,code,type,status,applicant_id,approver_id,data,updated_at) VALUES (?,?,?,?,?,?,?,?)'
  );
  const insDelegation = db.prepare(
    'INSERT OR REPLACE INTO delegations (id,delegator_id,delegate_id,start_date,end_date,status,data) VALUES (?,?,?,?,?,?,?)'
  );
  const insAudit = db.prepare(
    'INSERT OR REPLACE INTO audit_logs (id,time,user_id,module,action,target,ip,data) VALUES (?,?,?,?,?,?,?,?)'
  );
  const stamp = nowText();

  db.exec('BEGIN');
  try {
    (seed.users || []).forEach(function (u) {
      const h = hashPassword(SEED_PASSWORD);
      insUser.run(u.id, String(u.email || '').toLowerCase(), u.name, h.salt, h.hash,
        u.role || 'member', u.roleLabel || '项目成员', u.department || '', u.title || '',
        u.color || '#2563EB', 'active', 1,
        JSON.stringify({ feishuOpenId: u.feishuOpenId || '', feishuBound: !!u.feishuBound }), stamp);
    });
    (seed.programs || []).forEach(function (pg) { insProgram.run(pg.id, JSON.stringify(pg)); });
    (seed.projects || []).forEach(function (p) {
      insProject.run(p.id, p.programId || null, p.ownerId || null, p.pmId || p.ownerId || null,
        p.status || 'in_progress', JSON.stringify(p), stamp);
      const roles = p.memberRoles || {};
      (p.memberIds || []).forEach(function (uid) { insMember.run(p.id, uid, roles[uid] || 'member'); });
    });
    (seed.tasks || []).forEach(function (t) {
      insTask.run(t.id, t.projectId, t.parentId || null, t.ownerId || null, t.status || 'not_started',
        t.due || null, JSON.stringify(t), stamp);
    });
    Object.keys(seed.comments || {}).forEach(function (taskId) {
      (seed.comments[taskId] || []).forEach(function (c) {
        insComment.run(c.id, taskId, c.userId || null, c.time || stamp, c.text || '');
      });
    });
    (seed.approvals || []).forEach(function (a) {
      insApproval.run(a.id, a.code || '', a.type || '', a.status || 'pending',
        a.applicantId || null, a.approverId || null, JSON.stringify(a), stamp);
    });
    (seed.delegations || []).forEach(function (d) {
      insDelegation.run(d.id, d.delegatorId || null, d.delegateId || null,
        d.startDate || null, d.endDate || null, d.status || 'active', JSON.stringify(d));
    });
    (seed.auditLogs || []).forEach(function (a) {
      insAudit.run(a.id, a.time || stamp, a.userId || null, a.module || '', a.action || '',
        a.target || '', a.ip || '', JSON.stringify(a));
    });
    db.prepare('INSERT OR REPLACE INTO app_meta (key,value) VALUES (?,?)')
      .run('meta', JSON.stringify(Object.assign({}, seed.meta, { version: 'v1.0-server' })));
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function ensureDir(dir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.accessSync(dir, fs.constants.W_OK);
    return true;
  } catch (err) { return false; }
}

function init() {
  if (db) { return db; }
  /* 托管环境的构建产物目录可能只读：自动回退到临时目录，保证服务仍能启动 */
  if (!ensureDir(path.dirname(DB_FILE))) {
    DATA_DIR = path.join(os.tmpdir(), 'blueprint-pm-data');
    DB_FILE = path.join(DATA_DIR, 'app.db');
    ensureDir(DATA_DIR);
  }
  db = openDatabase(DB_FILE);
  try {
    db.exec('PRAGMA journal_mode = WAL');
  } catch (err) { /* WASM 驱动使用自有日志模式 */ }
  db.exec(SCHEMA_SQL);
  const row = db.prepare('SELECT COUNT(*) AS n FROM users').get();
  if (!row || !Number(row.n)) { seedAll(); }
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
  return db;
}

/* ---------------- 账号 / 会话 ---------------- */
function listUsers() {
  return db.prepare('SELECT * FROM users ORDER BY is_seed DESC, created_at ASC, id ASC').all().map(userFromRow);
}
function getUserById(id) {
  return userFromRow(db.prepare('SELECT * FROM users WHERE id = ?').get(id));
}
function getUserRowByEmail(email) {
  return db.prepare('SELECT * FROM users WHERE lower(email) = ?').get(String(email || '').trim().toLowerCase());
}
function createUser(input) {
  const email = String(input.email || '').trim().toLowerCase();
  const h = hashPassword(input.password);
  const max = db.prepare("SELECT id FROM users WHERE id LIKE 'u%'").all().reduce(function (acc, r) {
    const m = String(r.id).match(/^u(\d+)$/);
    return m ? Math.max(acc, parseInt(m[1], 10)) : acc;
  }, 12);
  const id = 'u' + String(max + 1).padStart(2, '0');
  const colors = ['#2563EB', '#0F766E', '#7C3AED', '#DB2777', '#D97706', '#0891B2', '#65A30D', '#EA580C', '#4F46E5', '#0D9488'];
  const count = db.prepare('SELECT COUNT(*) AS n FROM users').get();
  db.prepare(
    'INSERT INTO users (id,email,name,salt,hash,role,role_label,department,title,color,status,is_seed,data,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
  ).run(id, email, String(input.name || '').trim(), h.salt, h.hash, 'member', '项目成员',
    String(input.department || '').trim() || '外部协作', '项目成员',
    colors[Number(count && count.n ? count.n : 0) % colors.length], 'active', 0, JSON.stringify({}), nowText());
  return getUserById(id);
}
function verifyUserPassword(email, password) {
  const row = getUserRowByEmail(email);
  if (!row) { return { ok: false, error: '该邮箱尚未注册，请先注册' }; }
  if (!checkPassword(password, row)) { return { ok: false, error: '密码不正确' }; }
  return { ok: true, user: userFromRow(row) };
}
function createSession(userId) {
  const token = crypto.randomBytes(24).toString('hex');
  db.prepare('INSERT INTO sessions (token,user_id,created_at,expires_at) VALUES (?,?,?,?)')
    .run(token, userId, nowText(), Date.now() + SESSION_TTL_MS);
  return token;
}
function sessionUser(token) {
  if (!token) { return null; }
  const s = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
  if (!s) { return null; }
  if (Number(s.expires_at) <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return getUserById(s.user_id);
}
function deleteSession(token) {
  if (!token) { return; }
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

/* ---------------- 项目集 / 项目 / 成员 ---------------- */
function listPrograms() {
  return db.prepare('SELECT data FROM programs').all().map(function (r) { return parseJSON(r.data, {}); });
}
function getProgram(id) {
  const r = db.prepare('SELECT data FROM programs WHERE id = ?').get(id);
  return r ? parseJSON(r.data, {}) : null;
}
function listProjects() {
  return db.prepare('SELECT * FROM projects ORDER BY id ASC').all().map(projectFromRow);
}
function getProject(id) {
  return projectFromRow(db.prepare('SELECT * FROM projects WHERE id = ?').get(id));
}
function syncMembers(projectId, memberIds, memberRoles) {
  const roles = memberRoles || {};
  db.prepare('DELETE FROM project_members WHERE project_id = ?').run(projectId);
  const ins = db.prepare('INSERT OR REPLACE INTO project_members (project_id,user_id,role) VALUES (?,?,?)');
  const seen = {};
  (memberIds || []).forEach(function (uid) {
    if (!uid || seen[uid]) { return; }
    seen[uid] = true;
    ins.run(projectId, uid, roles[uid] || 'member');
  });
  Object.keys(roles).forEach(function (uid) {
    if (seen[uid]) { return; }
    seen[uid] = true;
    ins.run(projectId, uid, roles[uid]);
  });
}
function saveProject(p) {
  db.prepare(
    'INSERT OR REPLACE INTO projects (id,program_id,owner_id,pm_id,status,data,updated_at) VALUES (?,?,?,?,?,?,?)'
  ).run(p.id, p.programId || null, p.ownerId || null, p.pmId || p.ownerId || null,
    p.status || 'in_progress', JSON.stringify(p), nowText());
  syncMembers(p.id, p.memberIds, p.memberRoles);
  return getProject(p.id);
}
function updateProject(id, patch) {
  const cur = getProject(id);
  if (!cur) { return null; }
  const next = Object.assign({}, cur, patch || {});
  next.id = id;
  return saveProject(next);
}
function nextProjectId() {
  const used = {};
  db.prepare('SELECT id FROM projects').all().forEach(function (r) { used[r.id] = true; });
  for (let i = 1; i < 1000; i++) {
    const id = 'PRJ-' + String(i).padStart(2, '0');
    if (!used[id]) { return id; }
  }
  return 'PRJ-' + Date.now();
}

/* ---------------- 任务 / 评论 ---------------- */
function listTasks(projectId) {
  const rows = projectId
    ? db.prepare('SELECT data FROM tasks WHERE project_id = ?').all(projectId)
    : db.prepare('SELECT data FROM tasks').all();
  return rows.map(function (r) { return parseJSON(r.data, {}); });
}
function getTask(id) {
  const r = db.prepare('SELECT data FROM tasks WHERE id = ?').get(id);
  return r ? parseJSON(r.data, {}) : null;
}
function saveTask(t) {
  db.prepare(
    'INSERT OR REPLACE INTO tasks (id,project_id,parent_id,owner_id,status,due,data,updated_at) VALUES (?,?,?,?,?,?,?,?)'
  ).run(t.id, t.projectId, t.parentId || null, t.ownerId || null, t.status || 'not_started',
    t.due || null, JSON.stringify(t), nowText());
  return getTask(t.id);
}
function updateTask(id, patch) {
  const cur = getTask(id);
  if (!cur) { return null; }
  const next = Object.assign({}, cur, patch || {});
  next.id = id;
  return saveTask(next);
}
function nextTaskSeq() {
  let max = 100;
  db.prepare('SELECT id FROM tasks').all().forEach(function (r) {
    const m = String(r.id).match(/^t(\d+)$/);
    if (m) { max = Math.max(max, parseInt(m[1], 10)); }
  });
  return max + 1;
}
function listComments() {
  const map = {};
  db.prepare('SELECT * FROM task_comments ORDER BY time ASC').all().forEach(function (r) {
    if (!map[r.task_id]) { map[r.task_id] = []; }
    map[r.task_id].push({ id: r.id, userId: r.user_id, time: r.time, text: r.text });
  });
  return map;
}
function addComment(c) {
  db.prepare('INSERT OR REPLACE INTO task_comments (id,task_id,user_id,time,text) VALUES (?,?,?,?,?)')
    .run(c.id, c.taskId, c.userId, c.time, c.text);
  return c;
}

/* ---------------- 审批 / 委托 ---------------- */
function listApprovals() {
  return db.prepare('SELECT data FROM approvals ORDER BY rowid ASC').all().map(function (r) { return parseJSON(r.data, {}); });
}
function getApproval(id) {
  const r = db.prepare('SELECT data FROM approvals WHERE id = ?').get(id);
  return r ? parseJSON(r.data, {}) : null;
}
function saveApproval(a) {
  db.prepare(
    'INSERT OR REPLACE INTO approvals (id,code,type,status,applicant_id,approver_id,data,updated_at) VALUES (?,?,?,?,?,?,?,?)'
  ).run(a.id, a.code || '', a.type || '', a.status || 'pending', a.applicantId || null,
    a.approverId || null, JSON.stringify(a), nowText());
  return getApproval(a.id);
}
function updateApproval(id, patch) {
  const cur = getApproval(id);
  if (!cur) { return null; }
  const next = Object.assign({}, cur, patch || {});
  next.id = id;
  return saveApproval(next);
}
function nextApprovalId() {
  let max = 0;
  db.prepare('SELECT id FROM approvals').all().forEach(function (r) {
    const m = String(r.id).match(/^a(\d+)$/);
    if (m) { max = Math.max(max, parseInt(m[1], 10)); }
  });
  return 'a' + (max + 1);
}
function approvalCount() {
  const r = db.prepare('SELECT COUNT(*) AS n FROM approvals').get();
  return Number(r && r.n ? r.n : 0);
}
function listDelegations() {
  return db.prepare('SELECT data FROM delegations').all().map(function (r) { return parseJSON(r.data, {}); });
}

/* ---------------- 审计 ---------------- */
function addAudit(entry) {
  db.prepare('INSERT OR REPLACE INTO audit_logs (id,time,user_id,module,action,target,ip,data) VALUES (?,?,?,?,?,?,?,?)')
    .run(entry.id, entry.time, entry.userId || null, entry.module || '', entry.action || '',
      entry.target || '', entry.ip || '', JSON.stringify(entry));
  return entry;
}
function nextAuditId() {
  let max = 0;
  db.prepare('SELECT id FROM audit_logs').all().forEach(function (r) {
    const m = String(r.id).match(/^au(\d+)$/);
    if (m) { max = Math.max(max, parseInt(m[1], 10)); }
  });
  return 'au' + (max + 1);
}
function listAuditLogs(limit) {
  const rows = db.prepare('SELECT data FROM audit_logs ORDER BY rowid DESC LIMIT ?').all(limit || 200);
  return rows.map(function (r) { return parseJSON(r.data, {}); });
}

function getMeta() {
  const r = db.prepare('SELECT value FROM app_meta WHERE key = ?').get('meta');
  return Object.assign({}, parseJSON(r && r.value, {}), { serverMode: true });
}

module.exports = {
  init: init,
  get DB_FILE() { return DB_FILE; },
  get DATA_DIR() { return DATA_DIR; },
  SEED_PASSWORD: SEED_PASSWORD,
  nowText: nowText,
  hashPassword: hashPassword,
  checkPassword: checkPassword,
  listUsers: listUsers,
  getUserById: getUserById,
  getUserRowByEmail: getUserRowByEmail,
  createUser: createUser,
  verifyUserPassword: verifyUserPassword,
  createSession: createSession,
  sessionUser: sessionUser,
  deleteSession: deleteSession,
  listPrograms: listPrograms,
  getProgram: getProgram,
  listProjects: listProjects,
  getProject: getProject,
  saveProject: saveProject,
  updateProject: updateProject,
  nextProjectId: nextProjectId,
  listTasks: listTasks,
  getTask: getTask,
  saveTask: saveTask,
  updateTask: updateTask,
  nextTaskSeq: nextTaskSeq,
  listComments: listComments,
  addComment: addComment,
  listApprovals: listApprovals,
  getApproval: getApproval,
  saveApproval: saveApproval,
  updateApproval: updateApproval,
  nextApprovalId: nextApprovalId,
  approvalCount: approvalCount,
  listDelegations: listDelegations,
  addAudit: addAudit,
  nextAuditId: nextAuditId,
  listAuditLogs: listAuditLogs,
  getMeta: getMeta
};
