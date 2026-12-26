/* =====================================================================
 * views-feishu.js — #/feishu 飞书集成
 * 连接 Hero / 测试连接 / L0-L4 等级 / 权限清单 / 同步映射重试 /
 * 事件日志 / 手机卡片预览 / 应用配置模态
 * ===================================================================== */
(function (global) {
  'use strict';
  var UI = global.PM_UI, API = global.PM_API, DB = global.PM_DB, Auth = global.PM_AUTH;
  global.PM_VIEWS = global.PM_VIEWS || {};

  var ctx = null;

  var LEVELS = [
    { lv: 'L0', name: '未集成', desc: '仅本地账号与手工维护' },
    { lv: 'L1', name: '身份打通', desc: '飞书登录与组织架构同步' },
    { lv: 'L2', name: '单向同步', desc: 'PM 任务 / 日历 → 飞书', current: true },
    { lv: 'L3', name: '双向协同', desc: '卡片审批回写、评论双向同步' },
    { lv: 'L4', name: '深度融合', desc: '工时 / 报表 / 机器人工作台' }
  ];

  function syncIcon(status) {
    if (status === 'synced' || status === 'success') { return '<span class="sync-status sync-success">' + UI.icon('checkCircle') + '同步成功</span>'; }
    if (status === 'failed') { return '<span class="sync-status sync-failed">' + UI.icon('xCircle') + '同步失败</span>'; }
    if (status === 'retry') { return '<span class="sync-status sync-retry">' + UI.icon('refresh') + '退避重试中</span>'; }
    return '<span class="sync-status sync-pending">' + UI.icon('clock') + '等待同步</span>';
  }

  function permIcon(id) {
    return { fp1: 'users', fp2: 'comment', fp3: 'checkCircle', fp4: 'calendar', fp5: 'webhook' }[id] || 'shield';
  }

  function heroHtml() {
    var f = DB.feishu;
    return '<div class="card feishu-hero reveal"><div class="card-body">' +
      '<span class="fh-logo">' + UI.icon('feishu') + '</span>' +
      '<div class="fh-main"><h2>飞书集成中心' +
        '<span class="tag" style="background:rgba(52,211,153,.16);color:#7FE3C9;border:1px solid rgba(127,227,201,.3)">' + UI.icon('checkCircle') + '已连接 · ' + f.levelName + '</span></h2>' +
        '<p>' + UI.esc(f.tenant) + ' · 应用 ' + UI.esc(f.appIdMasked) + ' · 事件订阅走长连接模式，无需公网回调地址<br>任务 v2、日历 v4、消息卡片与审批待办统一在此治理。</p>' +
        '<div class="fh-meta">' +
          '<div class="fhm">连接状态<strong style="color:#7FE3C9">正常</strong></div>' +
          '<div class="fhm">最近检测<strong id="fs-hero-check">' + UI.esc(f.lastCheck) + '</strong></div>' +
          '<div class="fhm">端到端延迟<strong id="fs-hero-latency">' + f.latencyMs + ' ms</strong></div>' +
          '<div class="fhm">今日同步<strong>131 次 · 失败 2</strong></div>' +
          '<div class="fhm">账号绑定<strong>11 / 12 人</strong></div>' +
        '</div></div>' +
      '<div class="fh-actions">' +
        '<button class="btn btn-feishu" id="fs-test">' + UI.icon('zap') + '测试连接</button>' +
        '<button class="btn" id="fs-config-hero" style="background:rgba(255,255,255,.1);color:#fff;border:1px solid rgba(255,255,255,.2)">' + UI.icon('settings') + '应用配置</button>' +
      '</div></div></div>';
  }

  function stepperHtml() {
    return '<div class="card reveal"><div class="card-head"><div class="card-title">' + UI.icon('layers') + '集成等级路线<span class="card-sub">从身份打通到深度协同的成熟度模型</span></div>' +
      '<span class="tag tag-green tag-dot">当前 L2</span></div><div class="card-body"><div class="level-stepper">' +
      LEVELS.map(function (l, i) {
        var cls = i < 2 ? ' done' : i === 2 ? ' current' : '';
        var badge = i < 2 ? UI.icon('check') : l.lv;
        return '<div class="level-step' + cls + '"><div class="level-badge">' + badge + '</div>' +
          '<div class="level-name">' + l.lv + ' · ' + l.name + '</div><div class="level-desc">' + l.desc + '</div></div>';
      }).join('') + '</div></div></div>';
  }

  function permissionsHtml() {
    return '<div class="card reveal"><div class="card-head"><div class="card-title">' + UI.icon('shield') + '权限清单<span class="card-sub">最小权限原则 · 敏感 scope 需飞书管理员审批</span></div>' +
      '<span class="tag tag-amber">4 已开通 · 1 待审批</span></div><div class="card-body" style="padding-top:6px">' +
      DB.feishu.permissions.map(function (p) {
        return '<div class="perm-row"><span class="perm-ico">' + UI.icon(permIcon(p.id)) + '</span>' +
          '<div class="perm-main"><div class="perm-name">' + UI.esc(p.name) + '</div><div class="perm-scope">' + UI.esc(p.scope) + '</div></div>' +
          (p.status === 'approved' ? '<span class="tag tag-green tag-dot">' + UI.esc(p.statusLabel) + '</span>' : '<span class="tag tag-amber tag-dot">' + UI.esc(p.statusLabel) + '</span>') +
        '</div>';
      }).join('') + '</div></div>';
  }

  function mappingsHtml() {
    return '<div class="card flush reveal"><div class="card-head"><div class="card-title">' + UI.icon('link') + '同步映射表<span class="card-sub">PM 任务 ↔ 飞书任务 / 日历事件稳定 ID 映射</span></div>' +
      '<button class="btn btn-sm" id="fs-mapping-refresh">' + UI.icon('refresh') + '刷新状态</button></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>PM 任务</th><th>飞书对象</th><th>方向</th><th>同步状态</th><th>最近同步</th><th class="right">操作</th></tr></thead><tbody>' +
      DB.feishu.mappings.map(function (m) {
        var t = DB.task(m.taskId);
        return '<tr><td><div class="cell-primary">' + UI.esc(t ? t.title : m.pmCode) + '</div><div class="cell-sub mono">' + UI.esc(m.pmCode) + (t ? ' · ' + UI.esc(t.wbs || '') : '') + '</div></td>' +
          '<td><span class="tag tag-outline">' + UI.esc(m.feishuType) + '</span><div class="cell-sub mono" style="margin-top:3px">' + UI.esc(m.feishuId) + '</div></td>' +
          '<td class="small muted">' + UI.esc(m.direction) + '</td>' +
          '<td>' + syncIcon(m.status) + (m.error ? '<div class="tiny" style="color:var(--red-700);margin-top:3px">' + UI.esc(m.error) + '</div>' : '') + '</td>' +
          '<td class="mono small muted">' + UI.esc(m.lastSync) + '</td>' +
          '<td class="right">' + (m.status === 'failed'
            ? '<button class="btn btn-xs btn-primary" data-retry-mapping="' + m.id + '">' + UI.icon('refresh') + '重试同步</button>'
            : '<button class="btn btn-xs btn-ghost" data-open-task="' + m.taskId + '">查看任务</button>') + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  function logsHtml() {
    return '<div class="card flush reveal"><div class="card-head"><div class="card-title">' + UI.icon('history') + '事件同步日志<span class="card-sub">最近 8 条 · 保留 requestId 便于排障</span></div>' +
      '<button class="btn btn-sm" id="fs-log-refresh">' + UI.icon('refresh') + '刷新日志</button></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th style="width:150px">时间</th><th style="width:80px">实体</th><th style="width:110px">方向</th><th>事件 / 消息</th><th style="width:100px">状态</th><th class="right" style="width:96px">操作</th></tr></thead><tbody>' +
      DB.syncLogs.slice(0, 8).map(function (l) {
        return '<tr><td class="mono small">' + UI.esc(l.time) + '</td>' +
          '<td><span class="tag tag-outline">' + UI.esc(l.entity) + '</span></td>' +
          '<td class="small muted">' + UI.esc(l.direction) + '</td>' +
          '<td><div class="small strong">' + UI.esc(l.action) + '</div><div class="cell-sub" style="max-width:420px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + UI.esc(l.message) + '</div><div class="cell-sub mono">' + UI.esc(l.requestId) + '</div></td>' +
          '<td>' + syncIcon(l.status) + '</td>' +
          '<td class="right">' + ((l.status === 'failed' || l.status === 'retry')
            ? '<button class="btn btn-xs" data-retry-log="' + l.id + '">' + UI.icon('refresh') + '重新投递</button>'
            : '<span class="tiny muted">—</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  /* ---------------- round22（APR-004）飞书审批卡片：真实待办取数 + 卡内同意 / 驳回 / 详情 ---------------- */
  var FS_TYPE_LABEL = {
    timesheet: '工时审批', expense: '费用报销', delay: '延期申请',
    completion: '任务验收', baseline: '基线变更', project_change: '项目变更'
  };
  function fsTypeLabel(t) { return FS_TYPE_LABEL[t] || '审批'; }

  /* 当前登录用户可处理的 pending 审批（本人或有效代理），最多在手机预览 3 张 */
  function fsPendingApprovals() {
    if (!Auth || !Auth.canHandleApproval) { return []; }
    return DB.approvals.filter(function (a) {
      return a.status === 'pending' && Auth.canHandleApproval(a);
    }).slice(0, 3);
  }

  function fsCardHtml(a) {
    var applicant = DB.user(a.applicantId) || {};
    var proj = a.relatedProjectId ? DB.project(a.relatedProjectId) : null;
    var valueCell = a.amount != null
      ? '<span style="color:var(--amber-700);font-weight:700">' + UI.money(a.amount) + '</span>'
      : (a.hours != null ? '<span style="color:var(--pine-700);font-weight:700">' + a.hours + ' 小时</span>' : '<span>—</span>');
    var slaStyle = a.slaLevel === 'urgent' ? 'color:var(--red-700);font-weight:700' : 'color:var(--ink-700)';
    return '<div class="fsc-card" data-fs-card="' + a.id + '">' +
      '<div class="fs-card-body">' +
        '<div class="fsc-title">' + UI.esc(applicant.name || '申请人') + ' 提交了' + fsTypeLabel(a.type) + '</div>' +
        '<div class="fsc-fields">' +
          '<div class="fsc-field"><label>申请人</label><span>' + UI.esc(applicant.name || '—') +
            (applicant.department ? ' · ' + UI.esc(applicant.department) : '') + '</span></div>' +
          '<div class="fsc-field"><label>类型</label><span>' + fsTypeLabel(a.type) +
            ' · <span class="mono">' + UI.esc(a.code) + '</span></span></div>' +
          '<div class="fsc-field"><label>项目</label><span>' + (proj ? UI.esc(proj.name) : '非项目关联 / —') + '</span></div>' +
          '<div class="fsc-field"><label>' + (a.amount != null ? '金额' : '工时') + '</label><span>' + valueCell + '</span></div>' +
          '<div class="fsc-field"><label>关键日期</label><span>提交 ' + UI.esc(a.submittedAt) +
            (a.sla ? ' · <span style="' + slaStyle + '">' + UI.esc(a.sla) + '</span>' : '') + '</span></div>' +
        '</div>' +
        '<div class="fsc-reject-box" hidden>' +
          '<textarea class="textarea fsc-reject-input" rows="2" maxlength="200" placeholder="请填写驳回原因（至少 4 个字）"></textarea>' +
          '<div class="fsc-reject-err tiny"></div>' +
        '</div>' +
      '</div>' +
      '<div class="fsc-actions">' +
        '<button class="fsc-btn primary" data-fs-approve="' + a.id + '">' + UI.icon('check') + '同意</button>' +
        '<button class="fsc-btn danger" data-fs-reject="' + a.id + '">' + UI.icon('x') + '驳回</button>' +
        '<button class="fsc-btn ghost" data-fs-detail="' + a.id + '">详情</button>' +
      '</div>' +
    '</div>';
  }

  function fsResultHtml(a, ok) {
    return '<div class="fsc-result ' + (ok ? 'is-ok' : 'is-no') + '">' +
      '<span class="fscr-ico">' + UI.icon(ok ? 'checkCircle' : 'xCircle') + '</span>' +
      '<div class="fscr-title">' + (ok ? '已同意 · 已回写审批中心' : '已驳回 · 已回写审批中心') + '</div>' +
      '<div class="fscr-sub mono">' + UI.esc(a.code) + '</div>' +
      '<div class="tiny muted">卡片操作经事件订阅写入 PM 审批中心，审批记录保留可追溯</div>' +
    '</div>';
  }

  function fsEmptyHtml() {
    return '<div class="fsc-empty">' + UI.icon('check-check') +
      '<div class="fsc-empty-title">当前没有待你处理的审批</div>' +
      '<div class="tiny muted">新的飞书审批通知卡片到达后将显示在这里，可直接在卡片上同意 / 驳回</div>' +
      '<button class="fsc-btn ghost" data-hash="#/approvals" style="margin-top:10px;flex:none;padding:0 16px">前往审批中心</button>' +
    '</div>';
  }

  function phoneHtml() {
    var list = fsPendingApprovals();
    var inner = list.length ? list.map(fsCardHtml).join('') : fsEmptyHtml();
    return '<div class="card reveal"><div class="card-head"><div class="card-title">' + UI.icon('bell') + '飞书审批卡片<span class="tag tag-blue" style="margin-left:8px">APR-004 真实可操作</span></div>' +
        '<span class="tiny muted">实时取数 · ' + list.length + ' 条待办</span></div>' +
      '<div class="card-body" style="background:linear-gradient(180deg,#F6F9FE,#E9F1FD)">' +
        '<div class="phone-frame"><div class="phone-screen fs-phone-screen">' +
          '<div class="fs-card-head"><span class="fch-logo">' + UI.icon('feishu') + '</span><div><strong>启明项目云 · 审批助手</strong><small>审批通知 · 卡片操作回写 PM 审批中心</small></div></div>' +
          '<div class="fsc-scroll" id="fs-card-list">' + inner + '</div>' +
          '<div class="fsc-note">展示申请人 / 类型 / 项目 / 金额工时 / 关键日期，同意 · 驳回 · 详情均可操作</div>' +
        '</div></div>' +
      '</div></div>';
  }

  /* 卡内操作后只重绘手机槽位，保留飞书页其余区块状态 */
  function rerenderPhone() {
    var slot = ctx && ctx.root ? ctx.root.querySelector('#fs-phone-slot') : null;
    if (!slot) { return; }
    slot.innerHTML = phoneHtml();
    UI.fillIcons(slot);
    bindPhone(ctx.root);
  }

  function bindPhone(root) {
    if (!root) { return; }
    root.querySelectorAll('[data-fs-approve]').forEach(function (b) {
      if (b.dataset.bound) { return; }
      b.dataset.bound = '1';
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-fs-approve');
        var card = root.querySelector('[data-fs-card="' + id + '"]');
        UI.withLoading(b, async function () {
          var a = await API.actApproval(id, 'approve', '同意。（飞书卡片快捷审批）');
          if (card) { card.innerHTML = fsResultHtml(a, true); UI.fillIcons(card); }
          UI.toast('飞书卡片已同意：' + a.code + '，审批中心与角标已同步', 'success', '审批已回写');
          if (global.PM_APP && PM_APP.refreshBadges) { PM_APP.refreshBadges(); }
          setTimeout(rerenderPhone, 1600);
        });
      });
    });
    root.querySelectorAll('[data-fs-reject]').forEach(function (b) {
      if (b.dataset.bound) { return; }
      b.dataset.bound = '1';
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-fs-reject');
        var card = root.querySelector('[data-fs-card="' + id + '"]');
        if (!card) { return; }
        var box = card.querySelector('.fsc-reject-box');
        var input = card.querySelector('.fsc-reject-input');
        var err = card.querySelector('.fsc-reject-err');
        if (box.hasAttribute('hidden')) {
          box.removeAttribute('hidden');
          box.classList.remove('invalid');
          if (err) { err.innerHTML = ''; }
          b.classList.add('is-confirm');
          b.innerHTML = UI.icon('check') + '确认驳回';
          if (input) { input.focus(); }
          return;
        }
        var reason = (input.value || '').trim();
        if (reason.length < 4) {
          box.classList.add('invalid');
          if (err) { err.innerHTML = UI.icon('alertCircle') + '驳回原因至少 4 个字'; }
          if (input) { input.focus(); }
          return;
        }
        UI.withLoading(b, async function () {
          var a = await API.actApproval(id, 'reject', reason);
          if (card) { card.innerHTML = fsResultHtml(a, false); UI.fillIcons(card); }
          UI.toast('飞书卡片已驳回：' + a.code + '，审批中心与角标已同步', 'info', '审批已回写');
          if (global.PM_APP && PM_APP.refreshBadges) { PM_APP.refreshBadges(); }
          setTimeout(rerenderPhone, 1600);
        });
      });
    });
    root.querySelectorAll('[data-fs-detail]').forEach(function (b) {
      if (b.dataset.bound) { return; }
      b.dataset.bound = '1';
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-fs-detail');
        if (PM_VIEWS.approvals && PM_VIEWS.approvals.openApproval) {
          PM_VIEWS.approvals.openApproval(id, function () {
            rerenderPhone();
            if (global.PM_APP && PM_APP.refreshBadges) { PM_APP.refreshBadges(); }
          });
        } else { location.hash = '#/approvals'; }
      });
    });
  }

  function configStatusHtml() {
    var f = DB.feishu;
    function row(label, ok, value) {
      return '<div class="perm-row" style="padding:10px 0"><div class="perm-main"><div class="perm-name" style="font-size:13px">' + label + '</div>' +
        (value ? '<div class="perm-scope">' + UI.esc(value) + '</div>' : '') + '</div>' +
        (ok ? '<span class="tag tag-green tag-dot">已配置</span>' : '<span class="tag tag-red tag-dot">缺失</span>') + '</div>';
    }
    return '<div class="card reveal"><div class="card-head"><div class="card-title">' + UI.icon('settings') + '应用配置状态</div>' +
      '<button class="btn btn-sm" id="fs-config-side">' + UI.icon('edit') + '修改</button></div>' +
      '<div class="card-body" style="padding-top:4px">' +
        row('App ID', true, f.appIdMasked) +
        row('App Secret', f.appSecretSet, '已写入密钥管理服务，界面不明文展示') +
        row('Verification Token', f.verificationTokenSet, '事件回调验签令牌') +
        row('Encrypt Key', f.encryptKeySet, '事件加密密钥（AES-256）') +
        '<div class="sync-box ok" style="margin-top:12px"><span class="sb-ico">' + UI.icon('webhook') + '</span><div class="sb-main"><strong>事件订阅通道正常</strong>长连接在线 · 最近事件 09:12:41 · 失败事件自动重试 3 次</div></div>' +
      '</div></div>';
  }

  function openConfigModal() {
    var f = DB.feishu;
    UI.openModal({
      title: '飞书自建应用配置', icon: 'settings', width: 'wide',
      subtitle: '配置保存在原型内存中，不会发起真实网络请求；密钥字段为演示校验需重新填写',
      body: '<form id="fs-config-form" novalidate><div class="form-grid">' +
        UI.field('App ID', '<input class="input mono" name="appId" value="' + UI.esc(f.appId) + '" placeholder="cli_xxxxxxxxxxxxxxxx" />', { required: true, hint: '飞书开放平台 → 凭证与基础信息' }) +
        UI.field('App Secret', '<input class="input" type="password" name="appSecret" placeholder="请输入 App Secret（原型必填校验）" autocomplete="new-password" />', { required: true }) +
        UI.field('Verification Token', '<input class="input" type="password" name="verificationToken" placeholder="事件订阅 Verification Token" autocomplete="new-password" />', { required: true }) +
        UI.field('Encrypt Key', '<input class="input" type="password" name="encryptKey" placeholder="事件订阅 Encrypt Key（43 位）" autocomplete="new-password" />', { required: true }) +
        '<div class="field span-2"><label class="field-label">集成等级</label><select class="select" name="level"><option value="1">L1 身份打通</option><option value="2" selected>L2 单向同步（当前）</option><option value="3">L3 双向协同（演示即将开放）</option></select></div>' +
        '</div></form>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="fs-config-save">' + UI.icon('save') + '保存配置并检测</button>',
      onMount: function (el, api) {
        el.querySelector('#fs-config-save').addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          var form = el.querySelector('#fs-config-form');
          var data = UI.validate(form, {
            appId: [{ required: true, msg: '请输入 App ID' }, { pattern: /^cli_[a-zA-Z0-9]{8,24}$/, msg: 'App ID 格式应为 cli_ 开头的应用标识' }],
            appSecret: [{ required: true, msg: '请输入 App Secret' }, { minLen: 8, msg: 'App Secret 长度至少 8 位' }],
            verificationToken: [{ required: true, msg: '请输入 Verification Token' }, { minLen: 8, msg: 'Token 长度不足' }],
            encryptKey: [{ required: true, msg: '请输入 Encrypt Key' }, { minLen: 12, msg: 'Encrypt Key 长度不足（演示放宽至 12 位）' }]
          });
          if (!data) { UI.toast('请修正标红的配置项', 'error', '配置校验未通过'); return; }
          UI.withLoading(btn, async function () {
            await API.saveFeishuConfig(data);
            UI.toast('配置已保存，凭证校验通过（原型模拟）');
            api.close();
            if (ctx && ctx.root) { paintAll(); }
          });
        });
      }
    });
  }

  async function testConnection(btn) {
    UI.withLoading(btn, async function () {
      var r = await API.testFeishu();
      var l = ctx.root.querySelector('#fs-hero-latency');
      var c = ctx.root.querySelector('#fs-hero-check');
      if (l) { l.textContent = r.latencyMs + ' ms'; }
      if (c) { c.textContent = DB.feishu.lastCheck; }
      UI.toast('连接成功：租户凭证有效，任务/日历/消息权限探测通过，延迟 ' + r.latencyMs + 'ms', 'success', '测试连接');
    });
  }

  async function retryMapping(id, btn) {
    UI.withLoading(btn, async function () {
      await API.retrySync(id);
      UI.toast('映射 ' + id + ' 重试成功，飞书任务已更新');
      paintMappingsAndLogs();
    });
  }
  async function retryLog(id, btn) {
    UI.withLoading(btn, async function () {
      await API.retrySync(id);
      UI.toast('事件 ' + id + ' 已重新投递并成功');
      paintMappingsAndLogs();
    });
  }

  function paintMappingsAndLogs() {
    var mHost = ctx.root.querySelector('#fs-mappings-slot');
    var lHost = ctx.root.querySelector('#fs-logs-slot');
    if (mHost) { mHost.innerHTML = mappingsHtml(); bindDynamic(); UI.fillIcons(mHost); }
    if (lHost) { lHost.innerHTML = logsHtml(); bindDynamic(); UI.fillIcons(lHost); }
  }

  function bindDynamic() {
    var root = ctx.root;
    var test = root.querySelector('#fs-test');
    if (test && !test.dataset.bound) { test.dataset.bound = '1'; test.addEventListener('click', function () { testConnection(test); }); }
    ['#fs-config-hero', '#fs-config-side'].forEach(function (sel) {
      var b = root.querySelector(sel);
      if (b && !b.dataset.bound) { b.dataset.bound = '1'; b.addEventListener('click', openConfigModal); }
    });
    var mr = root.querySelector('#fs-mapping-refresh');
    if (mr && !mr.dataset.bound) { mr.dataset.bound = '1'; mr.addEventListener('click', function () { paintMappingsAndLogs(); UI.toast('同步状态已刷新', 'info'); }); }
    var lr = root.querySelector('#fs-log-refresh');
    if (lr && !lr.dataset.bound) {
      lr.dataset.bound = '1';
      lr.addEventListener('click', function () {
        UI.withLoading(lr, async function () {
          await new Promise(function (resolve) { setTimeout(resolve, 420); });
          paintMappingsAndLogs();
          UI.toast('事件同步日志已刷新', 'info');
        });
      });
    }
    root.querySelectorAll('[data-retry-mapping]').forEach(function (b) {
      if (b.dataset.bound) { return; }
      b.dataset.bound = '1';
      b.addEventListener('click', function () { retryMapping(b.getAttribute('data-retry-mapping'), b); });
    });
    root.querySelectorAll('[data-retry-log]').forEach(function (b) {
      if (b.dataset.bound) { return; }
      b.dataset.bound = '1';
      b.addEventListener('click', function () { retryLog(b.getAttribute('data-retry-log'), b); });
    });
    root.querySelectorAll('[data-open-task]').forEach(function (b) {
      if (b.dataset.bound) { return; }
      b.dataset.bound = '1';
      b.addEventListener('click', function (e) { e.stopPropagation(); UI.openTask(b.getAttribute('data-open-task')); });
    });
    /* round22（APR-004）：动态审批卡片的同意 / 驳回 / 详情绑定 */
    bindPhone(root);
  }

  function paintAll() {
    var root = ctx.root;
    root.querySelector('#fs-hero-slot').innerHTML = heroHtml();
    root.querySelector('#fs-stepper-slot').innerHTML = stepperHtml();
    root.querySelector('#fs-perms-slot').innerHTML = permissionsHtml();
    root.querySelector('#fs-mappings-slot').innerHTML = mappingsHtml();
    root.querySelector('#fs-logs-slot').innerHTML = logsHtml();
    root.querySelector('#fs-phone-slot').innerHTML = phoneHtml();
    root.querySelector('#fs-config-slot').innerHTML = configStatusHtml();
    UI.fillIcons(root);
    bindDynamic();
    root.querySelectorAll('.reveal').forEach(function (el, i) { el.style.animationDelay = Math.min(i, 12) * 35 + 'ms'; });
  }

  global.PM_VIEWS.feishu = {
    title: '飞书集成',
    render: async function (root) {
      ctx = { root: root };
      root.innerHTML =
        UI.pageHead({
          icon: 'feishu', title: '飞书集成中心',
          sub: 'L2 单向同步运行中 · 覆盖通讯录、消息卡片、任务 v2、日历 v4 与事件订阅',
          actions: '<button class="btn" id="fs-config-top">' + UI.icon('settings') + '应用配置</button>' +
            '<button class="btn btn-primary" data-hash="#/approvals">' + UI.icon('check-check') + '待办审批</button>'
        }) +
        '<div id="fs-loading">' + UI.cardSkeletonGrid(2) + '</div>' +
        '<div id="fs-content" style="display:none">' +
          '<div id="fs-hero-slot"></div><div style="height:16px"></div>' +
          '<div id="fs-stepper-slot"></div><div style="height:16px"></div>' +
          '<div class="dash-grid"><div class="dash-left">' +
            '<div id="fs-perms-slot"></div>' +
            '<div id="fs-mappings-slot"></div>' +
            '<div id="fs-logs-slot"></div>' +
          '</div><div class="dash-right">' +
            '<div id="fs-phone-slot"></div>' +
            '<div id="fs-config-slot"></div>' +
          '</div></div>' +
        '</div>';
      UI.fillIcons(root);
      root.querySelector('#fs-config-top').addEventListener('click', openConfigModal);
      await API.delay(320);
      if (!ctx || !document.body.contains(root)) { return; }
      root.querySelector('#fs-loading').remove();
      root.querySelector('#fs-content').style.display = '';
      paintAll();
    },
    onDataChanged: function () { if (ctx && ctx.root && document.body.contains(ctx.root)) { paintMappingsAndLogs(); } }
  };
})(window);
