/* ============================================================
 * app.js — 蓝图项目作战室 · 应用入口（最后加载的普通脚本）
 * 职责：Hash 路由（11 个视图）、外壳交互、全局事件委托、
 *       快捷键、审批/通知徽章、跨视图数据变更广播。
 * 依赖（全局命名空间，非 ES Module）：
 *   window.PM_DB / PM_API / PM_UI / PM_VIEWS
 * ============================================================ */
(function (global) {
  'use strict';

  var UI = global.PM_UI;
  var DB = global.PM_DB;
  var Auth = global.PM_AUTH;

  /* 白名单路由，顺序与 index.html 侧边栏一致 */
  var ROUTES = [
    'dashboard', 'programs', 'projects', 'project', 'wbs', 'calendar', 'gantt',
    'timesheet', 'approvals', 'cost', 'reports', 'feishu', 'settings'
  ];
  var DEFAULT_ROUTE = 'dashboard';
  var BASE_TITLE = global.document ? document.title : '蓝图项目作战室';

  /* 当前路由状态（对外暴露为 PM_APP.current，原地更新字段） */
  var current = { name: DEFAULT_ROUTE, params: {} };
  var renderToken = 0;
  var booted = false;

  /* ============================================================
   * 一、Hash 解析与编程式导航
   * ============================================================ */
  function parseHash() {
    var raw = String(global.location.hash || '').replace(/^#\/?/, '');
    var path = raw;
    var query = '';
    var qi = raw.indexOf('?');
    if (qi >= 0) {
      path = raw.slice(0, qi);
      query = raw.slice(qi + 1);
    }
    var params = {};
    if (query) {
      try {
        new global.URLSearchParams(query).forEach(function (v, k) { params[k] = v; });
      } catch (e) {
        query.split('&').forEach(function (pair) {
          if (!pair) { return; }
          var kv = pair.split('=');
          params[decodeURIComponent(kv[0] || '')] = decodeURIComponent(kv[1] || '');
        });
      }
    }
    return {
      path: path,
      name: ROUTES.indexOf(path) >= 0 ? path : DEFAULT_ROUTE,
      params: params
    };
  }

  /* 视图与组件统一通过 PM_APP.navigate 或 location.hash 跳转 */
  function navigate(hash) {
    if (!hash) { return; }
    if (hash.charAt(0) !== '#') { hash = '#/' + String(hash).replace(/^\/+/, ''); }
    if (global.location.hash === hash) {
      route(); /* 同 hash 点击不会触发 hashchange，手动重跑路由 */
    } else {
      global.location.hash = hash;
    }
  }

  /* ============================================================
   * 二、路由渲染（外壳只渲染一次，仅替换 #view-root）
   * ============================================================ */
  function setActiveNav(name) {
    /* Round24：#/project 项目聚合壳在侧栏归属「项目」高亮 */
    var navName = name === 'project' ? 'projects' : name;
    var nodes = document.querySelectorAll('[data-nav]');
    Array.prototype.forEach.call(nodes, function (a) {
      a.classList.toggle('active', a.getAttribute('data-nav') === navName);
    });
    document.body.dataset.route = name;
    syncSidebarChrome(navName);
  }

  function route() {
    var parsed = parseHash();
    /* 空 hash 或未知路由：规范化地址栏（replaceState 不触发 hashchange） */
    if (parsed.path !== parsed.name) {
      var canonical = '#/' + parsed.name;
      try {
        global.history.replaceState(null, '', canonical);
      } catch (e) {
        global.location.replace(canonical);
      }
      parsed = { path: parsed.name, name: parsed.name, params: {} };
    }
    renderRoute(parsed);
  }

  async function renderRoute(parsed) {
    var token = ++renderToken;
    current.name = parsed.name;
    current.params = parsed.params || {};

    setActiveNav(current.name);
    document.body.classList.remove('sidebar-open');
    var notifPanel = document.getElementById('notif-panel');
    if (notifPanel) { notifPanel.hidden = true; }
    global.scrollTo(0, 0);

    var root = document.getElementById('view-root');
    var view = global.PM_VIEWS && global.PM_VIEWS[current.name];

    if (!root) { return; }
    if (!view || typeof view.render !== 'function') {
      root.innerHTML = UI.empty('alertCircle', '页面未注册', '视图 ' + current.name + ' 尚未加载。');
      UI.fillIcons(root);
      return;
    }

    document.title = view.title ? (view.title + ' · 蓝图项目作战室') : BASE_TITLE;

    try {
      await view.render(root, current.params);
    } catch (err) {
      /* 过期路由的失败不覆盖新路由画面 */
      if (token !== renderToken) { return; }
      try { console.error('[router] 视图渲染失败:', current.name, err); } catch (e) {}
      root.innerHTML = UI.empty(
        'alertCircle',
        '页面加载失败',
        (err && err.message) ? String(err.message) : '请稍后重试，或确认本地脚本完整。',
        '<button class="btn btn-primary" id="route-retry">' + UI.icon('refresh') + '重新加载</button>'
      );
      UI.fillIcons(root);
      var retry = root.querySelector('#route-retry');
      if (retry) { retry.addEventListener('click', function () { route(); }); }
    }
  }

  /* ============================================================
   * 三、徽章与跨视图数据变更广播
   * ============================================================ */
  function refreshBadges() {
    var pending = 0;
    try { pending = DB.pendingApprovals().length; } catch (e) { pending = 0; }

    var badge = document.getElementById('nav-approval-badge');
    if (badge) {
      badge.textContent = String(pending);
      badge.style.display = pending ? '' : 'none';
    }

    /* 通知红点与 PM_UI.renderNotifications 内部逻辑保持一致 */
    var dot = document.getElementById('notif-red-dot');
    if (dot) {
      var unread = DB.notifications.filter(function (n) { return !n.read; }).length;
      dot.style.display = unread ? 'block' : 'none';
    }
  }

  /* components.js 的任务抽屉 / 快捷新建在数据变更后调用此方法 */
  function onDataChanged(type, payload) {
    refreshBadges();
    var view = global.PM_VIEWS && global.PM_VIEWS[current.name];
    if (view && typeof view.onDataChanged === 'function') {
      try {
        view.onDataChanged(type, payload);
      } catch (err) {
        try { console.error('[app] 视图 onDataChanged 异常:', err); } catch (e) {}
      }
    }
  }

  /* ============================================================
   * 四、当前身份渲染 / 登录入口 / 个人中心（round15）
   * ============================================================ */
  function roleBadgeText(u) {
    if (!u) { return '成员'; }
    if (Auth.isPMO(u)) { return 'PMO'; }
    if (u.role === 'pm') { return 'PM'; }
    var map = { dev: '研发', qa: '测试', design: '设计', admin: '管理员', ops: '运维', analyst: '分析' };
    return map[u.role] || (u.roleLabel || '成员').replace(/（.*?）/g, '').slice(0, 4);
  }

  /* 把侧边栏底部用户卡 + 顶栏用户按钮同步为当前登录身份 */
  function renderSessionChrome() {
    var u = Auth.user() || DB.user('u01');
    var initial = (u.name || '?').slice(0, 1);
    var roleTxt = roleBadgeText(u);
    var title = (u.title || '') + (u.department ? ' · ' + u.department : '');

    var su = document.querySelector('.sidebar-user');
    if (su) {
      su.innerHTML =
        '<span class="avatar avatar-36 av-' + u.id + '" data-av="' + u.id + '">' + UI.esc(initial) + '</span>' +
        '<div class="su-text"><strong>' + UI.esc(u.name) + '</strong><small>' + UI.esc(title) + '</small></div>' +
        '<span class="su-role">' + UI.esc(roleTxt) + '</span>';
      su.title = '当前登录：' + u.name + '（' + (u.roleLabel || roleTxt) + '）· 点击查看账号与切换身份';
      su.style.cursor = 'pointer';
      su.onclick = openProfile;
    }
    var tb = document.getElementById('topbar-user');
    if (tb) {
      tb.title = u.name + ' · 当前登录用户（点击切换/退出）';
      tb.innerHTML =
        '<span class="avatar avatar-34 av-' + u.id + '" data-av="' + u.id + '">' + UI.esc(initial) + '</span>' +
        '<span class="tu-name">' + UI.esc(u.name) + '</span>' +
        '<span class="tu-role-chip">' + UI.esc(roleTxt) + '</span>' +
        '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
    }
  }

  /* round19（COST-007）：成本模块仅对 PMO / 财务 / 项目负责人开放，
     无任何成本可见项目的账号（如纯项目成员 u12）隐藏侧边栏入口；
     直接访问 #/cost 时由视图渲染锁形无权限态。切换身份会整页刷新，启动时执行一次即可。 */
  function applyRoleNavVisibility() {
    var costLink = document.querySelector('[data-nav="cost"]');
    if (costLink) {
      var allow = !!(Auth.canViewCostModule && Auth.canViewCostModule());
      costLink.style.display = allow ? '' : 'none';
    }
  }

  /* 登录 / 注册屏（round28：本地账号注册登录 + 内置演示账号一键体验） */
  function showLogin(mode) {
    var existed = document.getElementById('login-screen');
    if (existed) { existed.remove(); }
    var featured = ['u09', 'u01', 'u02'];
    var featureDesc = {
      u09: '项目集项目经理（PMO）· 对项目集及全部子项目拥有查看 / 编辑 / 修改 / 审批全权',
      u01: '子项目经理（PM）· 负责 HR 自助门户、智能客服等子项目；项目集仅查看；关键修改走变更审批',
      u02: '项目组成员（前端工程师）· 仅可见自己参与的项目/项目集与本人工作日历'
    };
    function card(uid) {
      var u = DB.user(uid);
      return '<button type="button" class="login-card" data-login-as="' + uid + '">' +
        '<span class="avatar avatar-44 av-' + u.id + '">' + UI.esc(u.name.slice(0, 1)) + '</span>' +
        '<span class="login-card-body"><strong>' + UI.esc(u.name) + '<em>' + UI.esc(roleBadgeText(u)) + '</em></strong>' +
        '<small>' + UI.esc(featureDesc[uid] || u.roleLabel || '') + '</small></span>' +
        '<span class="login-card-go">' + UI.icon('arrowRight') + '</span>' +
      '</button>';
    }
    /* 一键体验仅限内置演示账号；注册账号必须邮箱 + 密码登录 */
    var others = DB.users.filter(function (u) { return Auth.isSeedUser(u.id) && featured.indexOf(u.id) < 0; }).map(function (u) {
      return '<button type="button" class="login-user-chip" data-login-as="' + u.id + '" title="' + UI.esc(u.roleLabel || '') + '">' +
        '<span class="avatar avatar-28 av-' + u.id + '">' + UI.esc(u.name.slice(0, 1)) + '</span>' +
        '<span>' + UI.esc(u.name) + '</span><em>' + UI.esc(roleBadgeText(u)) + '</em></button>';
    }).join('');

    var wrap = document.createElement('div');
    wrap.id = 'login-screen';
    wrap.className = 'login-screen' + (mode === 'switch' ? ' is-switch' : '');
    wrap.innerHTML =
      '<div class="login-panel">' +
        '<div class="login-brand"><span class="logo-mark">' + UI.icon('layers') + '</span>' +
          '<div><strong>蓝图项目作战室</strong><small>BLUEPRINT PM SUITE · WEB</small></div></div>' +
        '<h1>' + (mode === 'switch' ? '切换登录身份' : '登录项目作战室') + '</h1>' +
        '<p class="login-sub">使用邮箱注册或登录，登录后即可自建项目并邀请项目组成员；也可以直接用内置演示账号一键体验。</p>' +
        '<div class="auth-tabs" role="tablist">' +
          '<button type="button" class="auth-tab active" data-auth-tab="login" role="tab">账号登录</button>' +
          '<button type="button" class="auth-tab" data-auth-tab="register" role="tab">注册新账号</button>' +
        '</div>' +
        '<div class="auth-pane active" data-auth-pane="login">' +
          '<form class="auth-form" id="auth-login-form" novalidate>' +
            '<label class="auth-field"><span>邮箱</span><input class="input" type="email" name="email" placeholder="you@company.com" autocomplete="username" /></label>' +
            '<label class="auth-field"><span>密码</span><input class="input" type="password" name="password" placeholder="注册时设置的密码" autocomplete="current-password" /></label>' +
            '<div class="auth-err" data-auth-err></div>' +
            '<button class="btn btn-primary auth-submit" type="submit">' + UI.icon('login') + '登录</button>' +
          '</form>' +
          '<div class="auth-tip">还没有账号？<button type="button" class="auth-link" data-auth-goto="register">立即注册</button></div>' +
        '</div>' +
        '<div class="auth-pane" data-auth-pane="register">' +
          '<form class="auth-form" id="auth-register-form" novalidate>' +
            '<label class="auth-field"><span>姓名</span><input class="input" name="name" maxlength="12" placeholder="用于任务负责人、评论署名" autocomplete="name" /></label>' +
            '<label class="auth-field"><span>邮箱</span><input class="input" type="email" name="email" placeholder="登录账号" autocomplete="username" /></label>' +
            '<label class="auth-field"><span>部门 / 团队（选填）</span><input class="input" name="department" maxlength="16" placeholder="例如：交付二部" /></label>' +
            '<label class="auth-field"><span>密码</span><input class="input" type="password" name="password" placeholder="至少 6 位" autocomplete="new-password" /></label>' +
            '<label class="auth-field"><span>确认密码</span><input class="input" type="password" name="password2" placeholder="再次输入密码" autocomplete="new-password" /></label>' +
            '<div class="auth-err" data-auth-err></div>' +
            '<button class="btn btn-primary auth-submit" type="submit">' + UI.icon('userPlus') + '注册并登录</button>' +
          '</form>' +
          '<div class="auth-tip">已有账号？<button type="button" class="auth-link" data-auth-goto="login">返回登录</button></div>' +
        '</div>' +
        '<div class="auth-divider"><span>或使用内置演示账号一键体验</span></div>' +
        '<div class="login-cards">' + featured.map(card).join('') + '</div>' +
        '<div class="login-more"><span>其他项目组成员（只读/协作视角）</span><div class="login-user-grid">' + others + '</div></div>' +
        (mode === 'switch' ? '<button type="button" class="login-back" id="login-back">' + UI.icon('arrowLeft') + '返回当前账号</button>' : '') +
        '<div class="login-foot">' + (function () {
          if (global.PM_SERVER && global.PM_SERVER.isServer()) {
            return '当前为<b>服务端模式</b>：账号口令由服务端 SQLite 校验（scrypt 加盐摘要），项目 / 成员 / 任务 / 审批数据在服务端共享，换设备登录可见同一份数据。内置演示账号默认密码 <b>' + (Auth.demoPassword || 'demo1234') + '</b>。';
          }
          return '当前为<b>本地模式</b>（未连接服务端）：账号、成员关系与自建项目保存在本机浏览器 localStorage（' + Auth.ACCOUNTS_KEY + '），不跨设备同步；启动 server/server.js 后可自动切换为服务端模式。';
        })() + '</div>' +
      '</div>';
    document.body.appendChild(wrap);
    document.body.classList.add('login-open');

    function setTab(tab) {
      wrap.querySelectorAll('[data-auth-tab]').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-auth-tab') === tab);
      });
      wrap.querySelectorAll('[data-auth-pane]').forEach(function (p) {
        p.classList.toggle('active', p.getAttribute('data-auth-pane') === tab);
      });
      var first = wrap.querySelector('[data-auth-pane="' + tab + '"] input');
      if (first) { setTimeout(function () { first.focus(); }, 40); }
    }
    function showErr(pane, msg) {
      var box = pane.querySelector('[data-auth-err]');
      if (!box) { return; }
      box.textContent = msg || '';
      box.style.display = msg ? 'block' : 'none';
    }
    function submitAsync(form, pane, btn, fn) {
      UI.withLoading(btn, async function () {
        var res = await fn();
        if (!res || !res.ok) {
          showErr(pane, (res && res.error) || '操作失败，请重试');
          return;
        }
        UI.toast('登录成功，正在进入工作台…', 'success', '欢迎 ' + res.user.name);
        setTimeout(function () { global.location.reload(); }, 260);
      });
    }

    wrap.addEventListener('click', function (e) {
      var tabBtn = e.target.closest('[data-auth-tab]');
      if (tabBtn) { setTab(tabBtn.getAttribute('data-auth-tab')); return; }
      var goto = e.target.closest('[data-auth-goto]');
      if (goto) { setTab(goto.getAttribute('data-auth-goto')); return; }
      var btn = e.target.closest('[data-login-as]');
      if (btn) {
        var uid = btn.getAttribute('data-login-as');
        var pane = wrap.querySelector('[data-auth-pane="login"]');
        showErr(pane, '');
        UI.withLoading(btn, function () {
          return Promise.resolve(Auth.login(uid)).then(function (res) {
            if (res && res.ok === false) {
              showErr(pane, res.error || '登录失败，请重试');
              return;
            }
            global.location.reload();
          });
        });
        return;
      }
      if (e.target.closest('#login-back')) {
        wrap.remove();
        document.body.classList.remove('login-open');
      }
    });

    var loginForm = wrap.querySelector('#auth-login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var pane = wrap.querySelector('[data-auth-pane="login"]');
        var email = loginForm.elements.email.value.trim();
        var pwd = loginForm.elements.password.value;
        if (!email || !pwd) { showErr(pane, '请输入邮箱与密码'); return; }
        showErr(pane, '');
        submitAsync(loginForm, pane, loginForm.querySelector('.auth-submit'), function () {
          return Promise.resolve(Auth.loginWithPassword(email, pwd));
        });
      });
    }

    var regForm = wrap.querySelector('#auth-register-form');
    if (regForm) {
      regForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var pane = wrap.querySelector('[data-auth-pane="register"]');
        var pwd = regForm.elements.password.value;
        if (pwd !== regForm.elements.password2.value) { showErr(pane, '两次输入的密码不一致'); return; }
        showErr(pane, '');
        submitAsync(regForm, pane, regForm.querySelector('.auth-submit'), function () {
          return Promise.resolve(Auth.register({
            name: regForm.elements.name.value,
            email: regForm.elements.email.value,
            department: regForm.elements.department.value,
            password: pwd
          }));
        });
      });
    }
  }

  function openProfile() {
    var u = Auth.user() || DB.user('u01');
    var uid = u.id;

    var myActiveTasks = DB.tasks.filter(function (t) {
      return t.ownerId === uid && t.status !== 'done' && t.status !== 'cancelled';
    }).length;
    var myPending = DB.approvals.filter(function (a) {
      return a.approverId === uid && a.status === 'pending';
    }).length;
    var myProjectCount = Auth.visibleProjectIds().length;
    var memberCount = DB.users.length;

    function infoRow(ico, label, valueHtml) {
      return '<div style="display:flex;gap:10px;align-items:flex-start;padding:9px 0;border-bottom:1px dashed var(--line)">' +
        '<span style="color:var(--pine-600);display:inline-flex;flex:none;margin-top:1px">' + UI.icon(ico) + '</span>' +
        '<span style="width:76px;flex:none;color:var(--ink-400);font-size:12.5px;padding-top:1px">' + label + '</span>' +
        '<span class="small" style="font-weight:600;min-width:0;word-break:break-all">' + valueHtml + '</span></div>';
    }
    function miniStat(v, label, color) {
      return '<div style="border:1px solid var(--line);border-radius:13px;padding:12px 13px;background:var(--bg)">' +
        '<div style="font-size:22px;font-weight:800;font-family:var(--font-mono);color:' + color + ';line-height:1.2">' + v + '</div>' +
        '<div class="tiny muted" style="margin-top:3px">' + label + '</div></div>';
    }

    var feishuVal = u.feishuBound
      ? '<span class="tag tag-green tag-dot">已绑定</span> <span class="mono muted" style="font-size:11.5px">' + UI.esc(u.feishuOpenId || '') + '</span>'
      : '<span class="tag tag-amber">未绑定</span>';

    var scopeTxt = Auth.isPMO(u)
      ? '项目集 PMO：可见全部项目集与子项目，拥有查看 / 编辑 / 修改 / 审批全权'
      : (u.role === 'pm'
          ? '子项目经理：可见并管理所属子项目；对所属项目集仅查看；关键信息修改需提交 PMO 审批'
          : '项目组成员：仅可见自己参与的项目 / 项目集，可查看本人工作日历与工时');

    var body =
      '<div style="display:flex;align-items:center;gap:14px;padding:2px 2px 14px;margin-bottom:6px;border-bottom:1px solid var(--line)">' +
        UI.avatar(uid, 40) +
        '<div class="grow" style="min-width:0">' +
          '<div style="font-size:17px;font-weight:800;display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
            UI.esc(u.name || '') + '<span class="tag tag-blue tag-dot">当前登录 · ' + UI.esc(roleBadgeText(u)) + '</span></div>' +
          '<div class="small muted" style="margin-top:3px">' +
            UI.esc(u.title || '') + ' · ' + UI.esc(u.department || '') + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="profile-scope">' + UI.icon('shield') + '<span>' + UI.esc(scopeTxt) + '</span></div>' +
      infoRow('mail', '邮箱', '<span class="mono">' + UI.esc(u.email || '') + '</span>') +
      infoRow('building', '部门', UI.esc(u.department || '')) +
      infoRow('shield', '角色', UI.esc(u.roleLabel || roleBadgeText(u))) +
      infoRow('feishu', '飞书', feishuVal) +
      '<div class="grid grid-3" style="gap:10px;margin-top:16px">' +
        miniStat(String(myPending), '待我审批', 'var(--red-600)') +
        miniStat(String(myActiveTasks), '我负责的在途任务', 'var(--pine-700)') +
        miniStat(String(myProjectCount) + ' / ' + memberCount, '可见项目 / 成员', 'var(--blue-600)') +
      '</div>';

    UI.openModal({
      title: '个人中心',
      icon: 'user',
      width: 'narrow',
      body: body,
      footer: '<button class="btn" data-close>关闭</button>' +
               '<button class="btn" id="profile-switch">' + UI.icon('users') + '切换账号</button>' +
               '<button class="btn" id="profile-logout">' + UI.icon('logOut') + '退出登录</button>' +
               '<button class="btn btn-primary" id="profile-settings">' + UI.icon('settings') + '账号与系统设置</button>',
      onMount: function (el, api) {
        var btn = el.querySelector('#profile-settings');
        if (btn) {
          btn.addEventListener('click', function () {
            api.close();
            navigate('#/settings');
          });
        }
        var sw = el.querySelector('#profile-switch');
        if (sw) { sw.addEventListener('click', function () { api.close(); showLogin('switch'); }); }
        var lo = el.querySelector('#profile-logout');
        if (lo) {
          lo.addEventListener('click', function () {
            Auth.logout();
            global.location.reload();
          });
        }
      }
    });
  }

  /* ============================================================
   * 五、全局事件委托（data-hash 跳转 / data-task-drawer 抽屉）
   * ============================================================ */
  function bindGlobalDelegation() {
    document.addEventListener('click', function (e) {
      var target = e.target;
      if (!target || !target.closest) { return; }

      /* 1) 任务抽屉：WBS 树行、日历议程、工作台风险/日程/活动流 */
      var taskEl = target.closest('[data-task-drawer]');
      if (taskEl) {
        /* 行内自带点击处理的元素（视图内通常已 stopPropagation，这里双保险） */
        if (target.closest('button,a,input,select,textarea,label,[data-caret],[data-add-sub],[data-kadd],[data-close]')) {
          return;
        }
        var tid = taskEl.getAttribute('data-task-drawer');
        if (tid) {
          e.preventDefault();
          UI.openTask(tid);
          return;
        }
      }

      /* 2) 声明式路由跳转：KPI 卡、表格行、卡片按钮等 */
      var hashEl = target.closest('[data-hash]');
      if (hashEl) {
        var h = hashEl.getAttribute('data-hash');
        if (h && h.indexOf('#/') === 0) {
          e.preventDefault();
          navigate(h);
        }
      }
    });

    /* 3) 键盘可访问性：带 role=button/tabindex 的声明式元素支持 Enter / Space */
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') { return; }
      var target = e.target;
      if (!target || !target.getAttribute || !target.closest) { return; }
      if (target.closest('input,textarea,select,button,a,[contenteditable="true"]')) { return; }

      var h = target.getAttribute('data-hash');
      var tid = target.getAttribute('data-task-drawer');
      if (h && h.indexOf('#/') === 0) {
        e.preventDefault();
        navigate(h);
      } else if (tid) {
        e.preventDefault();
        UI.openTask(tid);
      }
    });
  }

  /* ============================================================
   * 六、全局快捷键：Ctrl/⌘+K、? 帮助、g 序列
   * ============================================================ */
  function bindShortcuts() {
    var G_MAP = {
      d: 'dashboard', p: 'projects', w: 'wbs', c: 'calendar', g: 'gantt',
      t: 'timesheet', a: 'approvals', r: 'reports', f: 'feishu', s: 'settings'
    };
    var gArmed = false;
    var gTimer = null;

    function isTyping(target) {
      return !!(target && target.closest &&
        target.closest('input,textarea,select,[contenteditable="true"]'));
    }
    function layerOpen() {
      return !!document.querySelector('.overlay.modal-overlay,.drawer-overlay');
    }

    document.addEventListener('keydown', function (e) {
      /* Ctrl/⌘ + K 全局搜索：输入框聚焦时也允许 */
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        UI.openPalette();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) { return; }
      if (isTyping(e.target)) { return; }

      /* ? 打开快捷键帮助（Shift + /） */
      if (e.key === '?') {
        e.preventDefault();
        UI.openHelp();
        return;
      }

      /* g 序列：按下 g 后 900ms 内按目标键跳转 */
      if (e.key === 'g' || e.key === 'G') {
        gArmed = true;
        if (gTimer) { clearTimeout(gTimer); }
        gTimer = setTimeout(function () { gArmed = false; }, 900);
        return;
      }
      if (gArmed && G_MAP[e.key]) {
        gArmed = false;
        if (gTimer) { clearTimeout(gTimer); gTimer = null; }
        if (layerOpen()) { return; }
        e.preventDefault();
        navigate('#/' + G_MAP[e.key]);
      }
    });
  }

  /* ============================================================
   * 七、外壳绑定（静态外壳只绑一次）
   * ============================================================ */
  function bindShell() {
    /* 侧边栏静态 [data-icon] 填充 + 通知首屏渲染 + 徽章同步 */
    UI.fillIcons(document);
    renderSessionChrome();
    applyRoleNavVisibility();
    UI.renderNotifications();
    refreshBadges();

    var searchBtn = document.getElementById('global-search');
    if (searchBtn) { searchBtn.addEventListener('click', function () { UI.openPalette(); }); }

    var helpBtn = document.getElementById('btn-help');
    if (helpBtn) { helpBtn.addEventListener('click', function () { UI.openHelp(); }); }

    var newTaskBtn = document.getElementById('btn-new-task');
    if (newTaskBtn) { newTaskBtn.addEventListener('click', function () { UI.quickNewTask(); }); }

    /* 移动端抽屉式侧边栏 */
    var menuBtn = document.getElementById('btn-menu');
    if (menuBtn) {
      menuBtn.addEventListener('click', function () {
        document.body.classList.toggle('sidebar-open');
      });
    }
    var backdrop = document.getElementById('sidebar-backdrop');
    if (backdrop) {
      backdrop.addEventListener('click', function () {
        document.body.classList.remove('sidebar-open');
      });
    }
    /* 点击任一导航项后立即收起移动端侧边栏（同 hash 不触发 hashchange 也生效） */
    Array.prototype.forEach.call(document.querySelectorAll('[data-nav]'), function (a) {
      a.addEventListener('click', function () {
        document.body.classList.remove('sidebar-open');
      });
    });

    initSidebarChrome();

    /* 侧边栏底部飞书适配层状态卡 */
    var fsEntry = document.getElementById('sidebar-feishu');
    if (fsEntry) {
      fsEntry.addEventListener('click', function () { navigate('#/feishu'); });
      fsEntry.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          navigate('#/feishu');
        }
      });
    }

    /* 顶栏当前用户 → 只读个人卡片 */
    var userBtn = document.getElementById('topbar-user');
    if (userBtn) { userBtn.addEventListener('click', openProfile); }

    /* 通知下拉：按钮切换、外部点击/Esc 关闭 */
    var notifBtn = document.getElementById('btn-notifications');
    var notifPanel = document.getElementById('notif-panel');
    if (notifBtn && notifPanel) {
      notifBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (notifPanel.hidden) {
          UI.renderNotifications();
          notifPanel.hidden = false;
        } else {
          notifPanel.hidden = true;
        }
      });
      document.addEventListener('click', function (e) {
        if (notifPanel.hidden) { return; }
        if (notifPanel.contains(e.target) || notifBtn.contains(e.target)) { return; }
        notifPanel.hidden = true;
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !notifPanel.hidden) { notifPanel.hidden = true; }
      });
    }

    bindGlobalDelegation();
    bindShortcuts();

    /* 浏览器前进后退 / 侧边栏锚点变化 */
    global.addEventListener('hashchange', route);
  }

  /* ============================================================
   * 七·补、侧边栏 chrome：二级菜单全显 / 滑动指示器 /
   *        平滑折叠 / 拖拽调宽 / 折叠态悬浮二级导航
   * ============================================================ */
  var SB_PREF_KEY = 'pm.sidebar.v1';
  var sbPrefs = { collapsed: false, width: 264 };
  try {
    var rawSbPrefs = global.localStorage && global.localStorage.getItem(SB_PREF_KEY);
    if (rawSbPrefs) {
      var parsedSb = JSON.parse(rawSbPrefs);
      if (parsedSb && typeof parsedSb === 'object') {
        sbPrefs.collapsed = !!parsedSb.collapsed;
        if (parsedSb.width >= 220 && parsedSb.width <= 340) { sbPrefs.width = parsedSb.width; }
      }
    }
  } catch (eSb) { /* 隐私模式等场景忽略持久化 */ }

  var sbNav = document.getElementById('sidebar-nav');
  var sbInner = document.getElementById('nav-inner');
  var sbIndicator = document.getElementById('nav-indicator');
  var sbResizer = document.getElementById('sidebar-resizer');
  var sbCollapseBtn = document.getElementById('btn-sidebar-collapse');
  var sbFlyout = document.getElementById('nav-flyout');
  var sbFlyoutTimer = 0;

  function saveSbPrefs() {
    try { global.localStorage.setItem(SB_PREF_KEY, JSON.stringify(sbPrefs)); } catch (eSb) {}
  }

  function applySbWidth(w) {
    sbPrefs.width = w;
    document.documentElement.style.setProperty('--sidebar-w', w + 'px');
  }

  /* 滑动指示器：唯一的选中底色，按目标元素实测坐标做 transform 运动 */
  function moveNavIndicator() {
    if (!sbIndicator || !sbInner || !sbNav) { return; }
    var active = sbNav.querySelector('.nav-item.active');
    var target = null;
    if (active && active.offsetParent !== null) {
      target = active; /* 展开态：落在二级子项上 */
    } else if (active) {
      var activeGroup = active.closest('.nav-group'); /* 折叠态/分组收起：落在一级父项上 */
      target = activeGroup ? activeGroup.querySelector('.nav-parent') : null;
    } else {
      target = sbNav.querySelector('.nav-parent');
    }
    if (!target) { return; }
    var innerRect = sbInner.getBoundingClientRect();
    var tr = target.getBoundingClientRect();
    sbIndicator.style.width = tr.width + 'px';
    sbIndicator.style.height = tr.height + 'px';
    sbIndicator.style.transform = 'translate3d(' +
      Math.round(tr.left - innerRect.left) + 'px,' +
      Math.round(tr.top - innerRect.top) + 'px,0)';
    sbIndicator.classList.add('ready');
  }

  function setSidebarCollapsed(collapsed) {
    sbPrefs.collapsed = collapsed;
    document.body.classList.toggle('sidebar-collapsed', collapsed);
    if (sbCollapseBtn) {
      sbCollapseBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      sbCollapseBtn.setAttribute('aria-label', collapsed ? '展开侧边栏' : '收起侧边栏');
      sbCollapseBtn.title = collapsed ? '展开侧边栏' : '收起侧边栏';
    }
    hideNavFlyout();
    saveSbPrefs();
    requestAnimationFrame(moveNavIndicator);
    setTimeout(moveNavIndicator, 320); /* 等宽度过渡结束再校准 */
  }

  /* 菜单全显（round13）：所有分组始终展开，不再做单选手风琴；
     保留函数名以兼容路由同步与图标轨展开入口，仅同步 aria 与指示器位置 */
  function openNavGroup(groupEl) {
    if (!sbNav) { return; }
    Array.prototype.forEach.call(sbNav.querySelectorAll('.nav-group'), function (g) {
      g.classList.add('open');
      var btn = g.querySelector('[data-group-toggle]');
      if (btn) { btn.setAttribute('aria-expanded', 'true'); }
    });
    requestAnimationFrame(moveNavIndicator);
    moveNavIndicator();
  }

  /* 路由变化时：确保全部分组保持展开，并同步父级高亮与指示器位置 */
  function syncSidebarChrome(name) {
    if (!sbNav) { return; }
    var link = sbNav.querySelector('[data-nav="' + name + '"]');
    var group = link ? link.closest('.nav-group') : sbNav.querySelector('.nav-group');
    if (group && !document.body.classList.contains('sidebar-collapsed')) {
      openNavGroup(group);
    } else {
      requestAnimationFrame(moveNavIndicator);
    }
    Array.prototype.forEach.call(sbNav.querySelectorAll('.nav-group'), function (g) {
      g.classList.toggle('has-active', !!g.querySelector('.nav-item.active'));
    });
    setTimeout(moveNavIndicator, 60);
  }

  function escapeSbHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* 折叠态悬浮二级导航：共享单例挂在 body 层，避免被侧栏 overflow 裁剪 */
  function showNavFlyout(group) {
    if (!sbFlyout || !group) { return; }
    var parent = group.querySelector('.nav-parent');
    var titleEl = group.querySelector('.nav-parent .nav-label');
    var title = titleEl ? titleEl.textContent.trim() : '导航';
    var html = '<div class="flyout-title">' + escapeSbHtml(title) + '</div>';
    Array.prototype.forEach.call(group.querySelectorAll('.nav-item'), function (it) {
      var key = it.getAttribute('data-nav');
      var labelEl = it.querySelector('.nav-label');
      var label = labelEl ? labelEl.textContent : it.textContent;
      var badge = it.querySelector('.nav-badge');
      var activeCls = it.classList.contains('active') ? ' active' : '';
      html += '<a href="#/' + key + '" data-nav="' + key + '" class="' + activeCls.trim() + '" role="menuitem">' +
        '<span class="fly-dot"></span><span>' + escapeSbHtml(label.trim()) + '</span>' +
        (badge ? '<span class="nav-badge">' + escapeSbHtml(badge.textContent.trim()) + '</span>' : '') +
        '</a>';
    });
    sbFlyout.innerHTML = html;
    sbFlyout.hidden = false;
    var pr = parent.getBoundingClientRect();
    var fw = sbFlyout.offsetWidth;
    var fh = sbFlyout.offsetHeight;
    var left = Math.round(pr.right + 10);
    var top = Math.round(pr.top - 6);
    if (top + fh > global.innerHeight - 8) { top = Math.max(8, global.innerHeight - fh - 8); }
    if (left + fw > global.innerWidth - 8) { left = Math.max(8, global.innerWidth - fw - 8); }
    sbFlyout.style.left = left + 'px';
    sbFlyout.style.top = top + 'px';
    requestAnimationFrame(function () { sbFlyout.classList.add('show'); });
  }

  function hideNavFlyout() {
    if (!sbFlyout) { return; }
    sbFlyout.classList.remove('show');
    sbFlyout.hidden = true;
  }

  function scheduleHideNavFlyout() {
    clearTimeout(sbFlyoutTimer);
    sbFlyoutTimer = setTimeout(hideNavFlyout, 140);
  }

  function initSidebarChrome() {
    if (!sbNav) { return; }

    /* 恢复本地偏好（宽度以内联变量落到 :root，折叠态走 body 类） */
    applySbWidth(sbPrefs.width);
    if (sbPrefs.collapsed) {
      document.body.classList.add('sidebar-collapsed');
      if (sbCollapseBtn) {
        sbCollapseBtn.setAttribute('aria-expanded', 'false');
        sbCollapseBtn.setAttribute('aria-label', '展开侧边栏');
        sbCollapseBtn.title = '展开侧边栏';
      }
    }

    /* 一级父项：展开态手风琴；折叠态点击直接展开侧栏并定位分组 */
    sbNav.addEventListener('click', function (e) {
      var toggle = e.target.closest('[data-group-toggle]');
      if (!toggle) { return; }
      e.preventDefault();
      var group = toggle.closest('.nav-group');
      if (document.body.classList.contains('sidebar-collapsed')) {
        setSidebarCollapsed(false);
        openNavGroup(group);
        return;
      }
      /* 菜单全显模式：一级分组标题仅作静态分组名，点击不收起任何菜单 */
      openNavGroup(group);
    });

    if (sbCollapseBtn) {
      sbCollapseBtn.addEventListener('click', function () {
        setSidebarCollapsed(!sbPrefs.collapsed);
      });
    }

    /* 拖拽调宽（Pointer Events，220–340px；双击复位 264px） */
    if (sbResizer) {
      var resizing = false;
      sbResizer.addEventListener('pointerdown', function (e) {
        if (document.body.classList.contains('sidebar-collapsed')) { return; }
        resizing = true;
        sbResizer.classList.add('dragging');
        document.body.classList.add('is-resizing-sidebar');
        try { sbResizer.setPointerCapture(e.pointerId); } catch (eSb) {}
        e.preventDefault();
      });
      sbResizer.addEventListener('pointermove', function (e) {
        if (!resizing) { return; }
        var w = Math.max(220, Math.min(340, Math.round(e.clientX)));
        applySbWidth(w);
        moveNavIndicator();
      });
      var endResize = function (e) {
        if (!resizing) { return; }
        resizing = false;
        sbResizer.classList.remove('dragging');
        document.body.classList.remove('is-resizing-sidebar');
        try { sbResizer.releasePointerCapture(e.pointerId); } catch (eSb) {}
        saveSbPrefs();
        setTimeout(moveNavIndicator, 60);
      };
      sbResizer.addEventListener('pointerup', endResize);
      sbResizer.addEventListener('pointercancel', endResize);
      sbResizer.addEventListener('dblclick', function () {
        applySbWidth(264);
        saveSbPrefs();
        moveNavIndicator();
      });
    }

    /* 折叠态：悬停一级分组弹出悬浮二级导航 */
    if (sbFlyout) {
      sbNav.addEventListener('mouseover', function (e) {
        if (!document.body.classList.contains('sidebar-collapsed')) { return; }
        var g = e.target.closest('.nav-group');
        if (!g || !sbNav.contains(g)) { return; }
        clearTimeout(sbFlyoutTimer);
        showNavFlyout(g);
      });
      sbNav.addEventListener('mouseout', function (e) {
        if (!document.body.classList.contains('sidebar-collapsed')) { return; }
        var to = e.relatedTarget;
        if (to && (sbFlyout.contains(to) || (to.closest && to.closest('.nav-group')))) { return; }
        scheduleHideNavFlyout();
      });
      sbFlyout.addEventListener('mouseenter', function () { clearTimeout(sbFlyoutTimer); });
      sbFlyout.addEventListener('mouseleave', scheduleHideNavFlyout);
      sbFlyout.addEventListener('click', function (e) {
        var a = e.target.closest('[data-nav]');
        if (!a) { return; }
        hideNavFlyout();
        document.body.classList.remove('sidebar-open');
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { hideNavFlyout(); }
      });
    }

    global.addEventListener('resize', moveNavIndicator);
    requestAnimationFrame(moveNavIndicator);
    setTimeout(moveNavIndicator, 420);
  }

  /* ============================================================
   * 八、对外接口与启动
   * ============================================================ */
  var App = {
    current: current,
    routes: ROUTES.slice(),
    navigate: navigate,
    route: route,
    refreshBadges: refreshBadges,
    onDataChanged: onDataChanged,
    openProfile: openProfile,
    showLogin: function () { showLogin('switch'); },
    start: boot
  };
  global.PM_APP = App;

  /* round30：页脚标注当前数据来源（服务端 SQLite / 本地 Mock） */
  function syncFooterMode() {
    var f = document.querySelector('.app-footer');
    if (!f || !f.children || !f.children.length) { return; }
    if (!(global.PM_SERVER && global.PM_SERVER.isServer && global.PM_SERVER.isServer())) { return; }
    f.children[0].textContent = '蓝图项目作战室 · 服务端模式 v1.0';
    f.children[f.children.length - 1].textContent = '账号与业务数据存储于服务端 SQLite，多账号登录共享同一份数据';
  }

  function boot() {
    if (booted) { return; }
    booted = true;
    /* round30：先与后端握手并拉取共享数据，再渲染，避免先闪本地种子数据 */
    var ready = (global.PM_BOOT && global.PM_BOOT.init) ? global.PM_BOOT.init() : Promise.resolve();
    Promise.resolve(ready).catch(function () {}).then(function () {
      bindShell();
      syncFooterMode();
      route();
      /* round15：未选择登录身份时先展示登录入口（底层已按默认视角渲染，登录屏完全覆盖） */
      if (Auth && !Auth.isLoggedIn()) {
        setTimeout(function () { showLogin('login'); }, 60);
      }
    });
  }

  /* app.js 位于 body 末尾，DOM 通常仍在解析；两种状态都安全 */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
