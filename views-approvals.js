/* =====================================================================
 * views-approvals.js — #/approvals 审批中心
 * 待我审批 / 我发起的 / 已处理 三 Tab；审批详情模态；同意驳回带意见
 * 导出 PM_VIEWS.approvals.openApproval 供工时视图复用
 * ===================================================================== */
(function (global) {
  'use strict';
  var UI = global.PM_UI, API = global.PM_API, DB = global.PM_DB, Auth = global.PM_AUTH;
  global.PM_VIEWS = global.PM_VIEWS || {};

  var TYPE_META = {
    timesheet: { label: '工时审批', icon: 'clock', tone: 'green' },
    expense: { label: '费用报销', icon: 'receipt', tone: 'amber' },
    delay: { label: '延期申请', icon: 'calendar', tone: 'red' },
    completion: { label: '任务验收', icon: 'checkCircle', tone: 'blue' },
    baseline: { label: '基线变更', icon: 'gitBranch', tone: 'violet' },
    project_change: { label: '项目变更', icon: 'gitBranch', tone: 'violet' }
  };
  var ctx = null;
  var loaded = { pending: false, initiated: false, processed: false };

  function typeMeta(t) { return TYPE_META[t] || TYPE_META.completion; }

  /* round22（APR-003）统一审批状态标签：新增 returned 退回修改 / withdrawn 已撤回 */
  var STATUS_META = {
    pending: { label: '审批中', cls: 'tag-amber tag-dot' },
    approved: { label: '已同意', cls: 'tag-green tag-dot' },
    rejected: { label: '已驳回', cls: 'tag-red tag-dot' },
    returned: { label: '退回修改', cls: 'tag-blue tag-dot' },
    withdrawn: { label: '已撤回', cls: 'tag-neutral' }
  };
  function apStatusTag(a) {
    var s = STATUS_META[a.status] || STATUS_META.pending;
    return '<span class="tag ' + s.cls + ' ap-status-' + a.status + '">' + s.label + '</span>';
  }

  /* round22：退回原因横幅 */
  function returnBannerHtml(a) {
    var uid2 = a.actedBy || a.approverId;
    var u = DB.user(uid2);
    return '<div class="ap-state-banner is-return">' +
      '<span class="ap-sb-ico">' + UI.icon('alertCircle') + '</span>' +
      '<div class="grow"><div class="ap-sb-title">该申请被退回修改' +
        (u ? ' · ' + UI.esc(u.name) : '') +
        (a.returnedAt ? ' · <span class="mono">' + UI.esc(a.returnedAt) + '</span>' : '') +
      '</div><div class="ap-sb-msg">' + UI.esc(a.returnReason || a.comment || '请按审批人意见修改后重新提交。') + '</div></div></div>';
  }

  /* round22：撤回终止横幅 */
  function withdrawnBannerHtml(a) {
    return '<div class="ap-state-banner is-withdraw">' +
      '<span class="ap-sb-ico">' + UI.icon('undo') + '</span>' +
      '<div class="grow"><div class="ap-sb-title">申请人已撤回' +
        (a.withdrawnAt ? ' · <span class="mono">' + UI.esc(a.withdrawnAt) + '</span>' : '') +
      '</div><div class="ap-sb-msg">审批流程已终止；审批记录与审计日志保留，不可删除。</div></div></div>';
  }

  /* round22：退回 / 重提 / 撤回留痕 */
  function trailHtml(a) {
    if (!a.trail || !a.trail.length) { return ''; }
    var labelMap = { return: '退回修改', resubmit: '修改后重新提交', withdraw: '撤回申请' };
    var iconMap = { return: 'edit', resubmit: 'refresh', withdraw: 'undo' };
    return '<div class="ap-trail">' +
      '<div class="ap-trail-title">' + UI.icon('history') + '退回 / 重提记录（全程留痕，审批记录不可删除）</div>' +
      a.trail.map(function (t) {
        var u = DB.user(t.userId);
        return '<div class="ap-trail-item is-' + t.type + '">' +
          '<span class="ap-trail-dot">' + UI.icon(iconMap[t.type] || 'history') + '</span>' +
          '<div class="ap-trail-body"><div class="ap-trail-head">' +
            '<strong>' + UI.esc(u ? u.name : t.userId) + '</strong>' +
            '<span class="tag tag-outline ap-trail-tag-' + t.type + '">' + (labelMap[t.type] || t.type) + '</span>' +
            '<span class="tiny muted mono">' + UI.esc(t.at) + '</span>' +
          '</div>' + (t.comment ? '<div class="ap-trail-comment">' + UI.esc(t.comment) + '</div>' : '') + '</div></div>';
      }).join('') + '</div>';
  }

  /* round21（APR-002）节点审批方式元数据 */
  var MODE_META = {
    single: { label: '单人审批', icon: 'user' },
    any: { label: '或签', icon: 'users' },
    all: { label: '会签', icon: 'users' }
  };
  function modeTag(m) {
    var mm = MODE_META[m] || MODE_META.single;
    return '<span class="tag tag-outline ap-mode-tag ap-mode-' + m + '">' + UI.icon(mm.icon) + mm.label + '</span>';
  }
  function modeSummary(rule) {
    if (!rule || !rule.nodes) { return '单人审批'; }
    return rule.nodes.map(function (n, i) {
      return (i + 1) + '.' + UI.esc(n.name) + '（' + ((MODE_META[n.mode] || MODE_META.single).label) + '）';
    }).join(' → ');
  }

  /* round21（APR-002/005）审批流程时间线：提交申请 → 路由节点（单人/会签/或签）→ 归档 */
  function flowHtml(a, rule) {
    var nodes = (rule && rule.nodes && rule.nodes.length) ? rule.nodes
      : [{ name: '指定审批人', approverIds: [a.approverId], mode: 'single' }];
    var currentIdx = -1;
    /* round22：returned 单据仍定位到退回节点（当前审批人），用于时间线高亮 */
    if (a.status === 'pending' || a.status === 'returned') {
      for (var k = 0; k < nodes.length; k++) {
        if (nodes[k].approverIds.indexOf(a.approverId) >= 0) { currentIdx = k; break; }
      }
      if (currentIdx < 0) { currentIdx = 0; }
    }
    function stateLabel(st) {
      return { done: '已处理', current: '待处理', reject: '已驳回', ret: '退回修改', withdraw: '已撤回', todo: '未到达' }[st] || '';
    }
    var rows = [];
    rows.push({
      state: 'done', icon: 'send', title: '提交申请',
      who: [a.applicantId], time: a.submittedAt,
      extra: '<span class="mono tiny muted">' + UI.esc(a.code) + '</span>'
    });
    nodes.forEach(function (n, i) {
      var st = 'todo';
      if (a.status === 'approved') { st = 'done'; }
      else if (a.status === 'rejected') { st = (i === currentIdx) ? 'reject' : (i < currentIdx ? 'done' : 'todo'); }
      else if (a.status === 'returned') { st = (i === currentIdx) ? 'ret' : (i < currentIdx ? 'done' : 'todo'); }
      else if (a.status === 'withdrawn') { st = 'todo'; }
      else { st = (i === currentIdx) ? 'current' : (i < currentIdx ? 'done' : 'todo'); }
      var isDelegateStep = a.delegatedFrom && n.approverIds.indexOf(a.approverId) >= 0 && a.actedBy;
      var who = n.approverIds.slice();
      if (isDelegateStep && who.indexOf(a.actedBy) < 0) { who.push(a.actedBy); }
      var extra = modeTag(n.mode) +
        (isDelegateStep ? '<span class="tag tag-violet ap-deleg-tag">' + UI.icon('users') + UI.esc(DB.user(a.actedBy).name) + ' 受委托代 ' + UI.esc(DB.user(a.delegatedFrom).name) + ' 处理</span>' : '');
      /* round21 收尾：单据实际指派人若与命中规则的标准节点审批人不一致，
         在当前待处理节点补全本单实际审批人及其生效代理人，使时间线与待办 / 代理口径一致 */
      if (a.status === 'pending' && i === currentIdx) {
        if (a.approverId && who.indexOf(a.approverId) < 0 && DB.user(a.approverId)) {
          who.push(a.approverId);
          extra += '<span class="tag tag-outline ap-flow-actual-tag">' + UI.icon('user') + '本单实际审批人 ' + UI.esc(DB.user(a.approverId).name) + '</span>';
        }
        var liveDg = DB.delegations.filter(function (d) {
          return d.delegatorId === a.approverId && DB.delegationActive(d);
        })[0];
        if (liveDg && liveDg.delegateId && who.indexOf(liveDg.delegateId) < 0 && DB.user(liveDg.delegateId)) {
          who.push(liveDg.delegateId);
          extra += '<span class="tag tag-violet ap-deleg-tag">' + UI.icon('users') + '生效代理人 ' + UI.esc(DB.user(liveDg.delegateId).name) + '（' + liveDg.startDate + ' ~ ' + liveDg.endDate + '）</span>';
        }
      }
      if ((st === 'done' || st === 'reject' || st === 'ret') && a.comment) {
        extra += '<div class="ap-flow-comment">' + UI.icon('comment') + '<span>' + UI.esc(a.comment) + '</span></div>';
      }
      rows.push({
        state: st, icon: st === 'done' ? 'check' : st === 'reject' ? 'x' : (st === 'ret' ? 'edit' : (st === 'current' ? 'timer' : 'circle')),
        title: n.name, who: who, time: (st === 'done' || st === 'reject' || st === 'ret') ? a.handledAt : null,
        stateText: stateLabel(st), extra: extra
      });
    });
    var archState = a.status === 'approved' ? 'done'
      : a.status === 'rejected' ? 'reject'
      : a.status === 'returned' ? 'ret'
      : a.status === 'withdrawn' ? 'withdraw' : 'todo';
    rows.push({
      state: archState,
      icon: a.status === 'withdrawn' ? 'undo' : (a.status === 'returned' ? 'edit' : 'archive'),
      title: a.status === 'withdrawn' ? '申请人撤回，流程终止' : (a.status === 'returned' ? '退回申请人修改' : '归档并通知申请人'),
      who: [], time: a.handledAt || a.withdrawnAt || null,
      stateText: a.status === 'approved' ? '已归档' : a.status === 'rejected' ? '已终止'
        : a.status === 'returned' ? '待修改重提' : a.status === 'withdrawn' ? '已撤回' : '等待终审',
      extra: a.status === 'approved' ? '<span class="tiny muted">审批结果与费用 / 工时回写已同步</span>'
        : a.status === 'returned' ? '<span class="tiny muted">申请人修改并重新提交后，将回到本审批节点</span>'
        : a.status === 'withdrawn' ? '<span class="tiny muted">审批记录与审计日志保留，不可删除</span>' : ''
    });
    return '<div class="ap-flow">' + rows.map(function (r, i) {
      return '<div class="ap-flow-node is-' + r.state + '">' +
        '<div class="ap-fn-rail"><span class="ap-fn-dot">' + UI.icon(r.icon) + '</span>' + (i < rows.length - 1 ? '<span class="ap-fn-line"></span>' : '') + '</div>' +
        '<div class="ap-fn-body">' +
          '<div class="ap-fn-head"><span class="ap-fn-title">' + UI.esc(r.title) + '</span>' +
            (r.stateText ? '<span class="ap-fn-state">' + r.stateText + '</span>' : '') +
            '<span class="ap-fn-extra">' + (r.extra || '') + '</span></div>' +
          (r.who && r.who.length ? '<div class="ap-fn-who">' + r.who.map(function (uid2) {
            return '<span class="ap-fn-person">' + UI.avatar(uid2, 22) + UI.esc(DB.user(uid2).name) + '</span>';
          }).join('') + '</div>' : '') +
          (r.time ? '<div class="ap-fn-time tiny muted">' + UI.icon('history') + UI.esc(r.time) + '</div>' : '') +
        '</div>' +
      '</div>';
    }).join('') + '</div>';
  }

  function approvalCard(a, tab) {
    var m = typeMeta(a.type);
    var applicant = DB.user(a.applicantId);
    var uid = Auth.uid();
    var actionable = a.status === 'pending' && Auth.canHandleApproval(a);
    var delegate = a.status === 'pending' && a.approverId !== uid ? DB.activeDelegationFor(a.approverId, uid) : null;
    var iAmDelegate = !!delegate;
    var handledAsDelegate = a.status !== 'pending' && a.actedBy === uid && a.delegatedFrom;
    var statusTag = apStatusTag(a);
    var delegateTag = iAmDelegate
      ? '<span class="tag tag-violet ap-deleg-tag" title="委托有效期 ' + delegate.startDate + ' ~ ' + delegate.endDate + '">' + UI.icon('users') + '受' + UI.esc(DB.user(a.approverId).name) + '委托</span>'
      : (handledAsDelegate ? '<span class="tag tag-violet tag-outline ap-deleg-tag">代' + UI.esc(DB.user(a.delegatedFrom).name) + '处理</span>' : '');
    var urgeBtn = (tab === 'initiated' && a.status === 'pending')
      ? '<button class="btn btn-sm ap-urge-btn" data-urge="' + a.id + '" title="通过飞书与站内通知催办审批人">' + UI.icon('bell') + '催办' +
        (a.urgeCount ? '<span class="ap-urge-badge">' + a.urgeCount + '</span>' : '') + '</button>'
      : '';
    /* round22（APR-003）：申请人可撤回审批中的单据；被退回单据提供「修改并重提」主入口 */
    var withdrawBtn = (tab === 'initiated' && a.status === 'pending' && a.applicantId === uid)
      ? '<button class="btn btn-sm ap-withdraw-btn" data-withdraw="' + a.id + '" title="撤回后流程终止，审批记录仍保留">' + UI.icon('undo') + '撤回</button>'
      : '';
    var resubmitBtn = (tab === 'initiated' && a.status === 'returned' && a.applicantId === uid)
      ? '<button class="btn btn-sm btn-primary" data-open="' + a.id + '">' + UI.icon('edit') + '修改并重提</button>'
      : '';
    return '<div class="approval-row-card reveal" data-ap-id="' + a.id + '">' +
      '<span class="ap-type-ico ico-tone-' + m.tone + '">' + UI.icon(m.icon) + '</span>' +
      '<div class="ap-main" data-open="' + a.id + '">' +
        '<div class="ap-title"><span class="tag tag-outline" style="height:20px">' + m.label + '</span>' + UI.esc(a.title) + statusTag + delegateTag + '</div>' +
        '<div class="ap-summary">' + UI.esc(a.summary) + '</div>' +
        '<div class="ap-meta">' +
          '<span class="am-item">' + UI.avatar(applicant.id, 22) + UI.esc(applicant.name) + ' · ' + UI.esc(applicant.department) + '</span>' +
          (a.amount != null ? '<span class="am-item ap-amount">' + UI.money(a.amount) + '</span>' : '') +
          (a.hours != null ? '<span class="am-item ap-amount">' + a.hours + ' 小时</span>' : '') +
          '<span class="am-item mono">' + UI.esc(a.code) + '</span>' +
          '<span class="am-item">' + UI.icon('history') + UI.esc(a.submittedAt) + '</span>' +
          (iAmDelegate ? '<span class="am-item ap-deleg-meta">' + UI.icon('shield') + '委托期至 ' + UI.esc(delegate.endDate) + '</span>' : '') +
          (a.urgeCount ? '<span class="am-item ap-urge-meta">' + UI.icon('bell') + '已催办 ' + a.urgeCount + ' 次' + (a.lastUrgeAt ? ' · ' + UI.esc(a.lastUrgeAt) : '') + '</span>' : '') +
        '</div>' +
      '</div>' +
      '<div class="ap-side">' +
        (a.status === 'pending' ? '<span class="sla-pill sla-' + (a.slaLevel || 'normal') + '">' + UI.icon('timer') + UI.esc(a.sla) + '</span>' : '<span class="sla-pill sla-normal">' + UI.esc(a.sla || '已处理') + '</span>') +
        '<div class="ap-actions">' + urgeBtn + withdrawBtn +
          '<button class="btn btn-sm" data-open="' + a.id + '">查看详情</button>' +
          resubmitBtn +
          (actionable ? '<button class="btn btn-sm btn-primary" data-quick-approve="' + a.id + '">' + UI.icon('check') + '快速同意</button>' : '') +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function listHtml(list, tab) {
    if (!list.length) {
      var map = {
        pending: ['check-check', '太棒了，待办已清空', '所有审批均已处理，新的审批到来时将通过铃铛和飞书提醒你'],
        initiated: ['send', '还没有发起过审批', '在工时、费用、延期、验收或基线变更场景提交后，可在这里跟踪进度'],
        processed: ['history', '暂无已处理记录', '你处理过的审批会归档在这里，便于追溯审批意见']
      };
      var c = map[tab];
      return UI.empty(c[0], c[1], c[2]);
    }
    return list.map(function (a) { return approvalCard(a, tab); }).join('');
  }

  async function paintTab(tab) {
    var panel = ctx.root.querySelector('[data-ap-panel="' + tab + '"] .ap-list');
    if (!panel) { return; }
    panel.innerHTML = UI.tableSkeleton(3, 4);
    var list = await API.listApprovals(tab);
    if (!ctx || ctx.active !== tab) { return; }
    panel.innerHTML = listHtml(list, tab);
    bindList(panel);
    UI.fillIcons(panel);
    loaded[tab] = true;
    updateCounts();
  }

  function updateCounts() {
    var uid = Auth.uid();
    var pend = DB.pendingApprovals(uid).length;
    var initiated = DB.approvals.filter(function (a) { return a.applicantId === uid; }).length;
    var processed = DB.approvals.filter(function (a) { return a.status !== 'pending' && (a.approverId === uid || a.actedBy === uid); }).length;
    var map = { pending: pend, initiated: initiated, processed: processed };
    Object.keys(map).forEach(function (k) {
      var b = ctx.root.querySelector('[data-atab="' + k + '"] .tab-count');
      if (b) { b.textContent = map[k]; b.style.display = map[k] ? '' : 'none'; }
    });
  }

  /* KPI 汇总独立渲染，审批动作后可局部刷新，避免顶部数字停留在首屏 */
  function paintKpis() {
    if (!ctx || !ctx.root) { return; }
    var host = ctx.root.querySelector('#ap-kpis');
    if (!host) { return; }
    var pend = DB.pendingApprovals(Auth.uid());
    var urgent = pend.filter(function (a) { return a.slaLevel === 'urgent'; }).length;
    var amount = pend.reduce(function (s, a) { return s + (a.amount || 0); }, 0);
    var hours = pend.reduce(function (s, a) { return s + (a.hours || 0); }, 0);
    var kpis = [
      { l: '待我审批', v: pend.length, u: '条', i: 'check-check', t: 'green' },
      { l: '紧急 SLA', v: urgent, u: '条', i: 'alert', t: 'red' },
      { l: '待批金额', v: UI.wan(amount), u: '', i: 'coin', t: 'amber' },
      { l: '待批工时', v: hours, u: 'h', i: 'clock', t: 'blue' }
    ];
    host.innerHTML = kpis.map(function (k) {
      return '<div class="card kpi-card" style="cursor:default"><div class="kpi-top"><span class="kpi-label">' + k.l + '</span><span class="kpi-ico ico-tone-' + k.t + '">' + UI.icon(k.i) + '</span></div>' +
        '<div class="kpi-value num" style="font-size:27px">' + k.v + '<span class="unit">' + k.u + '</span></div></div>';
    }).join('');
  }

  /* round21（APR-007）SLA 与审批效能条：平均时长 / 按时率 / 紧急 / 催办 / 委托 */
  async function paintStats() {
    if (!ctx || !ctx.root) { return; }
    var host = ctx.root.querySelector('#ap-sla');
    if (!host) { return; }
    var s = await API.getApprovalStats();
    if (!ctx || !document.body.contains(host)) { return; }
    var items = [
      { i: 'timer', tone: 'blue', label: '平均审批时长', value: s.avgHours + 'h', sub: '基于 ' + s.handledCount + ' 单已办结' },
      { i: 'checkCircle', tone: 'green', label: '24h 按时办结率', value: s.onTimeRate + '%', sub: '超时自动升级备用审批人' },
      { i: 'alert', tone: 'red', label: '紧急 / 超时待办', value: s.urgentCount + ' / ' + s.overdueCount, sub: 'SLA 剩余时间实时跟踪' },
      { i: 'bell', tone: 'amber', label: '累计催办', value: s.urgeTotal + ' 次', sub: '飞书 + 站内双通道提醒' },
      { i: 'users', tone: 'violet', label: '生效中的委托', value: s.delegationCount + ' 条', sub: '代理期间记录实际代理人' }
    ];
    host.innerHTML = items.map(function (it) {
      return '<div class="ap-sla-item">' +
        '<span class="ap-sla-ico ico-tone-' + it.tone + '">' + UI.icon(it.i) + '</span>' +
        '<div class="ap-sla-text"><div class="ap-sla-label">' + it.label + '</div>' +
        '<div class="ap-sla-value num">' + it.value + '</div>' +
        '<div class="ap-sla-sub tiny muted">' + it.sub + '</div></div></div>';
    }).join('');
    UI.fillIcons(host);
  }

  function bindList(panel) {
    panel.querySelectorAll('[data-open]').forEach(function (el) {
      el.addEventListener('click', function () { openApproval(el.getAttribute('data-open')); });
    });
    panel.querySelectorAll('[data-quick-approve]').forEach(function (b) {
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var id = b.getAttribute('data-quick-approve');
        UI.withLoading(b, async function () {
          await API.actApproval(id, 'approve', '同意。（列表快速审批）');
          UI.toast('已同意，审批结果将通过飞书通知申请人');
          afterAction();
        });
      });
    });
    /* round21（APR-007）列表内催办 */
    panel.querySelectorAll('[data-urge]').forEach(function (b) {
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var id = b.getAttribute('data-urge');
        UI.withLoading(b, async function () {
          var a = await API.urgeApproval(id);
          UI.toast('第 ' + a.urgeCount + ' 次催办已通过飞书与站内通知发送给 ' + DB.user(a.approverId).name, 'success', '催办成功');
          afterAction();
        });
      });
    });
    /* round22（APR-003）列表内撤回：二次确认后终止流程，记录保留 */
    panel.querySelectorAll('[data-withdraw]').forEach(function (b) {
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var id = b.getAttribute('data-withdraw');
        var a = DB.approvals.filter(function (x) { return x.id === id; })[0];
        UI.confirm({
          title: '撤回该审批申请？', icon: 'undo', danger: true, confirmText: '确认撤回',
          message: '撤回后审批流程终止，审批记录、意见与审计日志仍将保留，不可删除。' + (a && a.code ? '（' + a.code + '）' : '')
        }).then(function (ok) {
          if (!ok) { return; }
          UI.withLoading(b, async function () {
            await API.withdrawApproval(id);
            UI.toast('审批已撤回，流程终止；记录已保留', 'info', a ? a.code : '撤回成功');
            afterAction();
          });
        });
      });
    });
  }

  function afterAction() {
    if (global.PM_APP && PM_APP.refreshBadges) { PM_APP.refreshBadges(); }
    paintKpis();
    paintStats();
    if (ctx) { paintTab(ctx.active); }
  }

  /* ---------------- 审批详情模态 ---------------- */
  function openApproval(id, onChange) {
    var a = DB.approvals.filter(function (x) { return x.id === id; })[0];
    if (!a) { UI.toast('审批不存在或已被移除', 'error'); return; }
    var m = typeMeta(a.type);
    var applicant = DB.user(a.applicantId);
    var actionable = a.status === 'pending' && Auth.canHandleApproval(a);
    var relatedTask = a.relatedTaskId ? DB.task(a.relatedTaskId) : null;
    var relatedProject = a.relatedProjectId ? DB.project(a.relatedProjectId) : null;

    /* round21（APR-002/005/006/007）：命中路由规则、流程时间线、委托与催办 */
    var rule = API.matchApprovalRule(a);
    var routeHtml = rule ? '<div class="ap-route-chip">' + UI.icon('route') +
        '<span class="ap-route-code mono">' + UI.esc(rule.code) + '</span>' +
        '<strong>' + UI.esc(rule.name) + '</strong>' +
        '<span class="ap-route-cond">' + UI.icon('filter') + UI.esc(rule.condition.label) + '</span>' +
        '<span class="ap-route-modes">' + rule.nodes.map(function (n) { return modeTag(n.mode); }).join('') + '</span>' +
      '</div>' : '';
    var flow = flowHtml(a, rule);
    var activeDelegation = a.status === 'pending' ? DB.delegations.filter(function (d) {
      return d.delegatorId === a.approverId && DB.delegationActive(d);
    })[0] : null;
    var approverCell = UI.avatar(a.approverId, 26) + UI.esc(DB.user(a.approverId).name);
    if (a.status !== 'pending' && a.actedBy && a.delegatedFrom) {
      approverCell += '<div class="ap-deleg-inline">' + UI.icon('users') + '实际处理：' + UI.esc(DB.user(a.actedBy).name) + '（受委托代 ' + UI.esc(DB.user(a.delegatedFrom).name) + '）</div>';
    } else if (activeDelegation) {
      approverCell += '<div class="ap-deleg-inline">' + UI.icon('users') + '委托 ' + UI.esc(DB.user(activeDelegation.delegateId).name) + ' 代理（' + activeDelegation.startDate + ' ~ ' + activeDelegation.endDate + '）</div>';
    }
    var canUrge = a.status === 'pending' && (a.applicantId === Auth.uid() || Auth.isPMO());
    var urgeBtnHtml = canUrge
      ? '<button class="btn ap-urge-btn" id="ap-urge">' + UI.icon('bell') + '<span class="ap-urge-label">催办</span>' +
        (a.urgeCount ? '<span class="ap-urge-badge">' + a.urgeCount + '</span>' : '') + '</button>'
      : '';

    var body =
      '<div style="display:flex;gap:13px;align-items:flex-start;margin-bottom:16px">' +
        '<span class="ap-type-ico ico-tone-' + m.tone + '" style="width:48px;height:48px;border-radius:15px">' + UI.icon(m.icon) + '</span>' +
        '<div class="grow"><div style="font-size:16.5px;font-weight:750;color:var(--ink-950);line-height:1.5">' + UI.esc(a.title) + '</div>' +
        '<div class="small muted" style="margin-top:5px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
          UI.avatar(applicant.id, 24) + '<strong style="color:var(--ink-800)">' + UI.esc(applicant.name) + '</strong>' +
          '<span>' + UI.esc(applicant.department) + ' · ' + UI.esc(applicant.roleLabel) + '</span>' +
          '<span class="mono">' + UI.esc(a.code) + '</span><span>' + UI.esc(a.submittedAt) + '</span></div></div>' +
        (a.status === 'pending' ? '<span class="sla-pill sla-' + (a.slaLevel || 'normal') + '">' + UI.icon('timer') + UI.esc(a.sla) + '</span>' : apStatusTag(a)) +
      '</div>' +

      '<div class="detail-item full" style="margin-bottom:14px"><label>申请摘要</label><div class="detail-desc">' + UI.esc(a.summary) + '</div></div>' +

      (a.status === 'returned' ? returnBannerHtml(a) : '') +
      (a.status === 'withdrawn' ? withdrawnBannerHtml(a) : '') +

      '<div class="detail-item full ap-flow-wrap" style="margin-bottom:14px"><label>审批流程与路由（APR-002 / APR-005 / APR-003）</label>' + routeHtml + flow + '</div>' +

      (trailHtml(a) ? '<div class="detail-item full" style="margin-bottom:14px"><label>退回 / 重提留痕（APR-003）</label>' + trailHtml(a) + '</div>' : '') +

      (a.type === 'project_change' && a.payload && a.payload.fields ?
        '<div class="detail-item full" style="margin-bottom:14px"><label>变更字段对比（审批通过后生效）</label><div class="change-diff-list">' +
          a.payload.fields.map(function (f) {
            return '<div class="change-diff-row"><span class="cd-label">' + UI.esc(f.label) + '</span>' +
              '<span class="cd-from mono">' + UI.esc(String(f.from == null ? '—' : f.from)) + '</span>' +
              UI.icon('arrowRight') +
              '<span class="cd-to mono">' + UI.esc(String(f.to == null ? '—' : f.to)) + '</span></div>';
          }).join('') +
          (a.payload.reason ? '<div class="change-diff-reason">' + UI.icon('comment') + UI.esc(a.payload.reason) + '</div>' : '') +
        '</div></div>' : '') +

      '<div class="detail-grid">' +
        (a.amount != null ? '<div class="detail-item"><label>涉及金额</label><div class="di-value ap-amount" style="font-size:17px">' + UI.money(a.amount) + '</div></div>' : '') +
        (a.hours != null ? '<div class="detail-item"><label>涉及工时</label><div class="di-value"><span class="mono strong" style="font-size:16px">' + a.hours + '</span> 小时</div></div>' : '') +
        '<div class="detail-item"><label>审批类型</label><div class="di-value">' + UI.icon(m.icon) + m.label + '</div></div>' +
        '<div class="detail-item"><label>' + (a.status === 'pending' ? '当前审批人' : '审批人') + '</label><div class="di-value ap-approver-cell">' + approverCell + '</div></div>' +
        (a.impact ? '<div class="detail-item full"><label>影响评估</label><div class="detail-desc" style="background:var(--amber-50);border-color:#FCE7B6;color:var(--amber-700)">' + UI.icon('alert') + ' ' + UI.esc(a.impact) + '</div></div>' : '') +
        (relatedTask ? '<div class="detail-item full"><label>关联任务</label><div class="di-value"><button class="btn btn-sm btn-subtle" id="ap-related-task">' + UI.icon('wbs') + UI.esc(relatedTask.wbs || relatedTask.code) + ' · ' + UI.esc(relatedTask.title) + '</button></div></div>' : '') +
        (relatedProject ? '<div class="detail-item full"><label>关联项目</label><div class="di-value"><button class="btn btn-sm btn-subtle" id="ap-related-project">' + UI.icon('projects') + UI.esc(relatedProject.code) + ' · ' + UI.esc(relatedProject.name) + '</button></div></div>' : '') +
        (a.comment ? '<div class="detail-item full"><label>历史审批意见</label><div class="detail-desc" style="background:var(--pine-50);border-color:var(--pine-100)">' + UI.icon('comment') + ' ' + UI.esc(a.comment) + (a.handledAt ? '<div class="tiny muted" style="margin-top:6px">' + UI.esc(a.handledAt) + '</div>' : '') + '</div></div>' : '') +
      '</div>';

    var footer;
    var urgeRecord = a.urgeCount ? '<div class="ap-urge-record">' + UI.icon('bell') + '已催办 ' + a.urgeCount + ' 次' + (a.lastUrgeAt ? '，最近一次 ' + UI.esc(a.lastUrgeAt) : '') + '</div>' : '';
    /* round22（APR-003）：申请人可撤回 pending 单据；returned 单据申请人可填写修改说明后重新提交 */
    var canWithdraw = a.status === 'pending' && a.applicantId === Auth.uid();
    var canResubmit = a.status === 'returned' && a.applicantId === Auth.uid();
    if (actionable) {
      body += '<div class="field" id="ap-comment-field" style="margin-top:14px"><label class="field-label">审批意见<span class="req">*</span><span class="muted" style="font-weight:400;margin-left:8px">同意时可留空；驳回 / 退回修改时必填（至少 4 个字）</span></label>' +
        '<textarea class="textarea" id="ap-comment" rows="3" maxlength="200" placeholder="例如：同意按调整后的基线执行，请同步更新风险登记与客户确认记录。"></textarea>' +
        '<div class="field-error"></div></div>';
      footer = urgeBtnHtml +
        (urgeBtnHtml ? '<div class="grow"></div>' : '') +
        '<button class="btn ap-btn-return" id="ap-return">' + UI.icon('edit') + '退回修改</button>' +
        '<button class="btn btn-danger" id="ap-reject">' + UI.icon('xCircle') + '驳回</button>' +
        '<button class="btn" data-close>取消</button>' +
        '<button class="btn btn-primary" id="ap-approve">' + UI.icon('check') + '同意申请</button>';
    } else if (canResubmit) {
      body += '<div class="field" id="ap-resubmit-field" style="margin-top:14px"><label class="field-label">修改说明<span class="req">*</span><span class="muted" style="font-weight:400;margin-left:8px">说明针对退回意见完成的调整，至少 4 个字</span></label>' +
        '<textarea class="textarea" id="ap-resubmit-note" rows="3" maxlength="300" placeholder="例如：已补充三家比价材料与合同编号，发票附件更新至 12 张，请重新审批。"></textarea>' +
        '<div class="field-error"></div></div>';
      footer = '<span class="tiny muted grow ap-resubmit-hint">重新提交后单据回到 ' + UI.esc(DB.user(a.approverId).name) + ' 的待办，审批链与退回 / 重提留痕保留</span>' +
        '<button class="btn" data-close>取消</button>' +
        '<button class="btn btn-primary" id="ap-resubmit">' + UI.icon('send') + '修改后重新提交</button>';
    } else {
      var infoText;
      if (a.status === 'pending') { infoText = '该申请当前等待 ' + UI.esc(DB.user(a.approverId).name) + ' 处理，你可以在「我发起的」中跟踪状态' + (canWithdraw ? '或撤回申请' : '') + '。'; }
      else if (a.status === 'returned') { infoText = '该申请已退回申请人修改，重新提交后将再次进入审批流；退回原因与历史意见保留在下方留痕中。'; }
      else if (a.status === 'withdrawn') { infoText = '申请人已撤回，流程终止；审批记录与审计日志保留，不可删除。'; }
      else { infoText = '该审批已处理完成，记录已归档至审计日志，不可删除。'; }
      body += '<div class="small muted ap-detail-info">' + UI.icon('info') + '<span>' + infoText + '</span></div>' +
        urgeRecord;
      footer = urgeBtnHtml + '<div class="grow"></div>' +
        (canWithdraw ? '<button class="btn ap-btn-withdraw" id="ap-withdraw">' + UI.icon('undo') + '撤回申请</button>' : '') +
        '<button class="btn btn-primary" data-close>关闭</button>';
    }

    var modal = UI.openModal({
      title: '审批详情', icon: 'check-check', width: 'wide',
      body: body, footer: footer,
      onMount: function (el, api) {
        var rt = el.querySelector('#ap-related-task');
        if (rt) { rt.addEventListener('click', function () { api.close(); setTimeout(function () { UI.openTask(relatedTask.id); }, 120); }); }
        var rp = el.querySelector('#ap-related-project');
        if (rp) { rp.addEventListener('click', function () { api.close(); location.hash = '#/project?project=' + relatedProject.id + '&tab=approvals'; }); }

        /* round21（APR-007）详情内催办：不关闭弹窗，就地更新次数 */
        var urgeBtn = el.querySelector('#ap-urge');
        if (urgeBtn) {
          urgeBtn.addEventListener('click', function () {
            UI.withLoading(urgeBtn, async function () {
              var updated = await API.urgeApproval(id);
              UI.toast('第 ' + updated.urgeCount + ' 次催办已发送给 ' + DB.user(updated.approverId).name, 'success', '催办成功');
              var badge = urgeBtn.querySelector('.ap-urge-badge');
              if (badge) { badge.textContent = updated.urgeCount; }
              else { urgeBtn.insertAdjacentHTML('beforeend', '<span class="ap-urge-badge">' + updated.urgeCount + '</span>'); }
              var rec = el.querySelector('.ap-urge-record');
              if (rec) { rec.innerHTML = UI.icon('bell') + '已催办 ' + updated.urgeCount + ' 次，最近一次 ' + UI.esc(updated.lastUrgeAt); }
              afterAction();
            });
          });
        }

        /* round22（APR-003）详情内撤回：二次确认后关闭并刷新 */
        var withdrawBtnEl = el.querySelector('#ap-withdraw');
        if (withdrawBtnEl) {
          withdrawBtnEl.addEventListener('click', function () {
            UI.confirm({
              title: '撤回该审批申请？', icon: 'undo', danger: true, confirmText: '确认撤回',
              message: '撤回后审批流程终止，审批记录、意见与审计日志仍将保留，不可删除。（' + a.code + '）'
            }).then(function (ok) {
              if (!ok) { return; }
              UI.withLoading(withdrawBtnEl, async function () {
                await API.withdrawApproval(id);
                UI.toast('审批已撤回：' + a.code, 'info', '流程终止，记录保留');
                api.close();
                afterAction();
                if (onChange) { onChange(a); }
              });
            });
          });
        }

        /* round22（APR-003）申请人修改后重新提交 */
        var resubmitBtnEl = el.querySelector('#ap-resubmit');
        if (resubmitBtnEl) {
          resubmitBtnEl.addEventListener('click', function (ev) {
            var noteEl = el.querySelector('#ap-resubmit-note');
            var rField = el.querySelector('#ap-resubmit-field');
            var note = noteEl.value.trim();
            if (note.length < 4) {
              rField.classList.add('invalid');
              rField.querySelector('.field-error').innerHTML = UI.icon('alertCircle') + '<span>请填写至少 4 个字的修改说明</span>';
              noteEl.focus();
              UI.toast('请填写修改说明', 'error', '无法重新提交');
              return;
            }
            rField.classList.remove('invalid');
            UI.withLoading(ev.currentTarget, async function () {
              await API.resubmitApproval(id, note);
              UI.toast('已重新提交：' + a.code + '，单据回到审批人待办', 'success', '重新提交成功');
              api.close();
              afterAction();
              if (onChange) { onChange(a); }
            });
          });
        }

        /* round22（APR-003）审批人退回修改：复用审批意见框，强制 ≥4 字原因 */
        var returnBtnEl = el.querySelector('#ap-return');
        if (returnBtnEl) {
          returnBtnEl.addEventListener('click', function (ev) {
            var commentEl = el.querySelector('#ap-comment');
            var field = el.querySelector('#ap-comment-field');
            var comment = commentEl.value.trim();
            if (comment.length < 4) {
              field.classList.add('invalid');
              field.querySelector('.field-error').innerHTML = UI.icon('alertCircle') + '<span>退回修改必须填写至少 4 个字的原因说明</span>';
              commentEl.focus();
              UI.toast('请填写退回原因', 'error', '无法退回');
              return;
            }
            field.classList.remove('invalid');
            UI.withLoading(ev.currentTarget, async function () {
              await API.returnApproval(id, comment);
              UI.toast('已退回申请人修改：' + a.code, 'info', '退回成功');
              api.close();
              afterAction();
              if (onChange) { onChange(a); }
            });
          });
        }

        if (!actionable) { return; }

        function act(action, btn) {
          var commentEl = el.querySelector('#ap-comment');
          var field = el.querySelector('#ap-comment-field');
          var comment = commentEl.value.trim();
          if (action === 'reject' && comment.length < 4) {
            field.classList.add('invalid');
            field.querySelector('.field-error').innerHTML = UI.icon('alertCircle') + '<span>驳回必须填写至少 4 个字的原因说明</span>';
            commentEl.focus();
            UI.toast('请填写驳回原因', 'error', '无法驳回');
            return;
          }
          field.classList.remove('invalid');
          UI.withLoading(btn, async function () {
            await API.actApproval(id, action, comment);
            UI.toast(action === 'approve' ? '已同意：' + a.code : '已驳回：' + a.code, action === 'approve' ? 'success' : 'info');
            api.close();
            afterAction();
            if (onChange) { onChange(a); }
          });
        }
        el.querySelector('#ap-approve').addEventListener('click', function (ev) { act('approve', ev.currentTarget); });
        el.querySelector('#ap-reject').addEventListener('click', function (ev) { act('reject', ev.currentTarget); });
      }
    });
    return modal;
  }

  /* ---------------- round21：审批规则配置模态（APR-002 / APR-005，仅 PMO） ---------------- */
  var FIELD_META = {
    amount: { label: '单笔金额' },
    hours: { label: '周工时' },
    delayDays: { label: '延期天数' },
    always: { label: '无条件' }
  };
  var OP_SYM = { '>=': '≥', '<=': '≤', '>': '>', '<': '<', '=': '=' };
  function formatCondValue(field, v) {
    if (field === 'amount') { return '¥' + Number(v).toLocaleString(); }
    return v + (field === 'hours' ? 'h' : field === 'delayDays' ? ' 天' : '');
  }
  function conditionLabel(c) {
    if (!c) { return ''; }
    if (c.field === 'always') { return c.label || '所有此类单据'; }
    return (FIELD_META[c.field] ? FIELD_META[c.field].label : c.field) + ' ' +
      (OP_SYM[c.op] || c.op) + ' ' + formatCondValue(c.field, c.value);
  }

  function ruleCardHtml(r) {
    var typeTags = r.types.map(function (t) {
      var mm = TYPE_META[t] || { label: t };
      return '<span class="tag tag-outline ap-rule-type">' + mm.label + '</span>';
    }).join('');
    var nodesView = r.nodes.map(function (n, i) {
      return '<div class="ap-rule-node"><span class="ap-rn-index num">' + (i + 1) + '</span>' +
        '<div class="grow"><div class="ap-rn-name">' + UI.esc(n.name) + ' ' + modeTag(n.mode) + '</div>' +
        '<div class="ap-rn-users">' + n.approverIds.map(function (uid2) {
          return '<span class="ap-fn-person">' + UI.avatar(uid2, 20) + UI.esc(DB.user(uid2).name) + '</span>';
        }).join('') + '</div></div></div>';
    }).join('');
    var opOptions = ['>=', '>', '<', '<=', '='].map(function (op) {
      return '<option value="' + op + '"' + (r.condition.op === op ? ' selected' : '') + '>' + (OP_SYM[op] || op) + '</option>';
    }).join('');
    var nodeEditors = r.nodes.map(function (n, i) {
      var modeOpts = ['single', 'any', 'all'].map(function (mo) {
        return '<option value="' + mo + '"' + (n.mode === mo ? ' selected' : '') + '>' + MODE_META[mo].label + '</option>';
      }).join('');
      var checks = DB.users.map(function (u) {
        var ck = n.approverIds.indexOf(u.id) >= 0 ? ' checked' : '';
        return '<label class="ap-check-chip"><input type="checkbox" name="nodeApprover_' + i + '" value="' + u.id + '"' + ck + '><span>' + UI.avatar(u.id, 18) + UI.esc(u.name) + '</span></label>';
      }).join('');
      return '<div class="ap-rne-node">' +
        '<div class="ap-rne-row"><input class="input" name="nodeName_' + i + '" value="' + UI.esc(n.name) + '" placeholder="节点名称" />' +
        '<select class="select" name="nodeMode_' + i + '">' + modeOpts + '</select></div>' +
        '<div class="ap-rne-checks">' + checks + '</div></div>';
    }).join('');
    return '<div class="ap-rule-card' + (r.enabled ? '' : ' is-off') + '" data-rule-id="' + r.id + '">' +
      '<div class="ap-rule-head"><div class="ap-rule-title"><span class="ap-rule-code mono">' + r.code + '</span><strong>' + UI.esc(r.name) + '</strong>' + typeTags + '</div>' +
        '<label class="switch"><input type="checkbox" data-rule-toggle' + (r.enabled ? ' checked' : '') + '><span class="switch-track"></span><span class="tiny muted ap-switch-text">' + (r.enabled ? '已启用' : '已停用') + '</span></label></div>' +
      '<div class="ap-rule-cond">' + UI.icon('filter') + '<span>触发条件：<strong>' + UI.esc(r.condition.label) + '</strong></span></div>' +
      '<div class="ap-rule-nodes">' + nodesView + '</div>' +
      '<div class="ap-rule-desc tiny muted">' + UI.icon('info') + '<span>' + UI.esc(r.description || '') + '</span></div>' +
      '<div class="ap-rule-foot"><button class="btn btn-sm" data-rule-edit>' + UI.icon('settings') + '编辑阈值与节点</button></div>' +
      '<div class="ap-rule-editor" hidden>' +
        (r.condition.field !== 'always'
          ? '<div class="ap-rne-cond"><label class="field-label">条件阈值（' + UI.esc(FIELD_META[r.condition.field] ? FIELD_META[r.condition.field].label : r.condition.field) + '）</label>' +
            '<div class="ap-rne-cond-row"><select class="select" name="condOp" style="width:84px">' + opOptions + '</select>' +
            '<input class="input" type="number" name="condValue" value="' + r.condition.value + '" step="any" style="width:160px" /></div></div>'
          : '<div class="ap-rne-cond tiny muted">该规则对所有此类单据生效，无条件阈值。</div>') +
        '<label class="field-label">审批节点与审批方式</label>' + nodeEditors +
        '<div class="ap-rne-actions"><button class="btn btn-sm" data-rule-cancel>取消</button><button class="btn btn-sm btn-primary" data-rule-save>' + UI.icon('check') + '保存规则</button></div>' +
      '</div>' +
    '</div>';
  }

  function bindRuleCards(host) {
    host.querySelectorAll('.ap-rule-card').forEach(function (card) {
      var id = card.getAttribute('data-rule-id');
      var r = DB.approvalRules.filter(function (x) { return x.id === id; })[0];
      var toggle = card.querySelector('[data-rule-toggle]');
      var switchText = card.querySelector('.ap-switch-text');
      toggle.addEventListener('change', function () {
        var want = toggle.checked;
        UI.withLoading(toggle, async function () {
          try {
            await API.updateApprovalRule(id, { enabled: want });
            card.classList.toggle('is-off', !want);
            if (switchText) { switchText.textContent = want ? '已启用' : '已停用'; }
            UI.toast((want ? '已启用规则 ' : '已停用规则 ') + r.code, 'success');
          } catch (e) {
            toggle.checked = !want;
            UI.toast(e.message, 'error', '操作失败');
          }
        });
      });
      var editor = card.querySelector('.ap-rule-editor');
      card.querySelector('[data-rule-edit]').addEventListener('click', function () {
        editor.hidden = false;
        try { editor.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
      });
      card.querySelector('[data-rule-cancel]').addEventListener('click', function () { editor.hidden = true; });
      card.querySelector('[data-rule-save]').addEventListener('click', function (ev) {
        var btn = ev.currentTarget;
        UI.withLoading(btn, async function () {
          try {
            var patch = { nodes: [] };
            if (r.condition.field !== 'always') {
              var op = editor.querySelector('[name="condOp"]').value;
              var raw = editor.querySelector('[name="condValue"]').value;
              var value = Number(raw);
              if (raw === '' || isNaN(value)) { throw new Error('请输入合法的条件阈值'); }
              patch.condition = { op: op, value: value, label: conditionLabel({ field: r.condition.field, op: op, value: value }) };
            }
            for (var i = 0; i < r.nodes.length; i++) {
              var nameEl = editor.querySelector('[name="nodeName_' + i + '"]');
              var modeEl = editor.querySelector('[name="nodeMode_' + i + '"]');
              var boxes = Array.prototype.slice.call(editor.querySelectorAll('[name="nodeApprover_' + i + '"]:checked'));
              var ids = boxes.map(function (cb) { return cb.value; });
              if (!nameEl.value.trim()) { throw new Error('第 ' + (i + 1) + ' 个节点名称不能为空'); }
              if (!ids.length) { throw new Error('第 ' + (i + 1) + ' 个节点至少选择一名审批人'); }
              patch.nodes.push({ name: nameEl.value.trim(), mode: modeEl.value, approverIds: ids });
            }
            await API.updateApprovalRule(id, patch);
            UI.toast('规则 ' + r.code + ' 已更新，新提交的审批将按新规则路由', 'success', '保存成功');
            var rules = await API.listApprovalRules();
            host.innerHTML = rules.map(ruleCardHtml).join('');
            UI.fillIcons(host);
            bindRuleCards(host);
          } catch (e) {
            UI.toast(e.message || '保存失败', 'error', '无法保存规则');
          }
        });
      });
    });
  }

  function openRulesModal() {
    var modal = UI.openModal({
      title: '审批流与条件路由规则', icon: 'route', width: 'wide',
      subtitle: 'APR-002 单人 / 会签 / 或签节点配置 · APR-005 按金额、工时等条件自动路由（演示数据即时生效）',
      body: '<div id="ap-rules-host"><div class="ap-rules-loading">' + UI.tableSkeleton(4, 3) + '</div></div>',
      footer: '<button class="btn btn-primary" data-close>完成</button>',
      onMount: function (el) {
        var host = el.querySelector('#ap-rules-host');
        API.listApprovalRules().then(function (rules) {
          host.innerHTML = rules.map(ruleCardHtml).join('');
          UI.fillIcons(host);
          bindRuleCards(host);
        });
      }
    });
    return modal;
  }

  /* ---------------- round21：审批委托 / 代理模态（APR-006） ---------------- */
  function delegationCardHtml(d) {
    var stMap = {
      active: ['tag-green tag-dot', '生效中'],
      pending: ['tag-blue tag-dot', '待生效'],
      expired: ['', '已过期'],
      revoked: ['tag-red tag-dot', '已停用']
    };
    var st = stMap[d.liveStatus] || stMap.expired;
    var canRevoke = (d.liveStatus === 'active' || d.liveStatus === 'pending') && (d.delegatorId === Auth.uid() || Auth.canManageApprovalConfig());
    return '<div class="ap-dg-card is-' + d.liveStatus + '">' +
      '<div class="ap-dg-top"><div class="ap-dg-people">' +
        '<span class="ap-dg-person">' + UI.avatar(d.delegatorId, 34) + '<span class="ap-dg-person-text"><strong>' + UI.esc(DB.user(d.delegatorId).name) + '</strong><span class="tiny muted">' + UI.esc(DB.user(d.delegatorId).roleLabel) + ' · 委托人</span></span></span>' +
        '<span class="ap-dg-arrow">' + UI.icon('arrowRight') + '</span>' +
        '<span class="ap-dg-person">' + UI.avatar(d.delegateId, 34) + '<span class="ap-dg-person-text"><strong>' + UI.esc(DB.user(d.delegateId).name) + '</strong><span class="tiny muted">' + UI.esc(DB.user(d.delegateId).roleLabel) + ' · 代理人</span></span></span>' +
      '</div><span class="tag ' + st[0] + '">' + st[1] + '</span></div>' +
      '<div class="ap-dg-range mono">' + UI.icon('calendar') + UI.esc(d.startDate) + ' ~ ' + UI.esc(d.endDate) + '</div>' +
      '<div class="ap-dg-reason">' + UI.icon('comment') + '<span>' + UI.esc(d.reason) + '</span></div>' +
      '<div class="ap-dg-foot"><span class="tiny muted">创建于 ' + UI.esc(d.createdAt) + (d.revokedAt ? ' · 停用 ' + UI.esc(d.revokedAt) : '') + '</span>' +
        (canRevoke ? '<button class="btn btn-sm ap-btn-ghost-danger" data-dg-revoke="' + d.id + '">' + UI.icon('xCircle') + '停用委托</button>' : '') +
      '</div></div>';
  }

  function openDelegationsModal() {
    var canManage = Auth.canManageApprovalConfig();
    function userOptions(selectedId) {
      return DB.users.map(function (u) {
        return '<option value="' + u.id + '"' + (selectedId === u.id ? ' selected' : '') + '>' + UI.esc(u.name) + ' · ' + UI.esc(u.roleLabel) + '</option>';
      }).join('');
    }
    /* 默认有效期与应用数据日期对齐（演示时钟 DB.meta.today），结束日 +7 天 */
    var todayIso = (DB.meta && DB.meta.today) || '2026-12-24';
    function addDaysIso(iso, n) {
      var d = new Date(iso + 'T00:00:00');
      d.setDate(d.getDate() + n);
      function p2(x) { return String(x).length < 2 ? '0' + x : String(x); }
      return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
    }
    var defaultEnd = addDaysIso(todayIso, 7);
    var defaultDelegate = Auth.uid() === 'u09' ? 'u08' : 'u09';
    var modal = UI.openModal({
      title: '审批委托 / 代理', icon: 'users', width: 'wide',
      subtitle: 'APR-006 委托代理人与有效期；代理期间待办进入代理人审批中心，处理记录同时保留实际代理人与原审批人',
      body:
        '<div class="ap-dg-layout">' +
          '<form class="ap-dg-form" id="ap-dg-form">' +
            '<div class="ap-dg-form-title">' + UI.icon('userPlus') + '新建委托</div>' +
            (canManage
              ? UI.field('委托人（PMO 可代他人配置）', '<select class="select" name="delegatorId" id="ap-dg-delegator">' + userOptions(Auth.uid()) + '</select>', { required: true })
              : '<input type="hidden" name="delegatorId" value="' + Auth.uid() + '">') +
            UI.field('代理人', '<select class="select" name="delegateId" id="ap-dg-delegate">' + userOptions(defaultDelegate) + '</select>', { required: true, hint: '代理人不能与委托人为同一人' }) +
            '<div class="form-grid">' +
              UI.field('开始日期', '<input class="input" type="date" name="startDate" value="' + todayIso + '" />', { required: true }) +
              UI.field('结束日期', '<input class="input" type="date" name="endDate" value="' + defaultEnd + '" />', { required: true }) +
            '</div>' +
            UI.field('委托事由', '<textarea class="textarea" name="reason" maxlength="120" placeholder="例如：年末客户现场支持，期间团队审批委托代理"></textarea>') +
            '<button type="button" class="btn btn-primary" id="ap-dg-submit" style="width:100%;justify-content:center">' + UI.icon('check') + '创建委托</button>' +
          '</form>' +
          '<div class="ap-dg-list-col"><div class="ap-dg-list-head"><strong>委托记录</strong><span class="tiny muted">按开始日期倒序 · 演示今天 ' + DB.meta.today + '</span></div>' +
            '<div class="ap-dg-list" id="ap-dg-list">' + UI.tableSkeleton(2, 3) + '</div></div>' +
        '</div>',
      footer: '<button class="btn btn-primary" data-close>完成</button>',
      onMount: function (el) {
        var listEl = el.querySelector('#ap-dg-list');
        async function reload() {
          var list = await API.listDelegations();
          listEl.innerHTML = list.length ? list.map(delegationCardHtml).join('') : UI.empty('users', '暂无委托记录', '');
          UI.fillIcons(listEl);
          listEl.querySelectorAll('[data-dg-revoke]').forEach(function (b) {
            b.addEventListener('click', function () {
              var id = b.getAttribute('data-dg-revoke');
              UI.confirm({
                title: '停用该委托？', icon: 'users', danger: true, confirmText: '确认停用',
                message: '停用后，代理人将不再收到该委托人的新增审批待办；已产生的代理审批记录仍会保留并可在审计日志追溯。'
              }).then(function (ok) {
                if (!ok) { return; }
                UI.withLoading(b, async function () {
                  await API.revokeDelegation(id);
                  UI.toast('委托已停用，代理人待办与角标已同步更新', 'success');
                  await reload();
                  if (global.PM_APP && PM_APP.refreshBadges) { PM_APP.refreshBadges(); }
                  paintStats();
                });
              });
            });
          });
        }
        reload();
        var delegatorSel = el.querySelector('#ap-dg-delegator');
        var delegateSel = el.querySelector('#ap-dg-delegate');
        if (delegatorSel && delegateSel) {
          delegatorSel.addEventListener('change', function () {
            if (delegateSel.value === delegatorSel.value) {
              var first = DB.users.filter(function (u) { return u.id !== delegatorSel.value; })[0];
              delegateSel.value = first.id;
            }
          });
        }
        var form = el.querySelector('#ap-dg-form');
        el.querySelector('#ap-dg-submit').addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          UI.clearErrors(form);
          var data = UI.validate(form, {
            delegateId: [{ required: true, msg: '请选择代理人' }],
            startDate: [{ required: true, msg: '请选择开始日期' }],
            endDate: [{ required: true, msg: '请选择结束日期' }]
          });
          if (!data) { return; }
          UI.withLoading(btn, async function () {
            try {
              await API.saveDelegation(data);
              UI.toast('委托已创建，代理人审批中心将出现对应待办', 'success', '创建成功');
              var reasonEl = form.querySelector('[name="reason"]');
              if (reasonEl) { reasonEl.value = ''; }
              await reload();
              if (global.PM_APP && PM_APP.refreshBadges) { PM_APP.refreshBadges(); }
              paintStats();
            } catch (e) {
              UI.toast(e.message || '创建失败', 'error', '无法创建委托');
            }
          });
        });
      }
    });
    return modal;
  }

  /* ---------------- round22（APR-008）审批记录筛选导出：UTF-8 BOM CSV ---------------- */
  var EXPORT_STATUS_LABEL = { pending: '审批中', approved: '已同意', rejected: '已驳回', returned: '退回修改', withdrawn: '已撤回' };

  function csvCell(v) {
    return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  }
  /* 金额 / 工时保持裸数值，确保 Excel 识别为数字列；空值留空 */
  function csvNum(v) { return (v == null || v === '') ? '' : String(v); }

  function buildApprovalCsv(rows) {
    var headers = ['审批编号', '审批类型', '审批标题', '申请人', '申请人部门', '审批人', '实际代理人', '状态',
      '金额(元)', '工时(小时)', '关联项目', '提交时间', '处理/退回时间', '撤回时间', '催办次数', '最近催办时间', '审批/退回意见'];
    var lines = [headers.map(csvCell).join(',')];
    rows.forEach(function (a) {
      var ap = DB.user(a.applicantId) || {};
      var au = DB.user(a.approverId) || {};
      var ac = a.actedBy ? (DB.user(a.actedBy) || {}) : {};
      var proj = a.relatedProjectId ? DB.project(a.relatedProjectId) : null;
      lines.push([
        csvCell(a.code), csvCell(typeMeta(a.type).label), csvCell(a.title),
        csvCell(ap.name), csvCell(ap.department), csvCell(au.name), csvCell(ac.name),
        csvCell(EXPORT_STATUS_LABEL[a.status] || a.status),
        csvNum(a.amount), csvNum(a.hours),
        csvCell(proj ? proj.code + ' ' + proj.name : ''),
        csvCell(a.submittedAt), csvCell(a.handledAt), csvCell(a.withdrawnAt),
        csvNum(a.urgeCount || 0), csvCell(a.lastUrgeAt),
        csvCell(a.comment || a.returnReason || '')
      ].join(','));
    });
    /* ﻿ 为 UTF-8 BOM（U+FEFF 显式转义），保证 Excel 双击打开中文不乱码；行分隔使用 CRLF */
    return '﻿' + lines.join('\r\n');
  }

  function downloadTextFile(fileName, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    setTimeout(function () {
      try { link.remove(); } catch (e) {}
      try { URL.revokeObjectURL(url); } catch (e) {}
    }, 600);
    return { url: url, link: link, blob: blob };
  }

  function openExportModal() {
    var canAll = Auth.canManageApprovalConfig();
    var todayIso = (DB.meta && DB.meta.today) || '2026-12-24';
    var typeOptions = '<option value="">全部类型</option>' + Object.keys(TYPE_META).map(function (k) {
      return '<option value="' + k + '">' + TYPE_META[k].label + '</option>';
    }).join('');
    var statusOptions = '<option value="">全部状态</option>' + ['pending', 'approved', 'rejected', 'returned', 'withdrawn'].map(function (s) {
      return '<option value="' + s + '">' + EXPORT_STATUS_LABEL[s] + '</option>';
    }).join('');
    var projectOptions = '<option value="">全部项目</option>' + DB.projects.map(function (p) {
      return '<option value="' + p.id + '">' + UI.esc(p.code) + ' · ' + UI.esc(p.name) + '</option>';
    }).join('');
    var userOptionsAll = '<option value="">全部人员</option>' + DB.users.map(function (u) {
      return '<option value="' + u.id + '">' + UI.esc(u.name) + ' · ' + UI.esc(u.roleLabel || u.department || '') + '</option>';
    }).join('');

    var modal = UI.openModal({
      title: '导出审批台账', icon: 'download', width: 'wide',
      subtitle: 'APR-008 按类型 / 项目 / 申请人 / 审批人 / 时间 / 状态筛选；导出带 UTF-8 BOM 的 CSV，可直接用 Excel 打开',
      body:
        '<div class="ap-export-scope">' + UI.icon('shield') + '<span>' +
          (canAll
            ? '当前为 PMO / 管理员视角：可导出全部 <strong>' + DB.approvals.length + '</strong> 条审批记录（含撤回 / 退回留痕列）。'
            : '当前为普通成员视角：仅可导出与<strong>本人发起 / 审批 / 代理 / 实际处理</strong>相关的记录，不能导出他人审批。') +
        '</span></div>' +
        '<div class="ap-export-grid">' +
          UI.field('审批类型', '<select class="select" data-f="type">' + typeOptions + '</select>') +
          UI.field('审批状态', '<select class="select" data-f="status">' + statusOptions + '</select>') +
          UI.field('关联项目', '<select class="select" data-f="projectId">' + projectOptions + '</select>') +
          UI.field('申请人', '<select class="select" data-f="applicantId">' + userOptionsAll + '</select>') +
          UI.field('审批人', '<select class="select" data-f="approverId">' + userOptionsAll + '</select>') +
          UI.field('提交日期起', '<input class="input" type="date" data-f="dateFrom" max="' + todayIso + '" />') +
          UI.field('提交日期止', '<input class="input" type="date" data-f="dateTo" max="' + todayIso + '" />') +
        '</div>' +
        '<div class="ap-export-count" id="ap-export-count"></div>',
      footer:
        '<span class="tiny muted grow ap-export-hint">CSV 共 17 列：编号 / 类型 / 人员 / 金额工时 / 项目 / 时间 / 意见等</span>' +
        '<button class="btn" data-close>取消</button>' +
        '<button class="btn btn-primary" id="ap-export-download">' + UI.icon('download') + '导出 CSV</button>',
      onMount: function (el, api) {
        var countEl = el.querySelector('#ap-export-count');
        var downloadBtn = el.querySelector('#ap-export-download');
        function collectFilters() {
          var f = {};
          el.querySelectorAll('[data-f]').forEach(function (input) {
            f[input.getAttribute('data-f')] = input.value || '';
          });
          return f;
        }
        function refreshCount() {
          var rows = API.queryApprovalsForExport(collectFilters());
          countEl.innerHTML = UI.icon('fileText') + '<span>符合当前筛选条件的审批共 <strong class="ap-export-num">' + rows.length + '</strong> 条' +
            (rows.length ? '，点击右下角「导出 CSV」下载' : '，请调整筛选条件') + '</span>';
          downloadBtn.disabled = rows.length === 0;
          return rows;
        }
        el.querySelectorAll('[data-f]').forEach(function (input) {
          input.addEventListener('change', refreshCount);
        });
        refreshCount();
        downloadBtn.addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          var rows = refreshCount();
          if (!rows.length) { UI.toast('当前筛选条件下没有可导出的记录', 'error', '无法导出'); return; }
          UI.withLoading(btn, async function () {
            var f = collectFilters();
            var stamp = String(DB.meta.today || todayIso).replace(/-/g, '');
            var fileName = '审批台账_APR-LEDGER_' + stamp + '.csv';
            var csv = buildApprovalCsv(rows);
            downloadTextFile(fileName, csv, 'text/csv;charset=utf-8');
            await API.recordApprovalExport(f, rows.length, fileName);
            UI.toast('已导出 ' + fileName + '（' + rows.length + ' 条 · UTF-8 BOM，Excel 可直接打开）', 'success', '导出成功');
            api.close();
          });
        });
      }
    });
    return modal;
  }

  global.PM_VIEWS.approvals = {
    title: '审批中心',
    openApproval: openApproval,
    openExportModal: openExportModal,
    render: async function (root) {
      ctx = { root: root, active: 'pending' };
      loaded = { pending: false, initiated: false, processed: false };
      root.innerHTML =
        UI.pageHead({
          icon: 'check-check', title: '审批中心',
          sub: '工时、费用、延期、验收与基线变更统一治理；条件路由、委托代理与 SLA 催办闭环',
          actions:
            '<button class="btn" id="ap-delegations">' + UI.icon('users') + '委托代理</button>' +
            (Auth.canManageApprovalConfig() ? '<button class="btn" id="ap-rules">' + UI.icon('route') + '审批规则</button>' : '') +
            '<button class="btn" id="ap-export">' + UI.icon('download') + '导出审批台账</button>'
        }) +
        '<div class="grid grid-4" style="margin-bottom:14px" id="ap-kpis"></div>' +
        '<div class="ap-sla-strip" id="ap-sla"></div>' +
        '<div class="tabs" id="ap-tabs">' +
          '<button class="tab-btn active" data-atab="pending">' + UI.icon('bell') + '待我审批<span class="tab-count">6</span></button>' +
          '<button class="tab-btn" data-atab="initiated">' + UI.icon('send') + '我发起的<span class="tab-count">3</span></button>' +
          '<button class="tab-btn" data-atab="processed">' + UI.icon('history') + '已处理<span class="tab-count">4</span></button>' +
        '</div>' +
        ['pending', 'initiated', 'processed'].map(function (t) {
          return '<div data-ap-panel="' + t + '" style="' + (t === 'pending' ? '' : 'display:none') + '"><div class="ap-list"></div></div>';
        }).join('');
      UI.fillIcons(root);

      /* KPI 与 SLA 效能条 */
      paintKpis();
      paintStats();

      root.querySelector('#ap-delegations').addEventListener('click', function () { openDelegationsModal(); });
      var rulesBtn = root.querySelector('#ap-rules');
      if (rulesBtn) { rulesBtn.addEventListener('click', function () { openRulesModal(); }); }

      root.querySelectorAll('[data-atab]').forEach(function (b) {
        b.addEventListener('click', function () {
          var tab = b.getAttribute('data-atab');
          ctx.active = tab;
          root.querySelectorAll('[data-atab]').forEach(function (x) { x.classList.toggle('active', x === b); });
          root.querySelectorAll('[data-ap-panel]').forEach(function (p) {
            p.style.display = p.getAttribute('data-ap-panel') === tab ? '' : 'none';
          });
          if (!loaded[tab]) { paintTab(tab); }
        });
      });
      root.querySelector('#ap-export').addEventListener('click', function () {
        /* round22（APR-008）：打开真实筛选 + UTF-8 BOM CSV 导出弹窗 */
        openExportModal();
      });

      paintTab('pending');
      updateCounts();
    },
    onDataChanged: function () { if (ctx && ctx.root && document.body.contains(ctx.root)) { paintKpis(); paintStats(); paintTab(ctx.active); updateCounts(); } }
  };
})(window);
