/* =====================================================================
 * api-client.js — round30：真实后端接入层（服务端模式）
 * 目标：在后端可用时，把「账号 / 项目 / 成员 / 任务 / 审批」的写操作与
 *       启动数据全部切到服务端 SQLite；后端不可用（静态部署 / file:// 双击
 *       打开）时，自动降级回 auth.js 的 localStorage 本地模式，功能不减。
 * 依赖：window.PM_DB / PM_API / PM_AUTH（mock.js → api.js → auth.js 之后加载）
 * 约定：所有服务端地址使用相对路径 api/xxx，因此「服务端根路径部署」与
 *       「静态托管」可以共用同一份前端代码。
 * ===================================================================== */
(function (global) {
  'use strict';

  var DB = global.PM_DB;
  var API = global.PM_API;
  var Auth = global.PM_AUTH;
  if (!DB || !API || !Auth) { return; }

  var TOKEN_KEY = 'pm.token.v1';
  var DEMO_PASSWORD = 'demo1234';
  var PROBE_TIMEOUT = 1800;

  var state = { mode: 'local', token: '', user: null, lastError: '' };

  /* 本地模式的原始实现（降级时原样回退） */
  var baseLogin = Auth.login;
  var baseLogout = Auth.logout;
  var baseIsLoggedIn = Auth.isLoggedIn;
  var baseRegister = Auth.register;
  var baseLoginWithPassword = Auth.loginWithPassword;

  function lsGet(k) { try { return global.localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { global.localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { global.localStorage.removeItem(k); } catch (e) {} }

  function isServer() { return state.mode === 'server'; }

  /* ---------------- 头像底色：服务端注册账号同样有独立配色 ---------------- */
  var avatarStyleEl = null;
  function ensureAvatarRule(uid, color) {
    if (!global.document || !document.head || !uid) { return; }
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

  /* ---------------- HTTP ---------------- */
  function request(method, path, body, opts) {
    opts = opts || {};
    var headers = {};
    if (body !== undefined) { headers['Content-Type'] = 'application/json'; }
    var token = opts.token !== undefined ? opts.token : state.token;
    if (token && !opts.anonymous) { headers.Authorization = 'Bearer ' + token; }
    return fetch('api/' + path, {
      method: method,
      headers: headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      credentials: 'same-origin'
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = {};
        try { data = text ? JSON.parse(text) : {}; } catch (e) { data = {}; }
        if (res.status === 401 && !opts.anonymous) {
          clearSession();
          var e401 = new Error(data.error || '登录状态已过期，请重新登录');
          e401.status = 401;
          throw e401;
        }
        if (!res.ok) {
          var err = new Error(data.error || ('请求失败（HTTP ' + res.status + '）'));
          err.status = res.status;
          throw err;
        }
        return data;
      });
    });
  }

  function probe() {
    if (!global.fetch) { return Promise.resolve(false); }
    if (global.location && global.location.protocol === 'file:') { return Promise.resolve(false); }
    var ctrl = typeof global.AbortController !== 'undefined' ? new global.AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) { try { ctrl.abort(); } catch (e) {} } }, PROBE_TIMEOUT);
    return fetch('api/health', { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function (res) {
        clearTimeout(timer);
        if (!res.ok) { return false; }
        return res.json().then(function (d) { return !!(d && d.mode === 'server'); }).catch(function () { return false; });
      })
      .catch(function () { clearTimeout(timer); return false; });
  }

  /* ---------------- 会话 ---------------- */
  function saveSession(token, user) {
    state.token = token || '';
    state.user = user || null;
    lsSet(TOKEN_KEY, state.token);
    /* 复用原有会话键，使 Auth.uid() / 视图层的身份判断无需改动 */
    if (user && user.id) { baseLogin.call(Auth, user.id); }
  }
  function clearSession() {
    state.token = '';
    state.user = null;
    lsDel(TOKEN_KEY);
    lsDel(Auth.KEY || 'pm.session.v1');
  }

  /* ---------------- 启动数据覆盖（原地 splice 保引用） ---------------- */
  function replaceArray(target, src) {
    if (!target || !src) { return; }
    target.length = 0;
    src.forEach(function (item) { target.push(item); });
  }
  function applyBootstrap(data) {
    if (!data) { return; }
    if (data.meta) { Object.keys(data.meta).forEach(function (k) { DB.meta[k] = data.meta[k]; }); }
    replaceArray(DB.users, data.users);
    replaceArray(DB.programs, data.programs);
    replaceArray(DB.projects, data.projects);
    replaceArray(DB.tasks, data.tasks);
    replaceArray(DB.approvals, data.approvals);
    replaceArray(DB.delegations, data.delegations);
    replaceArray(DB.auditLogs, data.auditLogs);
    /* comments 是 taskId → 数组 的映射，必须原地清空以保住 DB.taskComments 闭包引用 */
    if (DB.comments && data.comments) {
      Object.keys(DB.comments).forEach(function (k) { delete DB.comments[k]; });
      Object.keys(data.comments).forEach(function (k) { DB.comments[k] = data.comments[k]; });
    }
    DB.users.forEach(function (u) { ensureAvatarRule(u.id, u.color); });
    state.user = data.me || null;
    if (state.user) { baseLogin.call(Auth, state.user.id); }
  }

  function fetchBootstrap() {
    return request('GET', 'bootstrap').then(function (data) {
      applyBootstrap(data);
      return data;
    });
  }

  /* ---------------- 启动：探测 → 拉取共享数据 ---------------- */
  function init() {
    return probe().then(function (online) {
      if (!online) {
        state.mode = 'local';
        return { mode: 'local', authed: !!baseIsLoggedIn.call(Auth) };
      }
      state.mode = 'server';
      state.token = lsGet(TOKEN_KEY);
      if (!state.token) { return { mode: 'server', authed: false }; }
      return fetchBootstrap().then(function () {
        return { mode: 'server', authed: true };
      }).catch(function (err) {
        state.lastError = err.message;
        clearSession();
        return { mode: 'server', authed: false, error: err.message };
      });
    }).catch(function () {
      state.mode = 'local';
      return { mode: 'local', authed: !!baseIsLoggedIn.call(Auth) };
    });
  }

  function refresh() {
    if (!isServer() || !state.token) { return Promise.resolve(false); }
    return fetchBootstrap().then(function () {
      if (global.PM_APP && global.PM_APP.route) { global.PM_APP.route(); }
      return true;
    }).catch(function () { return false; });
  }

  /* ---------------- 实体合并（写操作返回后同步本地视图） ---------------- */
  function mergeEntity(list, entity) {
    if (!entity || !entity.id) { return entity; }
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === entity.id) {
        Object.keys(list[i]).forEach(function (k) { if (!(k in entity)) { delete list[i][k]; } });
        Object.assign(list[i], entity);
        return list[i];
      }
    }
    list.push(entity);
    return entity;
  }
  function mergeProject(project) { return mergeEntity(DB.projects, project); }
  function mergeTask(task) { return mergeEntity(DB.tasks, task); }
  function mergeApproval(approval) { return mergeEntity(DB.approvals, approval); }

  /* ---------------- Auth：服务端账号 ---------------- */
  Auth.isServerMode = function () { return isServer(); };
  Auth.demoPassword = DEMO_PASSWORD;

  Auth.register = function (input) {
    if (!isServer()) { return baseRegister.call(Auth, input); }
    input = input || {};
    var name = String(input.name || '').trim();
    var email = String(input.email || '').trim().toLowerCase();
    var pwd = String(input.password || '');
    if (name.length < 2) { return Promise.resolve({ ok: false, error: '请输入至少 2 个字的名字' }); }
    if (!/^[^\s@]+@[^\s@]+\.[^@\s]+$/.test(email)) { return Promise.resolve({ ok: false, error: '请输入有效的邮箱地址' }); }
    if (pwd.length < 6) { return Promise.resolve({ ok: false, error: '密码至少 6 位' }); }
    return request('POST', 'auth/register', {
      name: name, email: email, password: pwd, department: input.department || ''
    }, { anonymous: true }).then(function (res) {
      if (!res || !res.ok) { return res || { ok: false, error: '注册失败，请重试' }; }
      saveSession(res.token, res.user);
      return { ok: true, user: res.user };
    }).catch(function (err) {
      return { ok: false, error: err.message || '注册失败，请检查网络' };
    });
  };

  Auth.loginWithPassword = function (email, pwd) {
    if (!isServer()) { return baseLoginWithPassword.call(Auth, email, pwd); }
    return request('POST', 'auth/login', { email: email, password: pwd }, { anonymous: true })
      .then(function (res) {
        if (!res || !res.ok) { return res || { ok: false, error: '登录失败，请重试' }; }
        saveSession(res.token, res.user);
        return { ok: true, user: res.user };
      })
      .catch(function (err) {
        return { ok: false, error: err.message || '登录失败，请检查服务端是否已启动' };
      });
  };

  /* 内置演示账号一键登录：服务端模式下等同用默认口令走一次真实登录 */
  Auth.login = function (uid) {
    if (!isServer()) { baseLogin.call(Auth, uid); return Promise.resolve({ ok: true, user: Auth.user() }); }
    var user = null;
    for (var i = 0; i < DB.users.length; i++) { if (DB.users[i].id === uid) { user = DB.users[i]; break; } }
    if (!user) { return Promise.resolve({ ok: false, error: '演示账号不存在' }); }
    return request('POST', 'auth/login', { email: user.email, password: DEMO_PASSWORD }, { anonymous: true })
      .then(function (res) {
        if (!res || !res.ok) { return res || { ok: false, error: '登录失败' }; }
        saveSession(res.token, res.user);
        return { ok: true, user: res.user };
      })
      .catch(function (err) { return { ok: false, error: err.message || '登录失败' }; });
  };

  Auth.logout = function () {
    baseLogout.call(Auth);
    if (isServer()) {
      request('POST', 'auth/logout', {}).catch(function () {});
      clearSession();
    }
  };

  Auth.logoutSession = function () {
    var done = function () { global.location.reload(); };
    if (!isServer()) {
      try { global.localStorage.removeItem(Auth.KEY || 'pm.session.v1'); } catch (e) {}
      done();
      return;
    }
    request('POST', 'auth/logout', {}).catch(function () {}).then(function () {
      clearSession();
      done();
    });
  };

  Auth.isLoggedIn = function () {
    if (isServer()) { return !!state.token; }
    return baseIsLoggedIn.call(Auth);
  };

  /* ---------------- API：写操作切到服务端 ---------------- */
  function serverize(name, fn) {
    var base = API[name];
    API[name] = function (a, b, c) {
      if (!isServer()) { return base.apply(API, arguments); }
      return fn.call(API, a, b, c);
    };
  }

  serverize('createProject', function (data) {
    return request('POST', 'projects', data).then(function (res) { return mergeProject(res.project); });
  });

  serverize('updateProject', function (projectId, patch) {
    return request('PATCH', 'projects/' + encodeURIComponent(projectId), patch)
      .then(function (res) { return mergeProject(res.project); });
  });

  serverize('saveProjectMembers', function (projectId, payload) {
    return request('PUT', 'projects/' + encodeURIComponent(projectId) + '/members', payload || {})
      .then(function (res) { return mergeProject(res.project); });
  });

  serverize('submitProjectChange', function (projectId, payload) {
    return request('POST', 'projects/' + encodeURIComponent(projectId) + '/changes', payload || {})
      .then(function (res) { return mergeApproval(res.approval); });
  });

  serverize('createTask', function (data) {
    return request('POST', 'tasks', data).then(function (res) { return mergeTask(res.task); });
  });

  serverize('updateTask', function (id, patch) {
    return request('PATCH', 'tasks/' + encodeURIComponent(id), patch)
      .then(function (res) { return mergeTask(res.task); });
  });

  serverize('setTaskStatus', function (id, status) {
    return request('POST', 'tasks/' + encodeURIComponent(id) + '/status', { status: status })
      .then(function (res) { return mergeTask(res.task); });
  });

  serverize('moveTaskDate', function (id, start, due) {
    return request('POST', 'tasks/' + encodeURIComponent(id) + '/schedule', { start: start, due: due })
      .then(function (res) { return mergeTask(res.task); });
  });

  serverize('addComment', function (taskId, text) {
    return request('POST', 'tasks/' + encodeURIComponent(taskId) + '/comments', { text: text })
      .then(function (res) {
        var list = DB.taskComments(taskId);
        var exists = list.some(function (c) { return c.id === res.comment.id; });
        if (!exists) { list.push(res.comment); }
        return res.comment;
      });
  });

  serverize('toggleChecklist', function (taskId, itemId) {
    return request('POST', 'tasks/' + encodeURIComponent(taskId) + '/checklist/' + encodeURIComponent(itemId) + '/toggle', {})
      .then(function (res) {
        var t = DB.task(taskId);
        if (t) {
          (t.checklist || []).forEach(function (c) {
            if (c.id === res.item.id) { c.done = res.item.done; }
          });
        }
        return res.item;
      });
  });

  serverize('actApproval', function (id, action, comment) {
    return request('POST', 'approvals/' + encodeURIComponent(id) + '/actions', { action: action, comment: comment })
      .then(function (res) {
        if (res.project) { mergeProject(res.project); }
        return mergeApproval(res.approval);
      });
  });

  /* ---------------- 对外接口 ---------------- */
  global.PM_SERVER = {
    isServer: isServer,
    mode: function () { return state.mode; },
    user: function () { return state.user; },
    token: function () { return state.token; },
    init: init,
    refresh: refresh,
    request: request
  };
  global.PM_BOOT = { init: init };

  /* 切回浏览器标签页时，静默拉取一次共享数据（打开弹窗/抽屉时跳过，避免打断编辑） */
  if (global.document && global.document.addEventListener) {
    global.document.addEventListener('visibilitychange', function () {
      if (global.document.visibilityState !== 'visible') { return; }
      if (!isServer() || !state.token) { return; }
      if (document.querySelector('#modal-root .modal, #drawer-root .overlay, .drawer')) { return; }
      refresh();
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
