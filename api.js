/* =====================================================================
 * api.js — PM_API：前端 Mock 服务桩
 * 所有异步动作均经过 delay() 模拟网络延迟，并在真实接入点标注
 * `// TODO: replace with real API ...`。原型阶段直接读写 PM_DB。
 * 普通脚本全局命名空间 PM_API，禁止 ES module / fetch 真实地址。
 * ===================================================================== */
(function (global) {
  'use strict';

  var DB = global.PM_DB;

  /* ============================================================
   * round15 身份会话与权限矩阵（离线原型以 localStorage 模拟登录态）
   *  pmo    项目集项目经理（u09）：项目集及子项目的查看/编辑/修改/审批全权
   *  pm     子项目经理（如 u01）：所属子项目全权；对项目集仅查看；
   *                              子项目关键信息修改需提交变更审批
   *  member 项目组成员：仅可见自己参与的项目/项目集与本人工作日历
   * ============================================================ */
  var SESSION_KEY = 'pm.session.v1';
  var Auth = {
    KEY: SESSION_KEY,
    uid: function () {
      try { return global.localStorage.getItem(SESSION_KEY) || 'u01'; }
      catch (e) { return 'u01'; }
    },
    user: function () { return DB.user(this.uid()); },
    isLoggedIn: function () {
      try { return !!global.localStorage.getItem(SESSION_KEY); } catch (e) { return true; }
    },
    login: function (uid) { try { global.localStorage.setItem(SESSION_KEY, uid); } catch (e) {} },
    logout: function () { try { global.localStorage.removeItem(SESSION_KEY); } catch (e) {} },
    isPMO: function (u) {
      u = u || this.user();
      return !!u && (u.role === 'pmo' || u.role === 'admin');
    },
    projectRole: function (projectId) {
      var uid = this.uid();
      var p = DB.project(projectId);
      if (!p) { return null; }
      if (this.isPMO()) { return 'pmo'; }
      if ((p.pmId || p.ownerId) === uid) { return 'pm'; }
      if (DB.projectMemberIds(projectId).indexOf(uid) >= 0) { return 'member'; }
      return null;
    },
    canViewProject: function (projectId) { return this.projectRole(projectId) !== null; },
    visibleProjectIds: function () {
      var self = this;
      if (this.isPMO()) { return DB.projects.map(function (p) { return p.id; }); }
      return DB.projects.map(function (p) { return p.id; }).filter(function (pid) {
        return self.projectRole(pid) !== null;
      });
    },
    visibleProjects: function () {
      var ids = this.visibleProjectIds();
      return DB.projects.filter(function (p) { return ids.indexOf(p.id) >= 0; });
    },
    visibleProgramIds: function () {
      if (this.isPMO()) { return DB.programs.map(function (p) { return p.id; }); }
      var pidMap = {};
      this.visibleProjectIds().forEach(function (pid) {
        var p = DB.project(pid);
        if (p) { pidMap[p.programId] = true; }
      });
      return DB.programs.map(function (pg) { return pg.id; }).filter(function (id) { return pidMap[id]; });
    },
    canViewProgram: function (programId) { return this.visibleProgramIds().indexOf(programId) >= 0; },
    canManageProgram: function () { return this.isPMO(); },
    canCreateProject: function () { return this.isPMO(); },
    canEditProjectDirect: function (projectId) { return this.projectRole(projectId) === 'pmo'; },
    canSubmitProjectChange: function (projectId) {
      var r = this.projectRole(projectId);
      return r === 'pmo' || r === 'pm';
    },
    canHandleApproval: function (a) {
      if (!a) { return false; }
      /* round21（APR-006）：本人或生效委托的代理人均可处理 */
      return DB.effectiveApproverIds(this.uid()).indexOf(a.approverId) >= 0;
    },
    /* round21：审批规则 / 委托配置管理仅 PMO、管理员可操作 */
    canManageApprovalConfig: function () { return this.isPMO(); },
    canEditTask: function (taskOrId) {
      var t = typeof taskOrId === 'string' ? DB.task(taskOrId) : taskOrId;
      if (!t) { return false; }
      var r = this.projectRole(t.projectId);
      if (r === 'pmo' || r === 'pm') { return true; }
      var uid = this.uid();
      return t.ownerId === uid || (t.assigneeIds || []).indexOf(uid) >= 0;
    },
    scopeTasks: function (tasks) {
      var ids = this.visibleProjectIds();
      return (tasks || DB.tasks).filter(function (t) { return ids.indexOf(t.projectId) >= 0; });
    },

    /* round19（PRD 8.8 / COST-007）成本字段级权限：
     * pmo / admin / finance 可见全部项目成本明细；
     * 子 PM 仅可见自己负责项目的成本汇总；
     * 普通成员无成本模块入口，也看不到任何金额 / 费率。 */
    canManageCost: function () {
      var u = this.user();
      return this.isPMO() || (!!u && u.role === 'finance');
    },
    costProjectIds: function () {
      if (this.canManageCost()) { return DB.projects.map(function (p) { return p.id; }); }
      var uid = this.uid();
      return DB.projects.filter(function (p) { return (p.pmId || p.ownerId) === uid; }).map(function (p) { return p.id; });
    },
    canViewCostModule: function () { return this.costProjectIds().length > 0; },
    canSeeProjectCost: function (projectId) {
      /* PMO / 财务 / 管理员对全部项目有成本字段查看权（财务可以不是项目成员） */
      if (this.canManageCost()) { return true; }
      return this.projectRole(projectId) === 'pm';
    },
    canManageRates: function () { return this.canManageCost(); }
  };
  global.PM_AUTH = Auth;

  function delay(ms) {
    // 模拟 240~720ms 的接口延迟，便于展示 skeleton / loading 态
    var wait = typeof ms === 'number' ? ms : 260 + Math.floor(Math.random() * 320);
    return new Promise(function (resolve) { setTimeout(resolve, wait); });
  }

  function nowText() {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return '2026-12-24 ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  /* round15：本地时区日期加减，避免 toISOString 的 UTC 回退一天问题 */
  function shiftDateLocal(ds, n) {
    var d = new Date(ds + 'T00:00:00');
    d.setDate(d.getDate() + n);
    function p(x) { return (x < 10 ? '0' : '') + x; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function nextId(list, prefix) {
    var max = 0;
    list.forEach(function (item) {
      var m = String(item.id).match(/(\d+)$/);
      if (m) { max = Math.max(max, parseInt(m[1], 10)); }
    });
    return prefix + String(max + 1);
  }

  /* Round23：统一审计写入（AUTH-006：操作人 / 时间 / IP / 前后值摘要） */
  var AUDIT_IP_BY_UID = {
    u01: '10.12.8.2', u02: '10.12.8.18', u03: '10.12.8.31', u04: '10.12.8.34',
    u05: '10.12.8.21', u06: '10.12.8.27', u07: '10.12.8.41', u08: '10.12.10.6',
    u09: '10.12.8.9', u10: '10.12.9.10', u11: '112.64.xx.208', u12: '10.12.8.56'
  };
  function writeAudit(moduleName, action, target, extra) {
    var uid = Auth.uid();
    var entry = {
      id: nextId(DB.auditLogs, 'au'), time: nowText(), userId: uid,
      module: moduleName, action: action, target: target || '—',
      ip: AUDIT_IP_BY_UID[uid] || '10.12.8.2'
    };
    if (extra) { Object.keys(extra).forEach(function (k) { entry[k] = extra[k]; }); }
    DB.auditLogs.unshift(entry);
    return entry;
  }

  var USER_ROLE_LABELS = {
    admin: '系统管理员', pmo: '项目集经理', pm: '项目经理', dev: '研发工程师',
    qa: '测试工程师', arch: '系统架构师', design: 'UI/UX 设计师',
    finance: '财务 / 成本会计', cs: '客户成功经理', member: '项目成员'
  };
  var USER_AVATAR_PALETTE = ['#0F766E', '#2563EB', '#7C3AED', '#DB2777', '#D97706', '#0891B2', '#65A30D', '#EA580C', '#4F46E5', '#0D9488'];

  /* ============================================================
   * round19 成本核算引擎（PRD 8.8 / COST-001~009）
   * 口径集中在此，视图层只消费 buildCostRow / 汇总结果：
   *  - 计划人工成本 = 未取消任务预估工时 × 负责人当前生效费率
   *  - 实际人工成本 = 已审批工时单（按日）× 工时发生日生效费率
   *  - 已批费用    = expenses.status=approved 金额合计
   *  - 待批费用    = expenses.status=pending 金额合计
   *  - 实际成本    = 实际人工 + 已批费用（PRD 公式）
   * ============================================================ */
  var COST_EXPENSE_TYPES = {
    travel: '差旅费', procure: '采购费', outsource: '外包服务费',
    material: '材料费', service: '专业服务费', other: '其他费用'
  };

  function costPeriodRange(period) {
    var base = DB.meta.today;
    var y = +base.slice(0, 4), m = +base.slice(5, 7);
    function p2(n) { return String(n).padStart(2, '0'); }
    if (period === 'month') {
      return { start: y + '-' + p2(m) + '-01', end: y + '-' + p2(m) + '-31', label: y + ' 年 ' + m + ' 月' };
    }
    if (period === 'quarter') {
      var q0 = Math.floor((m - 1) / 3) * 3 + 1;
      return { start: y + '-' + p2(q0) + '-01', end: y + '-' + p2(q0 + 2) + '-31', label: y + ' 年 Q' + (Math.floor((m - 1) / 3) + 1) };
    }
    if (period === 'year') {
      return { start: y + '-01-01', end: y + '-12-31', label: y + ' 年度' };
    }
    return { start: null, end: null, label: '项目全周期' };
  }

  function inDateRange(dateStr, win) {
    if (!win || !win.start) { return true; }
    return !!dateStr && dateStr >= win.start && dateStr <= win.end;
  }

  /* 生效日期命中的个人费率；无个人费率时回退角色费率 role-<role> */
  function rateForUser(userId, dateStr) {
    var ds = dateStr || DB.meta.today;
    var userRate = DB.rates.filter(function (r) {
      return r.targetType === 'user' && r.targetId === userId &&
        (!r.effectiveFrom || r.effectiveFrom <= ds) && (!r.effectiveTo || r.effectiveTo >= ds);
    })[0];
    if (userRate) { return { rate: userRate.hourlyRate, source: 'user' }; }
    var u = DB.user(userId);
    if (u && u.role) {
      var roleRate = DB.rates.filter(function (r) {
        return r.targetType === 'role' && r.targetId === 'role-' + u.role &&
          (!r.effectiveFrom || r.effectiveFrom <= ds) && (!r.effectiveTo || r.effectiveTo >= ds);
      })[0];
      if (roleRate) { return { rate: roleRate.hourlyRate, source: 'role' }; }
    }
    return null;
  }

  function plannedLaborByProject() {
    var map = {};
    DB.tasks.forEach(function (t) {
      if (t.status === 'cancelled') { return; }
      var h = Number(t.estimateHours) || 0;
      if (!h) { return; }
      var pid = t.projectId;
      if (!map[pid]) { map[pid] = { hours: 0, cost: 0, unratedHours: 0 }; }
      map[pid].hours += h;
      var owner = t.ownerId || (t.assigneeIds || [])[0];
      var hit = owner ? rateForUser(owner, DB.meta.today) : null;
      if (hit) { map[pid].cost += h * hit.rate; }
      else { map[pid].unratedHours += h; }
    });
    return map;
  }

  function laborActualByProject(win) {
    var map = {};
    DB.timesheets.forEach(function (ts) {
      if (ts.status !== 'approved') { return; }
      (ts.entries || []).forEach(function (en) {
        var pid = en.projectId;
        if (!pid) { return; }
        for (var i = 0; i < 7; i++) {
          var h = Number(en.hoursByDay && en.hoursByDay[i]) || 0;
          if (!h) { continue; }
          var ds = shiftDateLocal(ts.weekStart, i);
          if (!inDateRange(ds, win)) { continue; }
          if (!map[pid]) { map[pid] = { hours: 0, cost: 0, unratedHours: 0 }; }
          map[pid].hours += h;
          var hit = rateForUser(ts.userId, ds);
          if (hit) { map[pid].cost += h * hit.rate; }
          else { map[pid].unratedHours += h; }
        }
      });
    });
    return map;
  }

  function expenseAggByProject(win) {
    var map = {};
    DB.expenses.forEach(function (e) {
      if (!inDateRange(e.date, win)) { return; }
      if (!map[e.projectId]) { map[e.projectId] = { approved: 0, pending: 0, approvedCount: 0, pendingCount: 0, rejectedCount: 0, draftCount: 0 }; }
      var a = map[e.projectId];
      if (e.status === 'approved') { a.approved += Number(e.amount) || 0; a.approvedCount++; }
      else if (e.status === 'pending') { a.pending += Number(e.amount) || 0; a.pendingCount++; }
      else if (e.status === 'rejected') { a.rejectedCount++; }
      else if (e.status === 'draft') { a.draftCount++; }
    });
    return map;
  }

  function buildCostRow(pid, win) {
    var p = DB.project(pid);
    if (!p) { return null; }
    var fallbackLabor = Math.round(p.budget * 0.6 / 10000) * 10000;
    var cfg = DB.costConfigs[pid] || { laborBudget: fallbackLabor, expenseBudget: p.budget - fallbackLabor, threshold: 80 };
    var planned = plannedLaborByProject()[pid] || { hours: 0, cost: 0, unratedHours: 0 };
    var actualLabor = laborActualByProject(win)[pid] || { hours: 0, cost: 0, unratedHours: 0 };
    var exp = expenseAggByProject(win)[pid] || { approved: 0, pending: 0, approvedCount: 0, pendingCount: 0 };
    var actualLaborCost = Math.round(actualLabor.cost);
    var approvedExpense = Math.round(exp.approved);
    var actualCost = actualLaborCost + approvedExpense;
    var variance = p.budget - actualCost;
    var consumePct = p.budget ? Math.round(actualCost / p.budget * 100) : 0;
    var level = actualCost > p.budget ? 'over' : (consumePct >= cfg.threshold ? 'warn' : 'ok');
    return {
      projectId: pid, code: p.code, name: p.name, pmId: p.pmId || p.ownerId, health: p.health,
      budget: p.budget, laborBudget: cfg.laborBudget, expenseBudget: cfg.expenseBudget, threshold: cfg.threshold,
      plannedHours: Math.round(planned.hours), plannedLabor: Math.round(planned.cost),
      plannedUnratedHours: Math.round(planned.unratedHours),
      actualLaborHours: Math.round(actualLabor.hours * 10) / 10, actualLabor: actualLaborCost,
      actualLaborUnratedHours: Math.round(actualLabor.unratedHours * 10) / 10,
      approvedExpense: approvedExpense, pendingExpense: Math.round(exp.pending),
      approvedExpenseCount: exp.approvedCount, pendingExpenseCount: exp.pendingCount,
      actualCost: actualCost, variance: variance, consumePct: consumePct, level: level
    };
  }

  function sumCostRows(rows) {
    var t = {
      budget: 0, laborBudget: 0, expenseBudget: 0,
      plannedHours: 0, plannedLabor: 0, plannedUnratedHours: 0,
      actualLaborHours: 0, actualLabor: 0, actualLaborUnratedHours: 0,
      approvedExpense: 0, pendingExpense: 0, approvedExpenseCount: 0, pendingExpenseCount: 0, actualCost: 0
    };
    rows.forEach(function (r) {
      if (!r) { return; }
      Object.keys(t).forEach(function (k) { t[k] += r[k] || 0; });
    });
    t.budgetVariance = t.budget - t.actualCost;
    t.consumePct = t.budget ? Math.round(t.actualCost / t.budget * 100) : 0;
    return t;
  }

  function collectUnratedTasks(scopeIds) {
    var out = [];
    DB.tasks.forEach(function (t) {
      if (scopeIds.indexOf(t.projectId) < 0 || t.status === 'cancelled') { return; }
      var h = Number(t.estimateHours) || 0;
      if (!h) { return; }
      var owner = t.ownerId || (t.assigneeIds || [])[0];
      if (owner && !rateForUser(owner, DB.meta.today)) {
        out.push({
          taskId: t.id, title: t.title, projectId: t.projectId,
          ownerId: owner, ownerName: (DB.user(owner) || {}).name || owner, hours: h
        });
      }
    });
    return out.slice(0, 8);
  }

  var PM_API = {
    delay: delay,

    /* ---------------- 工作台 / 活动 / 通知 ---------------- */
    getDashboard: async function () {
      await delay(320);
      // TODO: replace with real API GET /api/dashboard/summary?date=2026-12-24
      var tasks = Auth.scopeTasks(DB.tasks);
      var visibleProjects = Auth.visibleProjects();
      var today = DB.meta.today;
      return {
        kpi: {
          projectCount: visibleProjects.filter(function (p) { return p.status === 'in_progress'; }).length,
          weekDue: tasks.filter(function (t) { return t.due >= today && t.due <= DB.meta.weekEnd && ['not_started', 'in_progress', 'in_review', 'paused'].indexOf(t.status) >= 0; }).length,
          overdue: tasks.filter(function (t) { return t.due < today && ['not_started', 'in_progress', 'in_review', 'paused'].indexOf(t.status) >= 0; }).length,
          pendingApproval: DB.pendingApprovals().length
        },
        activities: DB.activities.concat(DB.runtimeActivities).slice(0, 10)
      };
    },

    getActivities: async function () {
      await delay(180);
      // TODO: replace with real API GET /api/activities?limit=20
      return DB.activities.concat(DB.runtimeActivities);
    },

    getNotifications: async function () {
      await delay(160);
      // TODO: replace with real API GET /api/notifications
      return DB.notifications.slice();
    },

    markNotificationRead: async function (id) {
      await delay(120);
      // TODO: replace with real API POST /api/notifications/{id}/read
      var n = DB.notifications.filter(function (x) { return x.id === id; })[0];
      if (n) { n.read = true; }
      return { ok: true };
    },

    markAllNotificationsRead: async function () {
      await delay(200);
      // TODO: replace with real API POST /api/notifications/read-all
      DB.notifications.forEach(function (n) { n.read = true; });
      return { ok: true };
    },

    searchAll: async function (q) {
      await delay(180);
      // TODO: replace with real API GET /api/search?q=
      q = (q || '').trim().toLowerCase();
      if (!q) { return { projects: [], tasks: [], users: [] }; }
      var pidSet = {};
      Auth.visibleProjectIds().forEach(function (id) { pidSet[id] = true; });
      return {
        projects: Auth.visibleProjects().filter(function (p) {
          return (p.name + p.code + p.description).toLowerCase().indexOf(q) >= 0;
        }).slice(0, 5),
        tasks: DB.tasks.filter(function (t) {
          return pidSet[t.projectId] && (t.title + t.code + (t.wbs || '')).toLowerCase().indexOf(q) >= 0;
        }).slice(0, 7),
        users: DB.users.filter(function (u) {
          return (u.name + u.department + u.roleLabel).toLowerCase().indexOf(q) >= 0;
        }).slice(0, 4)
      };
    },

    /* ---------------- 项目集 ---------------- */
    listPrograms: async function () {
      await delay(240);
      // TODO: replace with real API GET /api/programs（服务端按身份过滤）
      var ids = Auth.visibleProgramIds();
      return DB.programs.filter(function (pg) { return ids.indexOf(pg.id) >= 0; });
    },

    createProgram: async function (data) {
      await delay(650);
      if (!Auth.canManageProgram()) { throw new Error('仅项目集 PMO 可新建项目集'); }
      // TODO: replace with real API POST /api/programs
      var id = nextId(DB.programs, 'PRG-');
      // nextId 基于末尾数字，PRG-03 → PRG-4；修正为两位编号
      id = 'PRG-' + String(DB.programs.length + 1).padStart(2, '0');
      var prog = {
        id: id, code: data.code, name: data.name, ownerId: data.ownerId || Auth.uid(), pmId: Auth.uid(),
        pmName: (Auth.user() || {}).name + '（PMO）',
        status: 'in_progress', health: 'green', progress: 0,
        start: data.start, end: data.end, budget: Number(data.budget) || 0, actual: 0,
        summary: data.summary || '新建项目集，待补充项目组合与目标说明。', risks: 0
      };
      DB.programs.push(prog);
      DB.auditLogs.unshift({ id: nextId(DB.auditLogs, 'au'), time: nowText(), userId: Auth.uid(), module: '项目集', action: '新建项目集 ' + data.name, target: id, ip: '10.12.8.2' });
      return prog;
    },

    /* ---------------- 项目 ---------------- */
    listProjects: async function (filters) {
      await delay(260);
      // TODO: replace with real API GET /api/projects?...
      filters = filters || {};
      var visibleIds = Auth.visibleProjectIds();
      return DB.projects.filter(function (p) {
        if (visibleIds.indexOf(p.id) < 0) { return false; }
        if (filters.programId && filters.programId !== 'all' && p.programId !== filters.programId) { return false; }
        if (filters.status && filters.status !== 'all' && p.status !== filters.status) { return false; }
        if (filters.q) {
          var q = String(filters.q).toLowerCase();
          if ((p.name + p.code + p.description).toLowerCase().indexOf(q) < 0) { return false; }
        }
        return true;
      });
    },

    createProject: async function (data) {
      await delay(700);
      if (!Auth.canCreateProject()) { throw new Error('仅项目集 PMO 可新建子项目'); }
      // TODO: replace with real API POST /api/projects
      var seq = DB.projects.length + 1;
      var autoId = 'PRJ-' + String(seq).padStart(2, '0');
      /* Mock 约定项目 id 与业务编号 code 一致；手填编号合法且未被占用时采用，否则回退自增序号 */
      var manual = (data.code || '').trim();
      var id = (/^PRJ-\d{2,3}$/.test(manual) && !DB.projects.some(function (x) { return x.id === manual || x.code === manual; }))
        ? manual : autoId;
      var p = {
        id: id,
        code: id,
        name: data.name, programId: data.programId, ownerId: data.ownerId || 'u01',
        pmId: data.ownerId || 'u01', memberIds: [],
        status: 'in_progress', health: 'green', progress: 0,
        start: data.start, end: data.end, budget: Number(data.budget) || 0, actual: 0,
        taskCount: 0, description: data.description || '新建项目，将通过标准模板初始化 WBS。'
      };
      DB.projects.push(p);
      DB.auditLogs.unshift({ id: nextId(DB.auditLogs, 'au'), time: nowText(), userId: Auth.uid(), module: '项目管理', action: '新建项目 ' + data.name, target: p.id, ip: '10.12.8.2' });
      return p;
    },

    /* round15：PMO 直接修改项目关键信息；审计留痕 */
    updateProject: async function (projectId, patch) {
      await delay(420);
      var p = DB.project(projectId);
      if (!p) { throw new Error('项目不存在: ' + projectId); }
      if (!Auth.canEditProjectDirect(projectId)) { throw new Error('仅项目集 PMO 可直接修改项目，子项目经理请提交变更申请'); }
      Object.keys(patch || {}).forEach(function (k) { p[k] = patch[k]; });
      DB.auditLogs.unshift({ id: nextId(DB.auditLogs, 'au'), time: nowText(), userId: Auth.uid(), module: '项目管理', action: 'PMO 直接修改项目「' + p.name + '」：' + Object.keys(patch).join('、'), target: p.id, ip: '10.12.8.2' });
      return p;
    },

    /* round15：子项目经理提交关键信息变更 → 生成 project_change 审批，
       审批通过后由 actApproval 把 patch 落到项目上 */
    submitProjectChange: async function (projectId, payload) {
      await delay(520);
      var p = DB.project(projectId);
      if (!p) { throw new Error('项目不存在: ' + projectId); }
      if (!Auth.canSubmitProjectChange(projectId)) { throw new Error('无权对该项目发起变更'); }
      var patch = payload.patch || {};
      var fields = Object.keys(patch).map(function (k) {
        var labelMap = { name: '项目名称', start: '计划开始日期', end: '计划完成日期', budget: '项目预算', description: '项目说明', ownerId: '项目经理' };
        return { label: labelMap[k] || k, from: p[k], to: patch[k] };
      });
      var prog = DB.program(p.programId);
      var approverId = (prog && prog.pmId) || 'u09';
      var me = Auth.user() || {};
      var a = {
        id: nextId(DB.approvals, 'a'),
        code: 'APR-2026-' + String(30 + DB.approvals.length).padStart(3, '0'),
        type: 'project_change',
        title: me.name + ' · ' + p.name + '关键信息变更申请',
        applicantId: Auth.uid(), approverId: approverId,
        summary: payload.reason || ('申请变更：' + fields.map(function (f) { return f.label; }).join('、')),
        hours: null, amount: patch.budget != null ? Number(patch.budget) : null,
        status: 'pending', submittedAt: nowText().slice(0, 16),
        sla: '等待 ' + ((DB.user(approverId) || {}).name || 'PMO') + ' 审批', slaLevel: 'soon',
        relatedProjectId: projectId,
        payload: { projectId: projectId, patch: patch, reason: payload.reason || '', fields: fields },
        comment: ''
      };
      DB.approvals.unshift(a);
      DB.auditLogs.unshift({ id: nextId(DB.auditLogs, 'au'), time: nowText(), userId: Auth.uid(), module: '项目管理', action: '提交项目变更申请 ' + a.code + '（' + p.name + '）', target: p.id, ip: '10.12.8.2' });
      return a;
    },

    /* ---------------- WBS / 任务 ---------------- */
    getWbs: async function (projectId) {
      await delay(300);
      // TODO: replace with real API GET /api/projects/{id}/wbs
      if (!Auth.canViewProject(projectId)) { throw new Error('无权访问该项目（仅项目组成员可见）'); }
      return DB.tasksOf(projectId);
    },

    createTask: async function (data) {
      await delay(560);
      // TODO: replace with real API POST /api/tasks
      var projectTasks = DB.tasksOf(data.projectId);
      var seq = 100 + DB.tasks.length + 1;
      var parent = data.parentId ? DB.task(data.parentId) : null;
      var level = parent ? Math.min(parent.level + 1, 3) : 1;
      var wbs;
      if (parent) {
        var siblings = DB.childrenOf(data.parentId);
        wbs = parent.wbs + '.' + (siblings.length + 1);
      } else {
        var roots = projectTasks.filter(function (t) { return !t.parentId; });
        wbs = String(roots.length + 1);
      }
      var task = {
        id: 't' + seq,
        code: data.projectId.replace('-', '') + '-T-' + seq,
        projectId: data.projectId, parentId: data.parentId || null, level: level, wbs: wbs,
        type: level === 1 ? 'phase' : (data.type || 'task'),
        title: data.title, status: data.status || 'not_started', priority: data.priority || 'medium',
        ownerId: data.ownerId || 'u01', assigneeIds: data.assigneeIds || [], watcherIds: [],
        start: data.start || DB.meta.today, due: data.due || DB.meta.today,
        durationDays: data.durationDays || 1, progress: data.progress || 0,
        estimateHours: Number(data.estimateHours) || 8, spentHours: 0,
        tags: data.tags || ['新建'], description: data.description || '',
        checklist: [], dependencies: data.dependencies || [], syncStatus: 'pending'
      };
      DB.tasks.push(task);
      if (parent && parent.progress === 100) { /* 保持父级状态由用户维护 */ }
      DB.runtimeActivities.unshift({ id: nextId(DB.activities, 'ac'), time: nowText(), userId: Auth.uid(), taskId: task.id, type: 'create', text: '新建任务「' + task.title + '」（WBS ' + wbs + '）' });
      return task;
    },

    updateTask: async function (id, patch) {
      await delay(300);
      // TODO: replace with real API PATCH /api/tasks/{id}
      var t = DB.task(id);
      if (!t) { throw new Error('任务不存在: ' + id); }
      Object.keys(patch).forEach(function (k) { t[k] = patch[k]; });
      DB.runtimeActivities.unshift({ id: nextId(DB.activities, 'ac'), time: nowText(), userId: Auth.uid(), taskId: id, type: 'update', text: '更新任务字段：' + Object.keys(patch).join('、') });
      return t;
    },

    setTaskStatus: async function (id, status) {
      await delay(240);
      // TODO: replace with real API POST /api/tasks/{id}/transitions  { to: status }
      var t = DB.task(id);
      if (!t) { throw new Error('任务不存在'); }
      var old = t.status;
      t.status = status;
      if (status === 'done') { t.progress = 100; }
      else if (status === 'in_progress' && t.progress === 0) { t.progress = 10; }
      DB.runtimeActivities.unshift({ id: nextId(DB.activities, 'ac'), time: nowText(), userId: Auth.uid(), taskId: id, type: 'status', text: '状态由「' + old + '」变更为「' + status + '」' });
      return t;
    },

    moveTaskDate: async function (id, start, due) {
      await delay(260);
      // TODO: replace with real API POST /api/tasks/{id}/reschedule  (含工作日历/依赖校验)
      var t = DB.task(id);
      if (!t) { throw new Error('任务不存在'); }
      if (start) { t.start = start; }
      if (due) { t.due = due; }
      DB.runtimeActivities.unshift({ id: nextId(DB.activities, 'ac'), time: nowText(), userId: Auth.uid(), taskId: id, type: 'date', text: '拖拽调整计划日期 → ' + (t.start || '') + ' 至 ' + t.due });
      return t;
    },

    addComment: async function (taskId, text) {
      await delay(280);
      // TODO: replace with real API POST /api/tasks/{id}/comments
      var list = DB.taskComments(taskId);
      var c = { id: 'cm' + Date.now(), userId: Auth.uid(), time: nowText().slice(0, 16), text: text };
      list.push(c);
      DB.runtimeActivities.unshift({ id: nextId(DB.activities, 'ac'), time: nowText(), userId: Auth.uid(), taskId: taskId, type: 'comment', text: '发表评论：' + text.slice(0, 24) + (text.length > 24 ? '…' : '') });
      return c;
    },

    toggleChecklist: async function (taskId, itemId) {
      await delay(140);
      // TODO: replace with real API PATCH /api/tasks/{id}/checklist/{itemId}
      var t = DB.task(taskId);
      var item = (t.checklist || []).filter(function (c) { return c.id === itemId; })[0];
      if (item) { item.done = !item.done; }
      return item;
    },

    /* ---------------- 日历 / 甘特 ---------------- */
    getCalendar: async function (year, month, filters) {
      await delay(260);
      // TODO: replace with real API GET /api/calendar?year=&month=&ownerId=&projectId=
      filters = filters || {};
      var calPidSet = {};
      Auth.visibleProjectIds().forEach(function (id) { calPidSet[id] = true; });
      return DB.tasks.filter(function (t) {
        if (!calPidSet[t.projectId]) { return false; }
        if (filters.ownerId && filters.ownerId !== 'all' && t.ownerId !== filters.ownerId) { return false; }
        if (filters.projectId && filters.projectId !== 'all' && t.projectId !== filters.projectId) { return false; }
        if (filters.status && filters.status !== 'all' && t.status !== filters.status) { return false; }
        return true;
      });
    },

    getGantt: async function (projectId) {
      await delay(320);
      // TODO: replace with real API GET /api/projects/{id}/gantt?range=...
      if (!Auth.canViewProject(projectId)) { throw new Error('无权访问该项目（仅项目组成员可见）'); }
      return DB.tasksOf(projectId);
    },

    exportGantt: async function (projectId) {
      await delay(700);
      // TODO: replace with real API GET /api/projects/{id}/gantt/export?format=png|pdf
      return { ok: true, fileName: projectId + '-gantt-20261224.pdf' };
    },

    /* ---------------- 工时 ---------------- */
    getMyTimesheet: async function (userId, weekStart) {
      await delay(240);
      // TODO: replace with real API GET /api/timesheets?userId=&weekStart=
      var ts = DB.timesheets.filter(function (x) { return x.userId === userId && x.weekStart === weekStart; })[0];
      if (!ts) {
        /* round15：当前周若无种子工时单，按当前账号负责/参与的任务生成一份
           零工时草稿，保证 PM/成员/PMO 任意身份进入工时页都可直接试填。 */
        var uid0 = userId || Auth.uid();
        if (weekStart === DB.meta.weekStart && Auth) {
          var mine = Auth.scopeTasks(DB.tasks).filter(function (t) {
            return t.ownerId === uid0 || (t.assigneeIds || []).indexOf(uid0) >= 0;
          }).slice(0, 7);
          if (mine.length) {
            return {
              id: 'TS-NEW', userId: uid0, weekStart: weekStart, weekEnd: DB.meta.weekEnd,
              status: 'draft', submittedAt: null, approverId: uid0 === 'u09' ? 'u01' : 'u09', generated: true,
              entries: mine.map(function (t, i) {
                return { id: 'gen' + (i + 1), taskId: t.id, projectId: t.projectId, activityType: t.type || t.category || '项目交付', hoursByDay: [0, 0, 0, 0, 0, 0, 0] };
              })
            };
          }
        }
        return { id: 'TS-NEW', userId: userId, weekStart: weekStart, weekEnd: '2026-12-27', status: 'empty', entries: [] };
      }
      return JSON.parse(JSON.stringify(ts));
    },

    saveTimesheet: async function (id, entries, submit, weekStart) {
      await delay(620);
      // TODO: replace with real API PUT /api/timesheets/{id}  或 POST /api/timesheets/submit
      var actorId = Auth.uid();
      var actor = Auth.user() || {};
      var ws = weekStart || DB.meta.weekStart;
      var we = shiftDateLocal(ws, 6);
      var rangeText = ws.slice(5).replace('-', '.') + '–' + we.slice(5).replace('-', '.');
      var ts = DB.timesheets.filter(function (x) { return x.id === id; })[0];
      if (!ts) {
        ts = { id: id === 'TS-NEW' ? 'TS-' + ws.replace(/-/g, '') + '-' + actorId.toUpperCase() : id, userId: actorId, weekStart: ws, weekEnd: we, status: 'draft', submittedAt: null, approverId: actorId === 'u09' ? 'u01' : 'u09', entries: entries };
        DB.timesheets.push(ts);
      } else {
        ts.entries = entries;
        ts.weekStart = ts.weekStart || ws;
        ts.weekEnd = ts.weekEnd || we;
      }
      if (submit) {
        ts.status = 'submitted';
        ts.submittedAt = nowText();
        var totalHours = entries.reduce(function (s, e) { return s + e.hoursByDay.reduce(function (a, b) { return a + (Number(b) || 0); }, 0); }, 0);
        var approverId = ts.approverId || (actorId === 'u09' ? 'u01' : 'u09');
        DB.approvals.unshift({
          id: nextId(DB.approvals, 'a'), code: 'APR-2026-03' + String(DB.approvals.length), type: 'timesheet',
          title: actor.name + '的周工时单（' + rangeText + '）', applicantId: actorId, approverId: approverId,
          summary: entries.length + ' 个任务 · 项目交付与评审 · 合计 ' + totalHours.toFixed(1) + ' 小时',
          hours: totalHours,
          amount: null, status: 'pending', submittedAt: nowText().slice(0, 16), sla: '等待审批', slaLevel: 'normal', comment: ''
        });
      } else {
        ts.status = 'draft';
      }
      return ts;
    },

    listTimesheetApprovals: async function () {
      await delay(220);
      // TODO: replace with real API GET /api/approvals?type=timesheet&tab=todo
      var uid = Auth.uid();
      return DB.approvals.filter(function (a) { return a.type === 'timesheet' && a.approverId === uid; });
    },

    /* ---------------- 审批 ---------------- */
    listApprovals: async function (tab) {
      await delay(280);
      // TODO: replace with real API GET /api/approvals?tab=pending|initiated|processed
      var uid = Auth.uid();
      if (tab === 'pending') {
        var ids = DB.effectiveApproverIds(uid);
        return DB.approvals.filter(function (a) { return a.status === 'pending' && ids.indexOf(a.approverId) >= 0; });
      }
      if (tab === 'initiated') {
        return DB.approvals.filter(function (a) { return a.applicantId === uid; });
      }
      /* round21（APR-006）：已处理包含本人代理他人审批的记录（actedBy） */
      return DB.approvals.filter(function (a) {
        return a.status !== 'pending' && (a.approverId === uid || a.actedBy === uid);
      });
    },

    /* ---------------- round21：审批治理（APR-002/005/006/007） ---------------- */
    listApprovalRules: async function () {
      await delay(160);
      return DB.approvalRules.slice().sort(function (a, b) { return a.priority - b.priority; });
    },

    /* 条件命中：always 恒命中；amount/hours 按数值比较；delayDays 从延期摘要无法可靠取数时按 >3 规则用于演示 */
    matchApprovalRule: function (a) {
      if (!a) { return null; }
      var enabled = DB.approvalRules.filter(function (r) { return r.enabled && r.types.indexOf(a.type) >= 0; })
        .sort(function (x, y) { return x.priority - y.priority; });
      for (var i = 0; i < enabled.length; i++) {
        var r = enabled[i], c = r.condition || {};
        if (c.field === 'always') { return r; }
        var actual = null;
        if (c.field === 'amount') { actual = a.amount; }
        else if (c.field === 'hours') { actual = a.hours; }
        else if (c.field === 'delayDays') { actual = a.delayDays != null ? a.delayDays : (a.type === 'delay' ? 4 : null); }
        if (actual == null) { continue; }
        var hit = false;
        if (c.op === '>=') { hit = actual >= c.value; }
        else if (c.op === '<=') { hit = actual <= c.value; }
        else if (c.op === '>') { hit = actual > c.value; }
        else if (c.op === '<') { hit = actual < c.value; }
        else if (c.op === '=') { hit = actual === c.value; }
        if (hit) { return r; }
      }
      return enabled[0] || null;
    },

    updateApprovalRule: async function (id, patch) {
      await delay(360);
      if (!Auth.canManageApprovalConfig()) { throw new Error('仅 PMO / 管理员可配置审批规则'); }
      var r = DB.approvalRules.filter(function (x) { return x.id === id; })[0];
      if (!r) { throw new Error('审批规则不存在'); }
      if (typeof patch.enabled === 'boolean') { r.enabled = patch.enabled; }
      if (patch.name) { r.name = String(patch.name).trim(); }
      if (patch.description != null) { r.description = String(patch.description).trim(); }
      if (patch.condition) {
        var v = Number(patch.condition.value);
        r.condition = {
          field: r.condition.field, op: patch.condition.op || r.condition.op,
          value: isNaN(v) ? r.condition.value : v,
          label: patch.condition.label || r.condition.label
        };
      }
      if (patch.nodes && patch.nodes.length) {
        r.nodes = patch.nodes.map(function (n) {
          return { name: String(n.name || '审批节点'), approverIds: (n.approverIds || []).slice(), mode: n.mode || 'single' };
        });
      }
      DB.auditLogs.unshift({ id: nextId(DB.auditLogs, 'au'), time: nowText(), userId: Auth.uid(), module: '审批中心', action: '更新审批规则 ' + r.code, target: r.name, ip: '10.12.8.2' });
      return r;
    },

    listDelegations: async function () {
      await delay(160);
      var today = DB.meta.today;
      var uid = Auth.uid();
      /* APR-006 数据权限：PMO / 管理员可看全部委托；普通用户仅看与本人相关（委托给他人或他人委托给自己） */
      var scope = Auth.canManageApprovalConfig()
        ? DB.delegations
        : DB.delegations.filter(function (d) { return d.delegatorId === uid || d.delegateId === uid; });
      return scope.map(function (d) {
        /* round21：revoked 已停用 > active 生效中 > pending 待生效（开始日在未来）> expired 已过期 */
        var status;
        if (d.status === 'revoked') { status = 'revoked'; }
        else if (DB.delegationActive(d)) { status = 'active'; }
        else if (d.startDate && d.startDate > today) { status = 'pending'; }
        else { status = 'expired'; }
        return Object.assign({}, d, { liveStatus: status, today: today });
      }).sort(function (a, b) { return a.startDate < b.startDate ? 1 : -1; });
    },

    saveDelegation: async function (data) {
      await delay(420);
      var uid = Auth.uid();
      var delegatorId = data.delegatorId || uid;
      /* 普通用户只能为自己设置委托；PMO 可代他人配置 */
      if (delegatorId !== uid && !Auth.canManageApprovalConfig()) { throw new Error('只能设置本人的审批委托'); }
      var delegateId = String(data.delegateId || '').trim();
      if (!delegateId) { throw new Error('请选择代理人'); }
      if (delegateId === delegatorId) { throw new Error('代理人不能是本人'); }
      if (!data.startDate || !data.endDate) { throw new Error('请选择委托起止日期'); }
      if (data.endDate < data.startDate) { throw new Error('结束日期不能早于开始日期'); }
      var overlap = DB.delegations.some(function (d) {
        return d.delegatorId === delegatorId && d.delegateId === delegateId && DB.delegationActive(d) &&
          !(data.endDate < d.startDate || data.startDate > d.endDate);
      });
      if (overlap) { throw new Error('与一条生效中的同类委托有效期重叠'); }
      var d = {
        id: nextId(DB.delegations, 'dg'),
        delegatorId: delegatorId, delegateId: delegateId,
        startDate: data.startDate, endDate: data.endDate,
        reason: String(data.reason || '').trim() || '休假 / 外出期间审批委托',
        status: 'active', createdAt: nowText().slice(0, 16)
      };
      DB.delegations.push(d);
      DB.auditLogs.unshift({ id: nextId(DB.auditLogs, 'au'), time: nowText(), userId: uid, module: '审批中心', action: '新增审批委托', target: DB.user(delegatorId).name + ' → ' + DB.user(delegateId).name + '（' + d.startDate + ' ~ ' + d.endDate + '）', ip: '10.12.8.2' });
      return d;
    },

    revokeDelegation: async function (id) {
      await delay(300);
      var d = DB.delegations.filter(function (x) { return x.id === id; })[0];
      if (!d) { throw new Error('委托记录不存在'); }
      if (d.delegatorId !== Auth.uid() && !Auth.canManageApprovalConfig()) { throw new Error('只能停用本人的委托'); }
      d.status = 'revoked';
      d.revokedAt = nowText().slice(0, 16);
      DB.auditLogs.unshift({ id: nextId(DB.auditLogs, 'au'), time: nowText(), userId: Auth.uid(), module: '审批中心', action: '停用审批委托', target: DB.user(d.delegatorId).name + ' → ' + DB.user(d.delegateId).name, ip: '10.12.8.2' });
      return d;
    },

    /* APR-007：申请人催办待审批单；记录催办次数与时间 */
    urgeApproval: async function (id) {
      await delay(360);
      var a = DB.approvals.filter(function (x) { return x.id === id; })[0];
      if (!a) { throw new Error('审批不存在'); }
      if (a.status !== 'pending') { throw new Error('该审批已处理，无需催办'); }
      var uid = Auth.uid();
      if (a.applicantId !== uid && !Auth.isPMO()) { throw new Error('仅申请人或 PMO 可催办'); }
      a.urgeCount = (a.urgeCount || 0) + 1;
      a.lastUrgeAt = nowText().slice(0, 16);
      DB.auditLogs.unshift({ id: nextId(DB.auditLogs, 'au'), time: nowText(), userId: uid, module: '审批中心', action: '催办 ' + a.code, target: a.title + '（第 ' + a.urgeCount + ' 次）', ip: '10.12.8.2' });
      return a;
    },

    /* APR-007：SLA 与审批效能统计（基于种子 handledAt - submittedAt 的演示口径）
     * 数据口径：PMO / 管理员看全局效能；普通用户仅统计与本人相关（发起 / 审批 / 有效代理 / 实际处理）的单据，
     * 委托数也只计与本人相关的生效委托，与委托列表行级权限保持一致。 */
    getApprovalStats: async function () {
      await delay(120);
      var uid = Auth.uid();
      var canManage = Auth.canManageApprovalConfig();
      var scopeRows = DB.approvals;
      var delegationCount;
      if (!canManage) {
        var approverIds = DB.effectiveApproverIds(uid);
        scopeRows = DB.approvals.filter(function (a) {
          return a.applicantId === uid || approverIds.indexOf(a.approverId) >= 0 || a.actedBy === uid;
        });
        delegationCount = DB.delegations.filter(function (d) {
          return DB.delegationActive(d) && (d.delegatorId === uid || d.delegateId === uid);
        }).length;
      } else {
        delegationCount = DB.delegations.filter(DB.delegationActive).length;
      }
      var handled = scopeRows.filter(function (a) { return a.status !== 'pending' && a.handledAt; });
      function hoursBetween(s, e) {
        var t1 = new Date(String(s).replace(' ', 'T')).getTime();
        var t2 = new Date(String(e).replace(' ', 'T')).getTime();
        if (isNaN(t1) || isNaN(t2) || t2 < t1) { return null; }
        return Math.round((t2 - t1) / 360000) / 10;
      }
      var durations = handled.map(function (a) { return hoursBetween(a.submittedAt, a.handledAt); }).filter(function (h) { return h != null; });
      var avgHours = durations.length ? Math.round(durations.reduce(function (s, h) { return s + h; }, 0) / durations.length * 10) / 10 : 0;
      var pending = scopeRows.filter(function (a) { return a.status === 'pending'; });
      var urgent = pending.filter(function (a) { return a.slaLevel === 'urgent'; }).length;
      var overdue = pending.filter(function (a) { return /超时|已逾期/.test(a.sla || ''); }).length;
      var urgeTotal = scopeRows.reduce(function (s, a) { return s + (a.urgeCount || 0); }, 0);
      var onTime = handled.filter(function (a) {
        var h = hoursBetween(a.submittedAt, a.handledAt);
        return h == null || h <= 24;
      }).length;
      return {
        avgHours: avgHours,
        handledCount: handled.length,
        onTimeRate: handled.length ? Math.round(onTime / handled.length * 100) : 100,
        pendingCount: pending.length, urgentCount: urgent, overdueCount: overdue,
        urgeTotal: urgeTotal,
        delegationCount: delegationCount
      };
    },

    actApproval: async function (id, action, comment) {
      await delay(560);
      // TODO: replace with real API POST /api/approvals/{id}/actions  { action:'approve'|'reject', comment }
      var a = DB.approvals.filter(function (x) { return x.id === id; })[0];
      if (!a) { throw new Error('审批不存在'); }
      if (a.status !== 'pending') { throw new Error('该审批已处理'); }
      if (!Auth.canHandleApproval(a)) { throw new Error('仅指定审批人或其有效代理人可处理该申请'); }
      a.status = action === 'approve' ? 'approved' : 'rejected';
      a.comment = comment || (action === 'approve' ? '同意。' : '请补充材料后重新提交。');
      a.handledAt = nowText().slice(0, 16);
      /* round21（APR-006）：代理操作留痕——actedBy 为实际处理人，delegatedFrom 为原审批人 */
      a.actedBy = Auth.uid();
      a.delegatedFrom = a.approverId !== Auth.uid() ? a.approverId : null;
      if (a.delegatedFrom) {
        var dg = DB.activeDelegationFor(a.approverId, Auth.uid());
        a.delegationId = dg ? dg.id : null;
      }
      /* round15：项目关键信息变更审批通过后，patch 才真正落到项目 */
      if (action === 'approve' && a.type === 'project_change' && a.payload && a.payload.patch) {
        var p = DB.project(a.payload.projectId || a.relatedProjectId);
        if (p) {
          Object.keys(a.payload.patch).forEach(function (k) { p[k] = a.payload.patch[k]; });
          DB.runtimeActivities.unshift({ id: nextId(DB.activities, 'ac'), time: nowText(), userId: Auth.uid(), taskId: null, type: 'update', text: '变更申请 ' + a.code + ' 已通过，项目「' + p.name + '」更新：' + Object.keys(a.payload.patch).join('、') });
        }
      }
      /* round19（COST-006）：费用审批结果回写费用台账，通过后才计入实际成本 */
      if (a.type === 'expense') {
        var exp = DB.expenses.filter(function (x) { return x.approvalId === a.id; })[0];
        if (exp) {
          exp.status = action === 'approve' ? 'approved' : 'rejected';
          exp.handledAt = a.handledAt;
          exp.approverId = a.approverId;
          DB.runtimeActivities.unshift({ id: nextId(DB.activities, 'ac'), time: nowText(), userId: Auth.uid(), taskId: exp.taskId || null, type: 'approval', text: '费用单 ' + exp.code + ' 随审批 ' + a.code + (action === 'approve' ? ' 通过并已入账' : ' 被驳回') });
        }
      }
      var auditAction = (action === 'approve' ? '同意 ' : '驳回 ') + a.code + (a.delegatedFrom ? '（代理人 ' + Auth.user().name + ' 代 ' + DB.user(a.delegatedFrom).name + '）' : '');
      DB.auditLogs.unshift({ id: nextId(DB.auditLogs, 'au'), time: nowText(), userId: Auth.uid(), module: '审批中心', action: auditAction, target: a.title, ip: '10.12.8.2' });
      return a;
    },

    /* ---------------- round22：APR-003 撤回 / 退回修改 / 修改后重新提交 ----------------
     * 状态机：pending ──同意──> approved（终态）
     *                  ──驳回──> rejected（终态）
     *                  ──退回──> returned ──修改重提──> pending（审批人不变，trail 留痕）
     *                  ──撤回──> withdrawn（终态，仅申请人）
     * 所有状态均不删除审批记录；退回 / 重提 / 撤回追加 a.trail 并写审计日志。 */
    withdrawApproval: async function (id) {
      await delay(360);
      // TODO: replace with real API POST /api/approvals/{id}/withdraw
      var a = DB.approvals.filter(function (x) { return x.id === id; })[0];
      if (!a) { throw new Error('审批不存在'); }
      var uid = Auth.uid();
      if (a.applicantId !== uid) { throw new Error('仅申请人本人可撤回该审批'); }
      if (a.status !== 'pending') { throw new Error('仅审批中的申请可以撤回；被退回的申请可修改后重新提交'); }
      var t = nowText().slice(0, 16);
      a.status = 'withdrawn';
      a.withdrawnAt = t;
      if (!a.trail) { a.trail = []; }
      a.trail.push({ type: 'withdraw', at: t, userId: uid, comment: '申请人撤回，流程终止' });
      /* 关联费用单同步为「审批撤回」，避免费用台账仍显示待审批；费用记录本身不删除 */
      if (a.type === 'expense') {
        var expW = DB.expenses.filter(function (x) { return x.approvalId === a.id; })[0];
        if (expW && expW.status === 'pending') {
          expW.status = 'withdrawn';
          expW.handledAt = t;
          DB.runtimeActivities.unshift({ id: nextId(DB.activities, 'ac'), time: nowText(), userId: uid, taskId: expW.taskId || null, type: 'approval', text: '费用单 ' + expW.code + ' 随审批 ' + a.code + ' 被申请人撤回' });
        }
      }
      DB.auditLogs.unshift({ id: nextId(DB.auditLogs, 'au'), time: nowText(), userId: uid, module: '审批中心', action: '撤回 ' + a.code, target: a.title + '（流程终止，审批记录保留不可删除）', ip: '10.12.8.2' });
      return a;
    },

    returnApproval: async function (id, comment) {
      await delay(480);
      // TODO: replace with real API POST /api/approvals/{id}/return  { comment }
      var a = DB.approvals.filter(function (x) { return x.id === id; })[0];
      if (!a) { throw new Error('审批不存在'); }
      if (a.status !== 'pending') { throw new Error('该审批已处理，无法退回'); }
      if (!Auth.canHandleApproval(a)) { throw new Error('仅指定审批人或其有效代理人可退回该申请'); }
      var reason = String(comment || '').trim();
      if (reason.length < 4) { throw new Error('退回修改必须填写至少 4 个字的原因说明'); }
      var uid = Auth.uid();
      var t = nowText().slice(0, 16);
      a.status = 'returned';
      a.returnReason = reason;
      a.comment = reason;
      a.returnedAt = t;
      a.handledAt = t;
      /* 与同意 / 驳回一致的代理留痕，不改原 approverId 与费用归属 */
      a.actedBy = uid;
      a.delegatedFrom = a.approverId !== uid ? a.approverId : null;
      if (a.delegatedFrom) {
        var dg = DB.activeDelegationFor(a.approverId, uid);
        a.delegationId = dg ? dg.id : null;
      }
      if (!a.trail) { a.trail = []; }
      a.trail.push({ type: 'return', at: t, userId: uid, comment: reason });
      if (a.type === 'expense') {
        var exp = DB.expenses.filter(function (x) { return x.approvalId === a.id; })[0];
        if (exp) {
          exp.status = 'returned';
          exp.handledAt = t;
          exp.approverId = a.approverId;
          DB.runtimeActivities.unshift({ id: nextId(DB.activities, 'ac'), time: nowText(), userId: uid, taskId: exp.taskId || null, type: 'approval', text: '费用单 ' + exp.code + ' 随审批 ' + a.code + ' 退回申请人修改' });
        }
      }
      var auditAction = '退回修改 ' + a.code + (a.delegatedFrom ? '（代理人 ' + Auth.user().name + ' 代 ' + DB.user(a.delegatedFrom).name + '）' : '');
      DB.auditLogs.unshift({ id: nextId(DB.auditLogs, 'au'), time: nowText(), userId: uid, module: '审批中心', action: auditAction, target: a.title, ip: '10.12.8.2' });
      return a;
    },

    resubmitApproval: async function (id, note) {
      await delay(420);
      // TODO: replace with real API POST /api/approvals/{id}/resubmit  { note }
      var a = DB.approvals.filter(function (x) { return x.id === id; })[0];
      if (!a) { throw new Error('审批不存在'); }
      var uid = Auth.uid();
      if (a.applicantId !== uid) { throw new Error('仅申请人本人可重新提交该审批'); }
      if (a.status !== 'returned') { throw new Error('仅被退回修改的申请可修改后重新提交'); }
      var msg = String(note || '').trim();
      if (msg.length < 4) { throw new Error('请填写至少 4 个字的修改说明'); }
      var t = nowText().slice(0, 16);
      if (!a.trail) { a.trail = []; }
      a.trail.push({ type: 'resubmit', at: t, userId: uid, comment: msg });
      /* 重新进入审批：审批人不变；退回 / 重提历史保留在 trail，当前意见清空等待终审 */
      a.status = 'pending';
      a.resubmittedAt = t;
      a.resubmitNote = msg;
      a.returnReason = '';
      a.comment = '';
      a.handledAt = null;
      a.actedBy = null;
      a.delegatedFrom = null;
      a.delegationId = null;
      a.sla = '重新进入审批 · 剩余 2 天';
      a.slaLevel = 'normal';
      if (a.type === 'expense') {
        var exp = DB.expenses.filter(function (x) { return x.approvalId === a.id; })[0];
        if (exp) { exp.status = 'pending'; exp.handledAt = null; }
      }
      DB.auditLogs.unshift({ id: nextId(DB.auditLogs, 'au'), time: nowText(), userId: uid, module: '审批中心', action: '修改后重新提交 ' + a.code, target: a.title, ip: '10.12.8.2' });
      return a;
    },

    /* APR-008：审批台账导出筛选（同步查询，供导出弹窗实时计数）。
     * 数据范围：PMO / 管理员可导出全部；普通用户仅本人发起 / 审批 / 有效代理 / 实际处理相关。 */
    queryApprovalsForExport: function (filters) {
      filters = filters || {};
      var uid = Auth.uid();
      var rows;
      if (Auth.canManageApprovalConfig()) {
        rows = DB.approvals.slice();
      } else {
        var approverIds = DB.effectiveApproverIds(uid);
        rows = DB.approvals.filter(function (a) {
          return a.applicantId === uid || approverIds.indexOf(a.approverId) >= 0 || a.actedBy === uid;
        });
      }
      function matchEq(value, q) { return !q || String(value) === String(q); }
      return rows.filter(function (a) {
        if (!matchEq(a.type, filters.type)) { return false; }
        if (!matchEq(a.status, filters.status)) { return false; }
        if (!matchEq(a.applicantId, filters.applicantId)) { return false; }
        if (!matchEq(a.approverId, filters.approverId)) { return false; }
        if (filters.projectId && a.relatedProjectId !== filters.projectId) { return false; }
        var day = String(a.submittedAt || '').slice(0, 10);
        if (filters.dateFrom && day < filters.dateFrom) { return false; }
        if (filters.dateTo && day > filters.dateTo) { return false; }
        return true;
      }).sort(function (x, y) { return x.submittedAt < y.submittedAt ? 1 : (x.submittedAt > y.submittedAt ? -1 : 0); });
    },

    /* APR-008：导出动作写审计（CSV 由视图层生成并触发浏览器下载） */
    recordApprovalExport: async function (filters, count, fileName) {
      await delay(120);
      var f = filters || {};
      var cond = [f.type ? '类型=' + f.type : '', f.status ? '状态=' + f.status : '', f.projectId ? '项目=' + f.projectId : '',
        f.applicantId ? '申请人=' + f.applicantId : '', f.approverId ? '审批人=' + f.approverId : '',
        f.dateFrom ? '起=' + f.dateFrom : '', f.dateTo ? '止=' + f.dateTo : ''].filter(Boolean).join('；') || '无额外筛选（导出权限范围内全部）';
      DB.auditLogs.unshift({ id: nextId(DB.auditLogs, 'au'), time: nowText(), userId: Auth.uid(), module: '审批中心', action: '导出审批台账 CSV（APR-008）', target: fileName + ' · ' + count + ' 条 · 筛选：' + cond, ip: '10.12.8.2' });
      return true;
    },

    /* ---------------- round19：成本与预算（PRD 8.8） ---------------- */
    costTypes: function () { return COST_EXPENSE_TYPES; },

    getCostOverview: async function (filters) {
      await delay(280);
      // TODO: replace with real API GET /api/cost/overview?period=&projectId=
      filters = filters || {};
      var win = costPeriodRange(filters.period || 'all');
      var scopeIds = Auth.costProjectIds();
      if (filters.projectId && filters.projectId !== 'all') {
        if (scopeIds.indexOf(filters.projectId) < 0) { throw new Error('无权查看该项目成本'); }
        scopeIds = [filters.projectId];
      }
      var rows = scopeIds.map(function (pid) { return buildCostRow(pid, win); }).filter(Boolean);
      return {
        period: filters.period || 'all', range: win,
        rows: rows, totals: sumCostRows(rows),
        unrated: collectUnratedTasks(scopeIds),
        canManage: Auth.canManageCost()
      };
    },

    listExpenses: async function (filters) {
      await delay(200);
      // TODO: replace with real API GET /api/cost/expenses
      filters = filters || {};
      var win = costPeriodRange(filters.period || 'all');
      var scope = {};
      Auth.costProjectIds().forEach(function (id) { scope[id] = true; });
      return DB.expenses.filter(function (e) {
        if (!scope[e.projectId]) { return false; }
        if (filters.projectId && filters.projectId !== 'all' && e.projectId !== filters.projectId) { return false; }
        if (filters.type && filters.type !== 'all' && e.type !== filters.type) { return false; }
        if (filters.status && filters.status !== 'all' && e.status !== filters.status) { return false; }
        if (!inDateRange(e.date, win)) { return false; }
        if (filters.keyword) {
          var kw = String(filters.keyword).trim().toLowerCase();
          if (kw) {
            var hay = [e.code, e.title, e.note, e.projectId, e.applicantId].join(' ').toLowerCase();
            if (hay.indexOf(kw) < 0) { return false; }
          }
        }
        return true;
      }).sort(function (a, b) { return a.date < b.date ? 1 : (a.date > b.date ? -1 : 0); });
    },

    createExpense: async function (data) {
      await delay(520);
      // TODO: replace with real API POST /api/cost/expenses（同时发起费用审批）
      if (!Auth.canViewCostModule()) { throw new Error('无成本模块使用权限'); }
      var pid = data.projectId;
      if (Auth.costProjectIds().indexOf(pid) < 0) { throw new Error('无权为该项目登记费用'); }
      var amount = Math.round(Number(data.amount) * 100) / 100;
      if (!(amount > 0)) { throw new Error('费用金额必须大于 0'); }
      var title = String(data.title || '').trim();
      if (!title) { throw new Error('请填写费用事由'); }
      var actor = Auth.user();
      var expId = nextId(DB.expenses, 'e');
      var maxExpCode = DB.expenses.reduce(function (m, e) {
        var mm = String(e.code || '').match(/(\d+)$/); return mm ? Math.max(m, +mm[1]) : m;
      }, 3);
      var exp = {
        id: expId,
        code: 'EXP-2026-' + String(maxExpCode + 1).padStart(3, '0'),
        type: COST_EXPENSE_TYPES[data.type] ? data.type : 'other',
        projectId: pid,
        taskId: data.taskId || null,
        date: data.date || DB.meta.today,
        title: title,
        applicantId: actor.id,
        amount: amount,
        status: 'pending',
        approvalId: null,
        approverId: (DB.project(pid).pmId && DB.project(pid).pmId !== actor.id) ? DB.project(pid).pmId : 'u09',
        handledAt: null,
        invoiceCount: Number(data.invoiceCount) || 0,
        note: String(data.note || '').trim()
      };
      DB.expenses.unshift(exp);

      var maxApprCode = DB.approvals.reduce(function (m, a) {
        var mm = String(a.code || '').match(/(\d+)$/); return mm ? Math.max(m, +mm[1]) : m;
      }, 30);
      var approval = {
        id: nextId(DB.approvals, 'a'),
        code: 'APR-2026-' + String(maxApprCode + 1).padStart(3, '0'),
        type: 'expense',
        title: actor.name + ' · ' + title,
        applicantId: actor.id,
        approverId: exp.approverId,
        summary: (COST_EXPENSE_TYPES[exp.type]) + ' · ' + DB.project(pid).code + ' · ¥' + amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + (exp.invoiceCount ? ' · 发票 ' + exp.invoiceCount + ' 张' : ''),
        hours: null, amount: amount, status: 'pending',
        submittedAt: nowText().slice(0, 16),
        sla: '等待审批', slaLevel: 'normal', comment: ''
      };
      DB.approvals.unshift(approval);
      exp.approvalId = approval.id;
      DB.auditLogs.unshift({ id: nextId(DB.auditLogs, 'au'), time: nowText(), userId: actor.id, module: '成本管理', action: '登记费用 ' + exp.code + '（¥' + amount + '）并提交审批 ' + approval.code, target: pid, ip: '10.12.8.2' });
      DB.runtimeActivities.unshift({ id: nextId(DB.activities, 'ac'), time: nowText(), userId: actor.id, taskId: exp.taskId, type: 'approval', text: '提交费用单 ' + exp.code + '：' + title + '，金额 ¥' + amount });
      return { expense: exp, approval: approval };
    },

    updateCostConfig: async function (projectId, patch) {
      await delay(420);
      // TODO: replace with real API PUT /api/cost/budgets/{projectId}
      if (!Auth.canManageCost()) { throw new Error('仅 PMO / 财务可维护预算拆分与预警阈值'); }
      var p = DB.project(projectId);
      if (!p) { throw new Error('项目不存在'); }
      var fallbackLabor = Math.round(p.budget * 0.6 / 10000) * 10000;
      var cfg = DB.costConfigs[projectId] || (DB.costConfigs[projectId] = { projectId: projectId, laborBudget: fallbackLabor, expenseBudget: p.budget - fallbackLabor, threshold: 80 });
      if (patch.totalBudget != null && patch.totalBudget !== '') {
        var tb = Math.max(0, Math.round(Number(patch.totalBudget)));
        if (!(tb > 0)) { throw new Error('项目总预算必须大于 0'); }
        p.budget = tb;
      }
      if (patch.laborBudget != null && patch.laborBudget !== '') { cfg.laborBudget = Math.max(0, Math.round(Number(patch.laborBudget))); }
      if (patch.expenseBudget != null && patch.expenseBudget !== '') { cfg.expenseBudget = Math.max(0, Math.round(Number(patch.expenseBudget))); }
      if (patch.threshold != null && patch.threshold !== '') { cfg.threshold = Math.min(100, Math.max(50, Math.round(Number(patch.threshold)))); }
      DB.auditLogs.unshift({ id: nextId(DB.auditLogs, 'au'), time: nowText(), userId: Auth.uid(), module: '成本管理', action: '更新「' + p.name + '」预算拆分（人工 ' + cfg.laborBudget + ' / 费用 ' + cfg.expenseBudget + '）与预警阈值 ' + cfg.threshold + '%', target: projectId, ip: '10.12.8.2' });
      return { project: p, config: cfg };
    },

    exportCostLedger: async function (filters) {
      await delay(700);
      // TODO: replace with real API GET /api/cost/export
      return { ok: true, fileName: '成本台账_' + ((filters && filters.period) || 'all') + '_2026W52.xlsx' };
    },

    /* ---------------- 报表 ---------------- */
    getReports: async function (filters) {
      await delay(420);
      // TODO: replace with real API GET /api/reports/portfolio?range=&programId=&projectId=&dept=
      filters = filters || {};
      /* 时间口径：按任务计划截止日（due）落入所选周期过滤；all 表示组合全量 */
      var rangeWin = null;
      if (filters.range && filters.range !== 'all') {
        var base = new Date(DB.meta.today + 'T00:00:00');
        if (filters.range === 'week') {
          var mondayOffset = (base.getDay() + 6) % 7; /* 周一为一周起点 */
          var ws = new Date(base); ws.setDate(base.getDate() - mondayOffset);
          var we = new Date(ws); we.setDate(ws.getDate() + 6);
          rangeWin = [ws, we];
        } else if (filters.range === 'month') {
          rangeWin = [new Date(base.getFullYear(), base.getMonth(), 1), new Date(base.getFullYear(), base.getMonth() + 1, 0)];
        } else if (filters.range === 'quarter') {
          var q0 = Math.floor(base.getMonth() / 3);
          rangeWin = [new Date(base.getFullYear(), q0 * 3, 1), new Date(base.getFullYear(), q0 * 3 + 3, 0)];
        }
      }
      function dueInRange(due) {
        if (!rangeWin) { return true; }
        var d = new Date(due + 'T00:00:00');
        return d >= rangeWin[0] && d <= rangeWin[1];
      }
      var reportPidSet = {};
      Auth.visibleProjectIds().forEach(function (id) { reportPidSet[id] = true; });
      var tasks = DB.tasks.filter(function (t) {
        var p = DB.project(t.projectId);
        if (!reportPidSet[t.projectId]) { return false; }
        if (filters.projectId && filters.projectId !== 'all' && t.projectId !== filters.projectId) { return false; }
        if (filters.programId && filters.programId !== 'all' && (!p || p.programId !== filters.programId)) { return false; }
        if (!dueInRange(t.due)) { return false; }
        return true;
      });
      var statusDist = { not_started: 0, in_progress: 0, in_review: 0, done: 0, paused: 0, cancelled: 0 };
      tasks.forEach(function (t) { statusDist[t.status] = (statusDist[t.status] || 0) + 1; });
      return {
        total: tasks.length,
        done: statusDist.done,
        completionRate: tasks.length ? Math.round(statusDist.done / tasks.length * 100) : 0,
        overdue: tasks.filter(function (t) { return t.due < DB.meta.today && ['not_started', 'in_progress', 'in_review', 'paused'].indexOf(t.status) >= 0; }).length,
        statusDist: statusDist,
        projects: Auth.visibleProjects(),
        tasks: tasks
      };
    },

    exportReport: async function (opts) {
      await delay(800);
      // TODO: replace with real API POST /api/reports/export  { format, sections }
      return { ok: true, fileName: '项目组合报表_2026W52.' + (opts.format === 'pdf' ? 'pdf' : 'xlsx') };
    },

    subscribeReport: async function (data) {
      await delay(650);
      // TODO: replace with real API POST /api/reports/subscriptions
      DB.auditLogs.unshift({ id: nextId(DB.auditLogs, 'au'), time: nowText(), userId: Auth.uid(), module: '报表中心', action: '订阅报表：' + data.frequency + ' 发送至 ' + data.channel, target: data.reportType, ip: '10.12.8.2' });
      return { ok: true };
    },

    /* ---------------- 飞书集成 ---------------- */
    testFeishu: async function () {
      await delay(1400);
      // TODO: replace with real API POST /api/integrations/feishu/test-connection
      // 原型固定成功；真实环境应返回 tenant_access_token 校验与权限探测结果
      DB.feishu.lastCheck = nowText();
      DB.feishu.latencyMs = 120 + Math.floor(Math.random() * 120);
      return { ok: true, latencyMs: DB.feishu.latencyMs, tenant: DB.feishu.tenant };
    },

    saveFeishuConfig: async function (cfg) {
      await delay(700);
      // TODO: replace with real API PUT /api/integrations/feishu/config （密钥应写密钥管理服务）
      if (cfg.appId) { DB.feishu.appId = cfg.appId; DB.feishu.appIdMasked = cfg.appId.slice(0, 7) + '••••' + cfg.appId.slice(-4); }
      DB.feishu.appSecretSet = !!cfg.appSecret;
      DB.feishu.verificationTokenSet = !!cfg.verificationToken;
      DB.feishu.encryptKeySet = !!cfg.encryptKey;
      DB.auditLogs.unshift({ id: nextId(DB.auditLogs, 'au'), time: nowText(), userId: 'u10', module: '飞书集成', action: '更新应用配置（App ID / 密钥 / Token）', target: DB.feishu.appIdMasked, ip: '10.12.9.10' });
      return { ok: true };
    },

    retrySync: async function (mappingOrLogId) {
      await delay(900);
      // TODO: replace with real API POST /api/integrations/feishu/sync/{id}/retry
      var mapping = DB.feishu.mappings.filter(function (m) { return m.id === mappingOrLogId || ('l' + m.id.slice(2)) === mappingOrLogId; })[0];
      if (mapping && mapping.status === 'failed') {
        mapping.status = 'synced';
        mapping.lastSync = nowText().slice(0, 16);
        delete mapping.error;
        var t = DB.task(mapping.taskId);
        if (t) { t.syncStatus = 'synced'; }
        DB.syncLogs.unshift({ id: nextId(DB.syncLogs, 'l'), time: nowText(), entity: '任务', direction: 'PM → 飞书', action: '手动重试同步成功', status: 'success', message: (mapping.pmCode || mapping.taskId) + ' 重试后同步成功，映射 ' + mapping.feishuId, requestId: 'req_retry_' + Date.now().toString(16) });
      } else {
        var log = DB.syncLogs.filter(function (l) { return l.id === mappingOrLogId; })[0];
        if (log && log.status === 'failed') { log.status = 'success'; log.message = log.message + '（手动重试成功）'; }
        DB.syncLogs.unshift({ id: nextId(DB.syncLogs, 'l'), time: nowText(), entity: '重试', direction: 'PM → 飞书', action: '手动重试失败事件', status: 'success', message: '事件 ' + mappingOrLogId + ' 已重新投递并成功', requestId: 'req_retry_' + Date.now().toString(16) });
      }
      return { ok: true };
    },

    /* ---------------- 系统管理 ---------------- */
    listUsers: async function () {
      await delay(220);
      // TODO: replace with real API GET /api/admin/users
      return DB.users.slice();
    },

    createUser: async function (data) {
      await delay(620);
      // TODO: replace with real API POST /api/admin/users
      var roleLabel = data.roleLabel || USER_ROLE_LABELS[data.role] || data.role;
      var u = {
        id: nextId(DB.users, 'u'), name: data.name, email: data.email, phone: data.phone || '',
        department: data.department, role: data.role, roleLabel: roleLabel, title: data.title || '',
        color: USER_AVATAR_PALETTE[DB.users.length % USER_AVATAR_PALETTE.length],
        feishuOpenId: '', feishuBound: false, status: 'active', lastLoginAt: '—（从未登录）'
      };
      DB.users.push(u);
      writeAudit('组织权限', '新增用户「' + u.name + '」（' + roleLabel + '）', u.id, { after: '部门：' + u.department + '；邮箱：' + u.email });
      return u;
    },

    /* Round23 AUTH-002：禁用 / 启用账号 */
    setUserStatus: async function (id, status) {
      await delay(380);
      // TODO: replace with real API PATCH /api/admin/users/:id/status
      var u = DB.user(id);
      var beforeLabel = u.status === 'disabled' ? '停用（禁止登录）' : '在职（可登录）';
      u.status = status;
      writeAudit('组织权限', (status === 'disabled' ? '禁用账号' : '启用账号') + '「' + u.name + '」', id, {
        before: '账号状态：' + beforeLabel,
        after: '账号状态：' + (status === 'disabled' ? '停用（禁止登录）' : '在职（可登录）')
      });
      return u;
    },

    /* Round23 AUTH-001：CSV 批量导入（重复邮箱明确跳过） */
    importUsers: async function (rows) {
      await delay(900);
      // TODO: replace with real API POST /api/admin/users/import（multipart 或解析后 JSON）
      var created = [], skipped = [];
      rows.forEach(function (r, i) {
        var name = (r.name || '').trim();
        var email = (r.email || '').trim().toLowerCase();
        var phone = (r.phone || '').trim();
        var department = (r.department || '').trim() || '项目管理部';
        var role = (r.role || 'member').trim();
        var roleLabel = r.roleLabel || USER_ROLE_LABELS[role] || role;
        if (!name || !email) {
          skipped.push({ rowNo: i + 2, name: name || '（空）', email: email || '（空）', reason: '姓名或邮箱缺失' });
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          skipped.push({ rowNo: i + 2, name: name, email: email, reason: '邮箱格式不正确' });
          return;
        }
        var dupExisting = DB.users.some(function (u) { return u.email.toLowerCase() === email; });
        var dupBatch = created.some(function (u) { return u.email.toLowerCase() === email; });
        if (dupExisting || dupBatch) {
          skipped.push({ rowNo: i + 2, name: name, email: email, reason: dupExisting ? '邮箱账号已存在，重复账号未导入' : '文件内邮箱重复' });
          return;
        }
        var u = {
          id: nextId(DB.users, 'u'), name: name, email: email, phone: phone,
          department: department, role: role, roleLabel: roleLabel, title: r.title || '',
          color: USER_AVATAR_PALETTE[DB.users.length % USER_AVATAR_PALETTE.length],
          feishuOpenId: '', feishuBound: false, status: 'active', lastLoginAt: '—（从未登录）'
        };
        DB.users.push(u);
        created.push(u);
      });
      writeAudit('组织权限', 'CSV 批量导入用户：成功 ' + created.length + ' 人 / 跳过 ' + skipped.length + ' 行', '用户批量导入', {
        after: created.length ? '新增：' + created.map(function (u) { return u.name; }).join('、') : '无新增'
      });
      return { created: created, skipped: skipped };
    },

    /* ---------------- Round23 ORG-001/002：部门 / 用户组 / 通讯录同步 ---------------- */
    listDepartments: async function () { await delay(160); return DB.departments.slice(); },
    listUserGroups: async function () { await delay(160); return DB.userGroups.slice(); },

    createDepartment: async function (data) {
      await delay(420);
      var parent = data.parentId ? DB.departments.filter(function (d) { return d.id === data.parentId; })[0] : null;
      var d = {
        id: nextId(DB.departments, 'd'), name: data.name.trim(), parentId: data.parentId || 'd0',
        leaderId: data.leaderId || null, feishuDeptId: 'od-local-' + Date.now().toString(36), status: 'active'
      };
      DB.departments.push(d);
      writeAudit('组织权限', '新增部门「' + d.name + '」', d.id, { after: '上级部门：' + (parent ? parent.name : '启明数字科技（根）') });
      return d;
    },

    syncContactNow: async function () {
      await delay(1500);
      // TODO: replace with real API POST /api/admin/feishu/contact-sync
      var info = DB.contactSyncInfo;
      info.lastAt = nowText();
      info.lastType = '手动全量';
      writeAudit('组织权限', '手动同步飞书通讯录', '部门 ' + info.departments + ' / 用户 ' + info.users, {
        after: '部门（含子组）' + (info.departments + info.subDepartments) + ' 个、用户 ' + info.users + ' 人；已绑定 ' + info.bound + ' 人，失败 0 人'
      });
      return { ok: true, info: info };
    },

    /* ORG-002：离职人员任务批量转交（负责人 + 协助人） */
    transferUserTasks: async function (fromId, toId) {
      await delay(700);
      var from = DB.user(fromId), to = DB.user(toId);
      var nOwner = 0, nMember = 0;
      DB.tasks.forEach(function (t) {
        if (t.ownerId === fromId) { t.ownerId = toId; nOwner++; }
        if (Object.prototype.toString.call(t.assigneeIds) === '[object Array]') {
          var idx = t.assigneeIds.indexOf(fromId);
          if (idx >= 0) {
            t.assigneeIds.splice(idx, 1);
            if (t.assigneeIds.indexOf(toId) < 0) { t.assigneeIds.push(toId); }
            nMember++;
          }
        }
      });
      writeAudit('组织权限', '离职任务批量转交：' + from.name + ' → ' + to.name, fromId + '→' + toId, {
        before: from.name + ' 名下负责 / 参与任务',
        after: '转移负责人任务 ' + nOwner + ' 个、协助人任务 ' + nMember + ' 个'
      });
      return { ok: true, ownerCount: nOwner, memberCount: nMember };
    },

    /* ---------------- Round23 AUTH-005：安全策略 / 登录日志 ---------------- */
    getSecurityPolicy: async function () { await delay(120); return DB.securityPolicy; },

    updateSecurityPolicy: async function (patch) {
      await delay(360);
      var p = DB.securityPolicy;
      var labels = {
        mfaAdmin: '管理员 / PMO 强制 MFA', mfaAll: '全员 MFA', ssoEnabled: '企业 SSO',
        ipAllowlistEnabled: 'IP 白名单', passwordMinLength: '密码最小长度',
        failLockThreshold: '失败锁定阈值', failLockMinutes: '锁定时长（分钟）', sessionHours: '会话时长（小时）'
      };
      var changes = [];
      Object.keys(patch).forEach(function (k) {
        if (p[k] !== patch[k]) {
          changes.push({ label: labels[k] || k, before: String(p[k]), after: String(patch[k]) });
          p[k] = patch[k];
        }
      });
      if (changes.length) {
        writeAudit('系统管理', '更新安全策略：' + changes.map(function (c) { return c.label; }).join('、'), 'security-policy', {
          before: changes.map(function (c) { return c.label + ' ' + c.before; }).join('；'),
          after: changes.map(function (c) { return c.label + ' ' + c.after; }).join('；')
        });
      }
      return p;
    },

    listLoginLogs: async function () { await delay(180); return DB.loginLogs.slice(); },

    /* ---------------- Round23 TASK-004：自定义字段 ---------------- */
    listCustomFields: async function () { await delay(180); return DB.customFields.slice(); },

    createCustomField: async function (data) {
      await delay(420);
      var f = {
        id: nextId(DB.customFields, 'cf'), name: data.name.trim(),
        code: (data.code || ('field_' + Date.now().toString(36))).trim(),
        type: data.type, appliesTo: data.appliesTo, options: data.options || [],
        required: !!data.required, visibleInForm: data.visibleInForm !== false, enabled: true,
        updatedAt: nowText().slice(0, 16), updatedBy: Auth.uid()
      };
      DB.customFields.push(f);
      writeAudit('系统管理', '新增自定义字段「' + f.name + '」（' + f.code + '）', f.id, {
        after: '对象：' + f.appliesTo + '；类型：' + f.type + '；必填：' + (f.required ? '是' : '否')
      });
      return f;
    },

    updateCustomField: async function (id, patch) {
      await delay(300);
      var f = DB.customFields.filter(function (x) { return x.id === id; })[0];
      if (!f) { return null; }
      var before = [];
      Object.keys(patch).forEach(function (k) {
        if (JSON.stringify(f[k]) !== JSON.stringify(patch[k])) {
          before.push(k + ': ' + JSON.stringify(f[k]));
          f[k] = patch[k];
        }
      });
      f.updatedAt = nowText().slice(0, 16);
      f.updatedBy = Auth.uid();
      writeAudit('系统管理', '修改自定义字段「' + f.name + '」', id, { before: before.join('；') || '无变化', after: JSON.stringify(patch) });
      return f;
    },

    deleteCustomField: async function (id) {
      await delay(300);
      var idx = -1, f = null;
      DB.customFields.forEach(function (x, i) { if (x.id === id) { idx = i; f = x; } });
      if (idx >= 0) { DB.customFields.splice(idx, 1); writeAudit('系统管理', '删除自定义字段「' + f.name + '」', id); }
      return { ok: true };
    },

    /* ---------------- Round23 PROJ-003：项目模板 ---------------- */
    listProjectTemplates: async function () { await delay(200); return DB.projectTemplates.slice(); },

    toggleTemplate: async function (id) {
      await delay(260);
      var t = DB.projectTemplates.filter(function (x) { return x.id === id; })[0];
      t.enabled = !t.enabled;
      writeAudit('系统管理', (t.enabled ? '启用项目模板' : '停用项目模板') + '「' + t.name + '」', id);
      return t;
    },

    createProjectFromTemplate: async function (id, data) {
      await delay(900);
      // TODO: replace with real API POST /api/admin/project-templates/:id/instantiate
      var t = DB.projectTemplates.filter(function (x) { return x.id === id; })[0];
      t.uses = (t.uses || 0) + 1;
      var code = (data.code || '').trim() || nextId(DB.projects, 'PRJ-');
      var project = {
        id: code, code: code, name: data.name.trim(), programId: 'PRG-01',
        ownerId: data.ownerId || Auth.uid(), status: 'in_progress', health: 'green',
        progress: 0, start: data.startDate || nowText().slice(0, 10), end: data.dueDate || '',
        budget: 0, actual: 0, taskCount: (t.metrics && t.metrics.wbs) || 0,
        description: '由项目模板「' + t.name + '」初始化生成 WBS 骨架、里程碑、角色与审批流（原型模拟）。'
      };
      DB.projects.unshift(project);
      writeAudit('项目模板', '从模板「' + t.name + '」创建项目「' + data.name + '」', code, {
        after: '模板 ' + t.code + '；项目经理 ' + (data.ownerName || '—') + '；计划启动 ' + (data.startDate || '—') + '；项目编号 ' + code
      });
      return { ok: true, code: code, template: t.code, projectId: project.id };
    },

    /* ---------------- Round23 OWNER-006 / TIME-005 / RPT-007：通知规则 ---------------- */
    listNotificationRules: async function () { await delay(160); return DB.notificationRules.slice(); },

    updateNotificationRule: async function (id, patch) {
      await delay(240);
      var r = DB.notificationRules.filter(function (x) { return x.id === id; })[0];
      if (patch.channels) { r.channels = Object.assign({}, r.channels, patch.channels); delete patch.channels; }
      Object.keys(patch).forEach(function (k) { r[k] = patch[k]; });
      writeAudit('系统管理', '更新通知规则「' + r.name + '」', id, { after: '启用：' + (r.enabled ? '是' : '否') + '；渠道：站内 ' + (r.channels.inapp ? '开' : '关') + ' / 飞书 ' + (r.channels.feishu ? '开' : '关') + ' / 邮件 ' + (r.channels.email ? '开' : '关') });
      return r;
    },

    getReminderConfig: async function () { await delay(120); return DB.reminderConfig; },
    updateReminderConfig: async function (patch) {
      await delay(260);
      Object.assign(DB.reminderConfig, patch);
      writeAudit('系统管理', '更新工时催填策略', 'reminder-config', { after: JSON.stringify(DB.reminderConfig) });
      return DB.reminderConfig;
    },

    /* TIME-005：本周（DB.meta.weekStart）尚未提交工时单的在职成员 */
    listMissingTimesheetUsers: async function () {
      await delay(200);
      var submitted = {};
      DB.timesheets.forEach(function (ts) {
        if (ts.weekStart === DB.meta.weekStart && ts.status !== 'empty') { submitted[ts.userId] = true; }
      });
      return DB.users.filter(function (u) { return u.status !== 'disabled' && !submitted[u.id]; });
    },

    runTimesheetReminder: async function (userIds) {
      await delay(800);
      var targets = DB.users.filter(function (u) { return userIds.indexOf(u.id) >= 0; });
      DB.reminderConfig.lastRemindAt = nowText();
      DB.reminderConfig.lastRemindCount = targets.length;
      writeAudit('工时管理', '一键催填本周（' + DB.meta.weekStart + '）工时单：' + targets.length + ' 人', 'timesheet-reminder', {
        after: '催办对象：' + targets.map(function (u) { return u.name; }).join('、')
      });
      return { ok: true, sent: targets.length, names: targets.map(function (u) { return u.name; }) };
    },

    listScheduledReports: async function () { await delay(160); return DB.scheduledReports.slice(); },

    toggleScheduledReport: async function (id) {
      await delay(240);
      var r = DB.scheduledReports.filter(function (x) { return x.id === id; })[0];
      r.enabled = !r.enabled;
      writeAudit('系统管理', (r.enabled ? '启用定时报告' : '停用定时报告') + '「' + r.name + '」', id);
      return r;
    },

    /* ---------------- Round23 §11.2：备份与恢复演练 ---------------- */
    listBackupCenter: async function () {
      await delay(200);
      return { records: DB.backupRecords.slice(), drills: DB.restoreDrills.slice(), storage: DB.storageInfo };
    },

    createBackup: async function () {
      await delay(1600);
      // TODO: replace with real API POST /api/admin/backups
      var gb = (4.8 + Math.random() * 0.25).toFixed(2);
      var rec = {
        id: nextId(DB.backupRecords, 'bk'), time: nowText(), type: '手动全量',
        size: gb + ' GB', status: 'success', duration: '18 分 06 秒',
        operator: DB.user(Auth.uid()).name, location: 'oss://pm-backup/manual/' + Date.now().toString(36) + '-full'
      };
      DB.backupRecords.unshift(rec);
      writeAudit('系统管理', '手动立即备份（每日全量 + WAL 归档）', rec.id, { after: rec.size + '；位置 ' + rec.location });
      return rec;
    },

    runRestoreDrill: async function () {
      await delay(1800);
      // TODO: replace with real API POST /api/admin/restore-drills
      var latest = DB.backupRecords[0];
      var drill = {
        id: nextId(DB.restoreDrills, 'rd'), time: nowText(), env: '隔离预发布环境',
        source: latest.id + '（' + latest.time.slice(0, 10) + ' 全量）+ WAL',
        rto: '2 小时 46 分（演练模拟）', rpo: '≤ 15 分钟（WAL 回放）', result: 'pass',
        checker: Auth.uid(), note: '演练自动校验：核心表行数一致，附件抽检通过，恢复服务健康检查 22/22 正常'
      };
      DB.restoreDrills.unshift(drill);
      writeAudit('系统管理', '发起恢复演练并通过', drill.id, { after: 'RTO ' + drill.rto + '；RPO ' + drill.rpo });
      return drill;
    },

    listRates: async function () {
      await delay(200);
      // TODO: replace with real API GET /api/admin/cost-rates
      return DB.rates.slice();
    },

    createRate: async function (data) {
      await delay(580);
      // TODO: replace with real API POST /api/admin/cost-rates
      var r = {
        id: nextId(DB.rates, 'r'), targetType: data.targetType,
        targetId: data.targetId || ('role-' + Date.now()), name: data.name, roleName: data.roleName || '自定义角色',
        hourlyRate: Number(data.hourlyRate), currency: 'CNY',
        effectiveFrom: data.effectiveFrom, effectiveTo: data.effectiveTo || '2027-12-31'
      };
      DB.rates.push(r);
      DB.auditLogs.unshift({ id: nextId(DB.auditLogs, 'au'), time: nowText(), userId: 'u08', module: '成本费率', action: '新增费率 ¥' + r.hourlyRate + '/h（' + r.name + '）', target: r.id, ip: '10.12.10.6' });
      return r;
    },

    listAuditLogs: async function () {
      await delay(240);
      // TODO: replace with real API GET /api/admin/audit-logs
      return DB.auditLogs.slice();
    }
  };

  global.PM_API = PM_API;
})(typeof window !== 'undefined' ? window : globalThis);
