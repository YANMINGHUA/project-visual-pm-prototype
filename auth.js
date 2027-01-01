/* =====================================================================
 * auth.js — round28：本地账号体系与项目成员自助管理
 * 职责：
 *   1) 账号注册 / 邮箱密码登录 / 会话保持（localStorage，单浏览器独立）
 *   2) 成员关系与自建项目持久化（刷新后不丢失）
 *   3) 项目成员角色（项目经理 / 成员 / 观察者只读）与权限判定覆盖
 * 说明：本文件仍是【纯前端静态原型】，后端接口未接入，
 *       口令仅做加盐摘要（防明文落盘），不具备真实生产级安全性。
 * 依赖：window.PM_DB / PM_API / PM_AUTH（api.js 已定义 PM_AUTH）
 * ===================================================================== */
(function (global) {
  'use strict';

  var DB = global.PM_DB;
  var Auth = global.PM_AUTH;
  if (!DB || !Auth) { return; }

  var KEY_ACCOUNTS = 'pm.accounts.v1';   /* 注册账号库（含口令摘要，不含明文） */
  var KEY_MEMBERS = 'pm.members.v1';     /* 项目成员关系覆盖：{ pid: { pmId, memberIds, memberRoles } } */
  var KEY_PROJECTS = 'pm.projects.v1';   /* 前端自建项目快照 */
  var KEY_SESSION = Auth.KEY || 'pm.session.v1';

  var ROLE_LABEL = { pm: '项目经理', member: '项目成员', viewer: '观察者（只读）', none: '已移出' };
  var AVATAR_COLORS = ['#2563EB', '#0F766E', '#7C3AED', '#DB2777', '#D97706', '#0891B2', '#65A30D', '#EA580C', '#4F46E5', '#0D9488'];

  /* 加载时记录的内置演示账号（用于登录屏「一键体验」，注册账号必须走密码） */
  var SEED_UIDS = DB.users.map(function (u) { return u.id; });

  function readJSON(key, fallback) {
    try {
      var raw = global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function writeJSON(key, val) {
    try { global.localStorage.setItem(key, JSON.stringify(val)); return true; }
    catch (e) { return false; }
  }
  function nowStamp() {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  /* 演示级口令摘要（djb2 双路 + 随机盐）。真实环境必须由后端 bcrypt / argon2 处理。 */
  function digest(pwd, salt) {
    var s = String(salt) + '::' + String(pwd);
    var h1 = 5381, h2 = 52711;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = ((h1 * 33) ^ c) >>> 0;
      h2 = ((h2 * 31) + c) >>> 0;
    }
    return ('0000000' + h1.toString(16)).slice(-8) + ('0000000' + h2.toString(16)).slice(-8);
  }
  function makeSalt() {
    return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  }

  function accountList() { return readJSON(KEY_ACCOUNTS, []); }
  function saveAccountList(list) { return writeJSON(KEY_ACCOUNTS, list); }
  function findAccount(email) {
    var target = String(email || '').trim().toLowerCase();
    if (!target) { return null; }
    var list = accountList();
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].email).toLowerCase() === target) { return list[i]; }
    }
    return null;
  }
  function nextUid(list) {
    var max = 12;
    list.forEach(function (rec) {
      var m = String(rec.uid || '').match(/^u(\d+)$/);
      if (m) { max = Math.max(max, parseInt(m[1], 10)); }
    });
    return 'u' + String(max + 1).padStart(2, '0');
  }

  /* 注册账号注入 DB.users；同时补齐头像底色规则（.av-uNN 由 styles.css 静态定义） */
  var avatarStyleEl = null;
  function ensureAvatarRule(uid, color) {
    if (!global.document || !document.head) { return; }
    if (!avatarStyleEl) {
      avatarStyleEl = document.getElementById('pm-auth-avatar-style');
      if (!avatarStyleEl) {
        avatarStyleEl = document.createElement('style');
        avatarStyleEl.id = 'pm-auth-avatar-style';
        document.head.appendChild(avatarStyleEl);
      }
    }
    var rule = '.av-' + uid + '{background:' + (color || '#2563EB') + '}';
    if (avatarStyleEl.textContent.indexOf(rule) < 0) { avatarStyleEl.textContent += rule; }
  }
  function applyAccount(rec) {
    if (!rec || !rec.uid) { return null; }
    /* 注意：DB.user() 找不到时会回退 users[0]，因此必须用 id 显式判重 */
    var exists = DB.users.some(function (x) { return x.id === rec.uid; });
    var u = DB.user(rec.uid);
    if (!exists) {
      u = {
        id: rec.uid, name: rec.name, email: rec.email,
        department: rec.department || '外部协作', role: rec.role || 'member',
        roleLabel: rec.roleLabel || '项目成员', title: rec.title || '项目成员',
        color: rec.color || '#2563EB', feishuOpenId: '', feishuBound: false,
        registered: true, createdAt: rec.createdAt || ''
      };
      DB.users.push(u);
    }
    ensureAvatarRule(rec.uid, rec.color);
    return u;
  }

  /* ---------------- 成员关系持久化 ---------------- */
  function applyMembership(projectId, rec) {
    var p = DB.project(projectId);
    if (!p || !rec) { return; }
    if (rec.pmId) { p.pmId = rec.pmId; }
    if (rec.memberIds) { p.memberIds = rec.memberIds.slice(); }
    p.memberRoles = rec.memberRoles || {};
  }
  function persistMembership(projectId, data) {
    var map = readJSON(KEY_MEMBERS, {});
    map[projectId] = {
      pmId: data.pmId || null,
      memberIds: (data.memberIds || []).slice(),
      memberRoles: data.memberRoles || {}
    };
    writeJSON(KEY_MEMBERS, map);
  }
  function persistProject(p) {
    if (!p || !p.id) { return; }
    var list = readJSON(KEY_PROJECTS, []);
    var snap = JSON.parse(JSON.stringify(p));
    var hit = -1;
    list.forEach(function (x, i) { if (x.id === p.id) { hit = i; } });
    if (hit >= 0) { list[hit] = snap; } else { list.push(snap); }
    writeJSON(KEY_PROJECTS, list);
  }

  /* ---------------- 启动时还原（账号 → 成员关系 → 自建项目） ---------------- */
  function hydrate() {
    accountList().forEach(applyAccount);
    /* 先还原自建项目，再回填成员关系（否则成员关系找不到 PRJ-21 这类新项目） */
    readJSON(KEY_PROJECTS, []).forEach(function (cp) {
      if (!cp || !cp.id) { return; }
      if (DB.projects.some(function (x) { return x.id === cp.id; })) { return; }
      DB.projects.push(cp);
    });
    var map = readJSON(KEY_MEMBERS, {});
    Object.keys(map).forEach(function (pid) { applyMembership(pid, map[pid]); });
  }

  /* 成员名单口径统一：显式移出（memberRoles[uid] === 'none'）的账号不再计入 */
  var baseMemberIds = DB.projectMemberIds;
  DB.projectMemberIds = function (projectId) {
    var p = DB.project(projectId);
    var roles = (p && p.memberRoles) || {};
    return baseMemberIds(projectId).filter(function (uid) { return roles[uid] !== 'none'; });
  };

  hydrate();

  /* ============================================================
   * 一、对 PM_AUTH 的账号能力扩展
   * ============================================================ */
  Auth.ACCOUNTS_KEY = KEY_ACCOUNTS;
  Auth.ROLE_LABEL = ROLE_LABEL;
  Auth.accountCount = function () { return accountList().length; };
  Auth.isSeedUser = function (uid) { return SEED_UIDS.indexOf(uid) >= 0; };
  Auth.registeredAccounts = function () { return accountList(); };

  Auth.register = function (input) {
    input = input || {};
    var name = String(input.name || '').trim();
    var email = String(input.email || '').trim().toLowerCase();
    var pwd = String(input.password || '');
    if (name.length < 2) { return { ok: false, error: '请输入至少 2 个字的名字' }; }
    if (!/^[^\s@]+@[^\s@]+\.[^@\s]+$/.test(email)) { return { ok: false, error: '请输入有效的邮箱地址' }; }
    if (pwd.length < 6) { return { ok: false, error: '密码至少 6 位' }; }
    if (findAccount(email)) { return { ok: false, error: '该邮箱已注册，请直接登录' }; }
    if (DB.users.some(function (u) { return String(u.email || '').toLowerCase() === email; })) {
      return { ok: false, error: '该邮箱已被内置账号占用，请更换' };
    }
    var list = accountList();
    var salt = makeSalt();
    var rec = {
      uid: nextUid(list), name: name, email: email, salt: salt, hash: digest(pwd, salt),
      department: String(input.department || '').trim() || '外部协作',
      title: '项目成员', role: 'member', roleLabel: '项目成员',
      color: AVATAR_COLORS[list.length % AVATAR_COLORS.length], createdAt: nowStamp()
    };
    list.push(rec);
    if (!saveAccountList(list)) { return { ok: false, error: '浏览器本地存储不可用，无法保存账号' }; }
    applyAccount(rec);
    Auth.login(rec.uid);
    return { ok: true, user: DB.user(rec.uid) };
  };

  Auth.loginWithPassword = function (email, pwd) {
    var rec = findAccount(email);
    if (!rec) { return { ok: false, error: '该邮箱尚未注册，请先注册' }; }
    if (digest(String(pwd || ''), rec.salt) !== rec.hash) { return { ok: false, error: '密码不正确' }; }
    applyAccount(rec);
    Auth.login(rec.uid);
    return { ok: true, user: DB.user(rec.uid) };
  };

  Auth.logoutSession = function () {
    try { global.localStorage.removeItem(KEY_SESSION); } catch (e) {}
    global.location.reload();
  };

  /* ============================================================
   * 二、成员角色与权限判定（覆盖 api.js 的默认实现）
   * ============================================================ */
  Auth.memberRoleOf = function (projectId, uid) {
    uid = uid || this.uid();
    var p = DB.project(projectId);
    if (!p) { return null; }
    if ((p.pmId || p.ownerId) === uid) { return 'pm'; }
    return (p.memberRoles || {})[uid] || null;
  };

  Auth.projectRole = function (projectId) {
    var p = DB.project(projectId);
    if (!p) { return null; }
    if (this.isPMO()) { return 'pmo'; }
    var uid = this.uid();
    if ((p.pmId || p.ownerId) === uid) { return 'pm'; }
    var explicit = (p.memberRoles || {})[uid];
    if (explicit === 'none') { return null; }
    if (explicit === 'viewer') { return 'viewer'; }
    if (explicit === 'pm') { return 'pm'; }
    return baseMemberIds(projectId).indexOf(uid) >= 0 ? 'member' : null;
  };

  /* 成员维护权：PMO / 项目负责人 / 被指派为项目经理的成员 */
  Auth.canManageMembers = function (projectId) {
    if (this.isPMO()) { return true; }
    var p = DB.project(projectId);
    if (!p) { return false; }
    if ((p.pmId || p.ownerId) === this.uid()) { return true; }
    return (p.memberRoles || {})[this.uid()] === 'pm';
  };

  var baseCanEditTask = Auth.canEditTask;
  Auth.canEditTask = function (taskOrId) {
    var t = typeof taskOrId === 'string' ? DB.task(taskOrId) : taskOrId;
    if (!t) { return false; }
    if (this.projectRole(t.projectId) === 'viewer') { return false; }
    return baseCanEditTask.call(this, t);
  };

  /* 注册用户可自建项目（创建后自动成为项目经理），不再限定 PMO */
  Auth.canCreateProject = function () { return this.isLoggedIn(); };

  /* ============================================================
   * 三、API 增强：成员保存 + 自建项目落盘
   * ============================================================ */
  var API = global.PM_API;

  /* 供 api.js 内部调用的持久化桥 */
  global.PM_STORE = {
    persistMembership: persistMembership,
    persistProject: persistProject,
    applyMembership: applyMembership
  };

  if (API) {
    var baseCreateProject = API.createProject;
    API.createProject = async function (data) {
      var p = await baseCreateProject.call(this, data);
      persistProject(p);
      persistMembership(p.id, { pmId: p.pmId, memberIds: p.memberIds || [], memberRoles: p.memberRoles || {} });
      return p;
    };

    var baseUpdateProject = API.updateProject;
    API.updateProject = async function (projectId, patch) {
      var p = await baseUpdateProject.call(this, projectId, patch);
      persistProject(p);
      return p;
    };

    /* 成员自助维护：仅 PMO / 项目负责人 / 项目经理可调用，落盘后刷新不丢失 */
    API.saveProjectMembers = async function (projectId, payload) {
      await new Promise(function (resolve) { setTimeout(resolve, 320); });
      var p = DB.project(projectId);
      if (!p) { throw new Error('项目不存在：' + projectId); }
      if (!Auth.canManageMembers(projectId)) { throw new Error('仅项目经理 / 项目负责人 / PMO 可维护项目成员'); }
      payload = payload || {};
      var before = { memberIds: (p.memberIds || []).slice(), roles: JSON.parse(JSON.stringify(p.memberRoles || {})) };

      if (payload.memberIds) { p.memberIds = payload.memberIds.slice(); }
      if (payload.pmId) { p.pmId = payload.pmId; }
      if (payload.memberRoles) { p.memberRoles = payload.memberRoles; }
      if (!p.memberRoles) { p.memberRoles = {}; }

      persistMembership(p.id, { pmId: p.pmId || p.ownerId, memberIds: p.memberIds || [], memberRoles: p.memberRoles });
      DB.auditLogs.unshift({
        id: 'au' + (DB.auditLogs.length + 1), time: nowStamp(), userId: Auth.uid(),
        module: '项目管理', action: '维护项目成员「' + p.name + '」：' + (p.memberIds || []).length + ' 人',
        target: p.id, ip: '10.12.8.2', before: JSON.stringify(before.memberIds)
      });
      return p;
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
