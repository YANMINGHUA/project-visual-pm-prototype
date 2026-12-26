/* =====================================================================
 * views-cost.js — #/cost 成本与预算（PRD v0.9 §8.8 / COST-001~009）
 * 预算总览 KPI / 项目成本看板 / 费率缺失提示 / 费用台账与审批联动 /
 * 登记费用弹窗 / 预算设置弹窗 / 字段级权限无权限态。
 * 所有金额口径来自 api.js 成本引擎，本视图只负责渲染与交互。
 * ===================================================================== */
(function (global) {
  'use strict';

  var UI = global.PM_UI, API = global.PM_API, DB = global.PM_DB, Auth = global.PM_AUTH;
  global.PM_VIEWS = global.PM_VIEWS || {};

  var ctx = null;
  var seq = 0;
  var kwTimer = 0;

  var PERIODS = [
    { key: 'all', label: '全周期', icon: 'layers' },
    { key: 'month', label: '本月', icon: 'calendarDays' },
    { key: 'quarter', label: '本季', icon: 'calendarRange' },
    { key: 'year', label: '年度', icon: 'chart' }
  ];

  var LEVEL_META = {
    over: { label: '超支', tag: 'tag-red' },
    warn: { label: '预警', tag: 'tag-amber' },
    ok: { label: '受控', tag: 'tag-green' }
  };

  var EXP_STATUS = {
    pending: { label: '待审批', tag: 'tag-amber tag-dot' },
    approved: { label: '已入账', tag: 'tag-green tag-dot' },
    rejected: { label: '已驳回', tag: 'tag-red tag-dot' },
    returned: { label: '退回修改', tag: 'tag-blue tag-dot' },
    withdrawn: { label: '审批撤回', tag: 'tag-neutral' },
    draft: { label: '草稿', tag: 'tag-neutral' }
  };

  var TYPE_TAG = {
    travel: 'tag-blue', procure: 'tag-violet', outsource: 'tag-amber',
    material: 'tag-green', service: 'tag-blue', other: 'tag-neutral'
  };

  /* ---------------- 小工具 ---------------- */
  function typeLabel(t) { return (API.costTypes()[t]) || '其他费用'; }

  function money(v) { return UI.money0(v); }

  function signedVariance(v) {
    if (v > 0) { return '<span class="cost-pos">+' + money(v) + '</span>'; }
    if (v < 0) { return '<span class="cost-neg">-' + money(Math.abs(v)) + '</span>'; }
    return '<span class="cost-muted">¥0</span>';
  }

  function levelTag(level) {
    var m = LEVEL_META[level] || LEVEL_META.ok;
    return '<span class="tag ' + m.tag + '">' + m.label + '</span>';
  }

  function costBar(pct, level, threshold) {
    var w = Math.max(0, Math.min(100, pct));
    var tick = (threshold != null)
      ? '<span class="cost-bar-tick" style="left:' + Math.max(0, Math.min(100, threshold)) + '%" title="预警阈值 ' + threshold + '%"></span>'
      : '';
    return '<div class="cost-bar" title="预算消耗率 ' + pct + '%（预警阈值 ' + (threshold != null ? threshold : '—') + '%）">' +
      '<div class="cost-bar-fill lv-' + level + '" style="width:' + w + '%"></div>' + tick + '</div>';
  }

  function projectName(pid) {
    var p = DB.project(pid);
    return p ? p.name : pid;
  }

  function projectOptions(selected, withAll) {
    var ids = Auth.costProjectIds();
    var html = withAll ? '<option value="all">全部可见项目（' + ids.length + '）</option>' : '';
    html += ids.map(function (pid) {
      var p = DB.project(pid);
      return '<option value="' + pid + '"' + (pid === selected ? ' selected' : '') + '>' +
        UI.esc(p.code) + ' · ' + UI.esc(p.name) + '</option>';
    }).join('');
    return html;
  }

  /* ============================================================
   * 一、页面骨架
   * ============================================================ */
  function shellHtml() {
    var canManage = Auth.canManageCost();
    return UI.pageHead({
      icon: 'coin', title: '成本与预算',
      sub: '预算拆分 · 计划 / 实际人工 · 费用台账 · 预警与审批入账闭环 · 数据截至 2026-12-24',
      actions:
        '<button class="btn" id="cost-export">' + UI.icon('download') + '导出对账台账</button>' +
        (canManage ? '<button class="btn" id="cost-budget">' + UI.icon('sliders') + '预算设置</button>' : '') +
        '<button class="btn btn-primary" id="cost-create">' + UI.icon('plus') + '登记费用</button>'
    }) +

    '<div class="filter-bar cost-toolbar">' +
      '<div class="segmented" id="cost-period" role="tablist" aria-label="成本统计期间">' +
        PERIODS.map(function (p, i) {
          return '<button type="button" data-period="' + p.key + '"' + (i === 0 ? ' class="active"' : '') + '>' +
            UI.icon(p.icon) + p.label + '</button>';
        }).join('') +
      '</div>' +
      '<select class="select" id="cost-project" aria-label="按项目筛选">' + projectOptions('all', true) + '</select>' +
      '<div class="grow"></div>' +
      '<span class="tiny muted" id="cost-range-hint"></span>' +
    '</div>' +

    '<div id="cost-overview"></div>' +

    '<div class="card flush reveal cost-ledger-card" id="cost-ledger-card">' +
      '<div class="card-head cost-ledger-head">' +
        '<div class="card-title">' + UI.icon('receipt') + '费用台账' +
          '<span class="card-sub">费用单与审批中心联动，审批通过后自动入账</span></div>' +
        '<div class="cost-ledger-tools">' +
          '<select class="select input-sm" id="cost-f-type" aria-label="费用类型筛选">' +
            '<option value="all">全部类型</option>' +
            Object.keys(API.costTypes()).map(function (k) {
              return '<option value="' + k + '">' + API.costTypes()[k] + '</option>';
            }).join('') +
          '</select>' +
          '<select class="select input-sm" id="cost-f-status" aria-label="状态筛选">' +
            '<option value="all">全部状态</option>' +
            '<option value="pending">待审批</option>' +
            '<option value="approved">已入账</option>' +
            '<option value="rejected">已驳回</option>' +
            '<option value="draft">草稿</option>' +
          '</select>' +
          '<div class="cost-search">' + UI.icon('search') +
            '<input class="input input-sm" id="cost-f-kw" placeholder="搜索单号 / 事由 / 备注" maxlength="40" />' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div id="cost-ledger-body"></div>' +
    '</div>';
  }

  function noAccessHtml() {
    var u = Auth.user() || {};
    return UI.pageHead({
      icon: 'coin', title: '成本与预算',
      sub: 'PRD 8.8 成本管理 · 字段级权限（COST-007）'
    }) +
    '<div class="card card-pad cost-noaccess">' +
      UI.empty('lock', '暂无成本与预算查看权限',
        '成本金额、费率与预算执行数据仅对 PMO、财务及项目负责人开放。当前身份：' +
        (u.name || '当前用户') + '（' + (u.roleLabel || u.role || '项目成员') +
        '）。你仍可在「工时」中填报本人工时，或切换至 u09 韩观澜（PMO）/ u08 苏雨时（财务）/ u01 严知行（子项目 PM）体验完整成本闭环。',
        '<div class="cost-noaccess-actions">' +
          '<a class="btn btn-primary" href="#/timesheet">' + UI.icon('clock') + '前往工时填报</a>' +
          '<button class="btn" id="cost-switch-account" type="button">' + UI.icon('users') + '切换演示身份</button>' +
        '</div>') +
    '</div>';
  }

  /* ============================================================
   * 二、总览区（KPI + 执行总览/费率提示 + 成本看板）
   * ============================================================ */
  function kpiCard(k) {
    return '<div class="card kpi-card cost-kpi">' +
      '<div class="kpi-top"><span class="kpi-label">' + k.label + '</span>' +
        '<span class="kpi-ico ico-tone-' + k.tone + '">' + UI.icon(k.icon) + '</span></div>' +
      '<div class="kpi-value num cost-kpi-value">' + k.value +
        (k.unit ? '<span class="unit">' + k.unit + '</span>' : '') + '</div>' +
      '<div class="kpi-foot"><span class="ellipsis" title="' + UI.esc(k.sub || '') + '">' + (k.sub || '') + '</span></div>' +
    '</div>';
  }

  function overviewLoading() {
    return '<div class="card card-pad">' + UI.viewLoading('正在按统一口径归集预算、人工与费用…') + '</div>';
  }

  function overviewError(message) {
    return '<div class="card card-pad">' +
      UI.empty('alertCircle', '成本数据加载失败', message || '请稍后重试。',
        '<button class="btn btn-primary" id="cost-overview-retry" type="button">' + UI.icon('refresh') + '重新加载</button>') +
    '</div>';
  }

  function execAndUnratedHtml(ov) {
    var t = ov.totals;
    var pct = t.consumePct;
    var level = t.actualCost > t.budget ? 'over' : (pct >= 85 ? 'warn' : 'ok');
    var unrated = ov.unrated || [];

    var execCard =
      '<div class="card reveal cost-exec-card">' +
        '<div class="card-head"><div class="card-title">' + UI.icon('coin') + '预算执行总览</div>' +
          '<span class="tag tag-outline">' + UI.esc(ov.range.label) + '</span></div>' +
        '<div class="card-body">' +
          '<div class="cost-exec-nums">' +
            '<div class="cost-exec-item"><span class="cost-exec-l">实际成本</span>' +
              '<span class="cost-exec-v strong">' + money(t.actualCost) + '</span></div>' +
            '<div class="cost-exec-item"><span class="cost-exec-l">批复预算</span>' +
              '<span class="cost-exec-v">' + money(t.budget) + '</span></div>' +
            '<div class="cost-exec-item"><span class="cost-exec-l">预算偏差（结余为正）</span>' +
              '<span class="cost-exec-v">' + signedVariance(t.budgetVariance) + '</span></div>' +
            '<div class="cost-exec-pct lv-' + level + '">' + pct + '<small>%</small></div>' +
          '</div>' +
          costBar(pct, level, 85) +
          '<div class="cost-exec-foot">' +
            '<span>' + UI.icon('clock') + '实际人工 <b>' + money(t.actualLabor) + '</b> · ' + t.actualLaborHours + 'h</span>' +
            '<span>' + UI.icon('checkCircle') + '已批费用 <b class="cost-pos">' + money(t.approvedExpense) + '</b> · ' + t.approvedExpenseCount + ' 笔</span>' +
            '<span class="cost-pending-text">' + UI.icon('alertCircle') + '待批费用 <b>' + money(t.pendingExpense) + '</b> · ' + t.pendingExpenseCount + ' 笔（审批通过后入账）</span>' +
          '</div>' +
        '</div>' +
      '</div>';

    var unratedCard;
    if (!unrated.length) {
      unratedCard =
        '<div class="card reveal cost-rate-card is-ok">' +
          '<div class="card-head"><div class="card-title">' + UI.icon('shield') + '费率覆盖检查</div>' +
            '<span class="tag tag-green tag-dot">完整</span></div>' +
          '<div class="card-body"><div class="cost-rate-ok">' + UI.icon('checkCircle') +
            '<div><strong>全部在途任务负责人均有生效费率</strong>' +
            '<div class="tiny muted" style="margin-top:3px">计划人工与实际人工成本可完整归集，费率可在「系统管理 → 费率管理」维护。</div></div></div>' +
          '</div>' +
        '</div>';
    } else {
      unratedCard =
        '<div class="card reveal cost-rate-card is-warn">' +
          '<div class="card-head"><div class="card-title">' + UI.icon('alert') + '费率缺失提示</div>' +
            '<span class="tag tag-amber tag-dot">' + unrated.length + ' 项</span></div>' +
          '<div class="card-body cost-rate-list">' +
            unrated.map(function (u) {
              var p = DB.project(u.projectId);
              return '<div class="cost-rate-item">' + UI.avatar(u.ownerId, 26) +
                '<div class="grow minw0"><div class="ellipsis strong" title="' + UI.esc(u.title) + '">' + UI.esc(u.title) + '</div>' +
                '<div class="tiny muted ellipsis">' + UI.esc(p ? p.code : u.projectId) + ' · ' + UI.esc(u.ownerName) + ' · 预估 ' + u.hours + 'h</div></div>' +
                '<span class="tag tag-amber">缺费率</span></div>';
            }).join('') +
            '<div class="field-hint" style="margin-top:10px">缺少生效费率的任务不计入计划人工金额，可能导致预算预测偏低。</div>' +
          '</div>' +
        '</div>';
    }

    return '<div class="grid grid-2 cost-overview-row">' + execCard + unratedCard + '</div>';
  }

  function boardTableHtml(ov) {
    var rows = ov.rows;
    var canManage = ov.canManage;
    var head =
      '<tr>' +
        '<th>项目</th><th>负责人</th><th class="right">总预算</th>' +
        '<th class="right">人工 / 费用预算</th>' +
        '<th class="right">计划人工</th><th class="right">实际人工</th>' +
        '<th class="right">已批 / 待批费用</th><th class="right">实际成本</th>' +
        '<th class="right">预算偏差</th><th style="width:172px">消耗率 / 阈值</th>' +
        '<th>状态</th><th class="cost-col-actions">操作</th>' +
      '</tr>';

    var body = rows.map(function (r) {
      var pm = DB.user(r.pmId);
      var p = DB.project(r.projectId);
      var healthDot = p && p.health ? '<span class="health-dot h-' + p.health + '" title="项目健康度"></span>' : '';
      var expenseCell =
        '<div class="cost-cell-strong cost-pos">' + money(r.approvedExpense) +
          '<span class="cost-cell-count">' + r.approvedExpenseCount + ' 笔</span></div>' +
        (r.pendingExpense > 0
          ? '<div class="cost-cell-pending">待 ' + money(r.pendingExpense) + ' · ' + r.pendingExpenseCount + ' 笔</div>'
          : '<div class="cost-cell-zero">无待批</div>');
      var laborActualCell =
        '<div class="cost-cell-strong">' + money(r.actualLabor) + '</div>' +
        '<div class="cell-sub">' + r.actualLaborHours + 'h' +
          (r.actualLaborUnratedHours > 0 ? ' · <span class="cost-warn-text" title="部分工时缺少费率">含未计价 ' + r.actualLaborUnratedHours + 'h</span>' : '') +
        '</div>';
      var plannedCell =
        '<div class="cost-cell-strong">' + money(r.plannedLabor) + '</div>' +
        '<div class="cell-sub">' + r.plannedHours + 'h' +
          (r.plannedUnratedHours > 0 ? ' · <span class="cost-warn-text">缺费率 ' + r.plannedUnratedHours + 'h</span>' : '') +
        '</div>';
      return '<tr class="clickable cost-board-row" data-cost-pid="' + r.projectId + '" title="点击在下方台账中筛选该项目">' +
        '<td><div class="cell-primary">' + healthDot + UI.esc(r.name) + '</div>' +
          '<div class="cell-sub mono">' + UI.esc(r.code) + '</div></td>' +
        '<td><span class="row-flex">' + UI.avatar(r.pmId, 24) + '<span class="ellipsis">' + UI.esc(pm.name) + '</span></span></td>' +
        '<td class="right mono strong">' + money(r.budget) + '</td>' +
        '<td class="right"><div class="cost-split"><span>人 ' + money(r.laborBudget) + '</span>' +
          '<span>费 ' + money(r.expenseBudget) + '</span></div></td>' +
        '<td class="right mono">' + plannedCell + '</td>' +
        '<td class="right mono">' + laborActualCell + '</td>' +
        '<td class="right mono">' + expenseCell + '</td>' +
        '<td class="right mono strong">' + money(r.actualCost) + '</td>' +
        '<td class="right mono">' + signedVariance(r.variance) + '</td>' +
        '<td><div class="cost-consume">' + costBar(r.consumePct, r.level, r.threshold) +
          '<span class="cost-consume-text lv-' + r.level + '">' + r.consumePct + '% · 阈 ' + r.threshold + '%</span></div></td>' +
        '<td>' + levelTag(r.level) + '</td>' +
        '<td class="cost-col-actions"><div class="row-flex cost-row-actions">' +
          '<button type="button" class="btn btn-xs" data-cost-ledger="' + r.projectId + '">' + UI.icon('receipt') + '台账</button>' +
          (canManage ? '<button type="button" class="btn btn-xs btn-subtle" data-cost-cfg="' + r.projectId + '" title="预算拆分与预警阈值设置">' + UI.icon('sliders') + '</button>' : '') +
        '</div></td>' +
      '</tr>';
    }).join('');

    if (!rows.length) {
      body = '<tr><td colspan="12">' + UI.empty('inbox', '当前范围暂无成本数据', '调整期间或项目筛选条件后重试。') + '</td></tr>';
    }

    return '<div class="card flush reveal cost-board-card">' +
      '<div class="card-head"><div class="card-title">' + UI.icon('chart') + '项目成本看板' +
        '<span class="card-sub">实际成本 = 已审批工时人工成本 + 已入账费用；待批费用不计入</span></div>' +
        '<span class="tag tag-outline">' + rows.length + ' 个项目</span></div>' +
      '<div class="table-wrap"><table class="data-table cost-table"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' +
    '</div>';
  }

  function renderOverview(ov) {
    var root = ctx.root;
    var box = root.querySelector('#cost-overview');
    if (!box) { return; }
    var t = ov.totals;
    var kpis = [
      { label: '项目总预算', value: money(t.budget), icon: 'coin', tone: 'blue', sub: '覆盖 ' + ov.rows.length + ' 个可见项目' },
      { label: '实际成本', value: money(t.actualCost), icon: 'trendUp', tone: 'red', sub: '人工 ' + money(t.actualLabor) + ' + 费用 ' + money(t.approvedExpense) },
      { label: '计划人工成本', value: money(t.plannedLabor), icon: 'users', tone: 'violet', sub: t.plannedHours + ' 预估工时 × 费率' },
      { label: '实际人工成本', value: money(t.actualLabor), icon: 'clock', tone: 'green', sub: t.actualLaborHours + ' 已批工时按日计价' },
      { label: '已入账费用', value: money(t.approvedExpense), icon: 'checkCircle', tone: 'green', sub: t.approvedExpenseCount + ' 笔已审批费用' },
      { label: '待批费用', value: money(t.pendingExpense), icon: 'alertCircle', tone: 'amber', sub: t.pendingExpenseCount + ' 笔审批通过后入账' }
    ];

    box.innerHTML =
      '<div class="grid cost-kpi-grid">' + kpis.map(kpiCard).join('') + '</div>' +
      execAndUnratedHtml(ov) +
      boardTableHtml(ov);

    UI.fillIcons(box);
    box.querySelectorAll('.reveal').forEach(function (el, i) {
      el.style.animationDelay = Math.min(i, 8) * 45 + 'ms';
    });

    var retry = box.querySelector('#cost-overview-retry');
    if (retry) { retry.addEventListener('click', function () { refreshAll(); }); }

    var hint = root.querySelector('#cost-range-hint');
    if (hint) {
      hint.innerHTML = '<span class="status-dot" style="display:inline-block;background:var(--pine-500);margin-right:6px"></span>' +
        UI.esc(ov.range.label) + ' · 口径：已审批工时 + 已入账费用 · Mock 实时重算';
    }
  }

  /* ============================================================
   * 三、费用台账
   * ============================================================ */
  function ledgerLoadingHtml() {
    return '<div class="cost-ledger-loading">' + UI.viewLoading('正在加载费用台账…') + '</div>';
  }

  function ledgerRowHtml(e) {
    var st = EXP_STATUS[e.status] || EXP_STATUS.draft;
    var typeCls = TYPE_TAG[e.type] || 'tag-neutral';
    var p = DB.project(e.projectId);
    var task = e.taskId ? DB.task(e.taskId) : null;
    var applicant = DB.user(e.applicantId);
    var approval = e.approvalId ? DB.approvals.filter(function (a) { return a.id === e.approvalId; })[0] : null;
    var canHandle = !!(approval && approval.status === 'pending' && Auth.canHandleApproval(approval));

    var statusCell = '<span class="tag ' + st.tag + '">' + st.label + '</span>' +
      (e.handledAt ? '<div class="cell-sub">' + UI.esc(e.handledAt.slice(5, 16)) + '</div>'
        : (approval && approval.status === 'pending' ? '<div class="cell-sub">审批：' + UI.esc(DB.user(approval.approverId).name) + '</div>' : ''));

    var actionCell;
    if (e.status === 'pending' && canHandle) {
      actionCell = '<div class="row-flex cost-row-actions">' +
        '<button type="button" class="btn btn-xs btn-primary" data-exp-approve="' + e.id + '">' + UI.icon('check') + '同意</button>' +
        '<button type="button" class="btn btn-xs" data-exp-reject="' + e.id + '">' + UI.icon('x') + '驳回</button></div>';
    } else if (e.status === 'pending') {
      actionCell = '<span class="tiny muted">待 ' + UI.esc(DB.user(e.approverId || (approval && approval.approverId) || 'u09').name) + ' 审批</span>';
    } else if (e.status === 'draft') {
      actionCell = '<span class="tiny muted">草稿未提交</span>';
    } else {
      actionCell = '<span class="tiny muted">' + (e.approverId ? UI.esc(DB.user(e.approverId).name) : '') + '</span>';
    }

    return '<tr data-exp-id="' + e.id + '">' +
      '<td class="mono tiny">' + UI.esc(e.code) + '</td>' +
      '<td class="mono tiny" title="' + e.date + '">' + UI.dateShort(e.date) + '</td>' +
      '<td><span class="tag ' + typeCls + '">' + typeLabel(e.type) + '</span></td>' +
      '<td><div class="cell-primary ellipsis" style="max-width:150px">' + UI.esc(p ? p.name : e.projectId) + '</div>' +
        '<div class="cell-sub mono">' + UI.esc(e.projectId) + '</div></td>' +
      '<td class="tiny"><div class="ellipsis" style="max-width:130px" title="' + (task ? UI.esc(task.title) : '') + '">' +
        (task ? UI.esc(task.code || task.id) : '<span class="cost-muted">—</span>') + '</div></td>' +
      '<td><div class="cell-primary ellipsis" style="max-width:240px" title="' + UI.esc(e.title) + '">' + UI.esc(e.title) + '</div>' +
        (e.note ? '<div class="cell-sub ellipsis" style="max-width:240px" title="' + UI.esc(e.note) + '">' + UI.esc(e.note) + '</div>' : '') +
      '</td>' +
      '<td><span class="row-flex">' + UI.avatar(e.applicantId, 24) + '<span class="ellipsis">' + UI.esc(applicant.name) + '</span></span></td>' +
      '<td class="center mono">' + (e.invoiceCount ? e.invoiceCount + ' 张' : '<span class="cost-muted">—</span>') + '</td>' +
      '<td class="right mono strong cost-amount">' + UI.money(e.amount) + '</td>' +
      '<td>' + statusCell + '</td>' +
      '<td>' + actionCell + '</td>' +
    '</tr>';
  }

  function ledgerTableHtml(list) {
    if (!list.length) {
      return UI.empty('receipt', '没有符合条件的费用单', '放宽类型、状态或关键词筛选，或点击右上角「登记费用」发起一笔新费用。');
    }
    return '<div class="table-wrap"><table class="data-table cost-ledger-table"><thead><tr>' +
      '<th>费用单号</th><th>日期</th><th>类型</th><th>项目</th><th>关联任务</th><th>事由</th>' +
      '<th>申请人</th><th class="center">发票</th><th class="right">金额</th><th>状态</th><th>审批操作</th>' +
      '</tr></thead><tbody>' + list.map(ledgerRowHtml).join('') + '</tbody></table></div>';
  }

  async function refreshLedger() {
    if (!ctx) { return; }
    var body = ctx.root.querySelector('#cost-ledger-body');
    if (!body) { return; }
    body.innerHTML = ledgerLoadingHtml();
    var f = currentFilters();
    try {
      var list = await API.listExpenses(f);
      if (!ctx) { return; }
      body.innerHTML = ledgerTableHtml(list);
      UI.fillIcons(body);
    } catch (err) {
      body.innerHTML = UI.empty('alertCircle', '台账加载失败', err && err.message ? err.message : '请稍后重试。');
      UI.fillIcons(body);
    }
  }

  /* ============================================================
   * 四、登记费用弹窗
   * ============================================================ */
  function taskOptionsHtml(pid) {
    var tasks = pid ? DB.tasksOf(pid) : [];
    return '<option value="">不关联 WBS 任务</option>' + tasks.map(function (t) {
      var label = (t.code || t.id) + ' · ' + (t.title || '').slice(0, 26);
      return '<option value="' + t.id + '">' + UI.esc(label) + '</option>';
    }).join('');
  }

  function openCreateModal() {
    var ids = Auth.costProjectIds();
    var statePid = ctx && ctx.state.projectId;
    var initialPid = (statePid && statePid !== 'all' && ids.indexOf(statePid) >= 0)
      ? statePid : ids[0];
    var typeKeys = Object.keys(API.costTypes());

    var body =
      '<form id="cost-exp-form" novalidate>' +
        '<div class="form-grid">' +
          UI.field('归属项目',
            '<select class="select" name="projectId" id="cost-exp-project">' + projectOptions(initialPid, false) + '</select>',
            { required: true, icon: 'folders' }) +
          UI.field('费用类型',
            '<select class="select" name="type" id="cost-exp-type">' + typeKeys.map(function (k) {
              return '<option value="' + k + '">' + API.costTypes()[k] + '</option>';
            }).join('') + '</select>',
            { required: true, icon: 'receipt' }) +
          UI.field('关联 WBS 任务',
            '<select class="select" name="taskId" id="cost-exp-task">' + taskOptionsHtml(initialPid) + '</select>',
            { icon: 'wbs', hint: '可选，便于按任务归集项目成本' }) +
          UI.field('发生日期',
            '<input class="input" type="date" name="date" value="' + DB.meta.today + '" max="' + DB.meta.today + '" />',
            { required: true, icon: 'calendar' }) +
          UI.field('含税金额（元）',
            '<input class="input" type="number" name="amount" min="0.01" step="0.01" placeholder="0.00" />',
            { required: true, icon: 'coin' }) +
          UI.field('发票张数',
            '<input class="input" type="number" name="invoiceCount" min="0" step="1" value="0" />',
            { icon: 'paperclip' }) +
          UI.field('费用事由',
            '<input class="input" name="title" maxlength="60" placeholder="例如：客户现场差旅 / 云资源采购" />',
            { required: true, cls: 'span-2', icon: 'edit' }) +
          UI.field('备注',
            '<textarea class="input textarea" name="note" rows="3" maxlength="200" placeholder="费用说明、比价或验收信息（可选）"></textarea>',
            { cls: 'span-2' }) +
        '</div>' +
        '<div class="field-hint">提交后将自动生成费用单与费用审批单，审批通过后金额才会计入项目实际成本。</div>' +
      '</form>';

    UI.openModal({
      title: '登记费用', icon: 'plus',
      body: body,
      footer: '<button class="btn" data-close>取消</button>' +
        '<button class="btn btn-primary" id="cost-exp-submit">' + UI.icon('send') + '提交审批</button>',
      onMount: function (el, api) {
        var projSel = el.querySelector('#cost-exp-project');
        var taskSel = el.querySelector('#cost-exp-task');
        projSel.addEventListener('change', function () {
          taskSel.innerHTML = taskOptionsHtml(projSel.value);
        });

        el.querySelector('#cost-exp-submit').addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          var form = el.querySelector('#cost-exp-form');
          var data = UI.validate(form, {
            projectId: [{ required: true, msg: '请选择归属项目' }],
            type: [{ required: true, msg: '请选择费用类型' }],
            date: [{ required: true, msg: '请选择发生日期' }],
            amount: [
              { required: true, msg: '请填写金额' },
              { test: function (v) { return Number(v) > 0; }, msg: '金额必须大于 0' }
            ],
            title: [{ required: true, msg: '请填写费用事由' }, { minLen: 4, msg: '事由至少 4 个字' }]
          });
          if (!data) { UI.toast('请修正表单中的错误', 'error', '校验未通过'); return; }

          UI.withLoading(btn, async function () {
            try {
              var res = await API.createExpense(data);
              UI.toast('费用单 ' + res.expense.code + ' 已提交，审批单 ' + res.approval.code + ' 已生成', 'success', '登记成功');
              api.close();
              if (ctx) {
                ctx.state.fStatus = 'pending';
                var stSel = ctx.root.querySelector('#cost-f-status');
                if (stSel) { stSel.value = 'pending'; }
                await refreshAll();
              }
              if (global.PM_APP && PM_APP.refreshBadges) { PM_APP.refreshBadges(); }
            } catch (err) {
              UI.toast(err && err.message ? err.message : '登记失败', 'error', '无法提交');
            }
          });
        });
      }
    });
  }

  /* ============================================================
   * 五、预算设置弹窗（仅 PMO / 财务）
   * ============================================================ */
  function openConfigModal(presetPid) {
    if (!Auth.canManageCost()) { UI.toast('仅 PMO / 财务可维护预算配置', 'error', '无权操作'); return; }
    var ids = Auth.costProjectIds();
    var currentPid = presetPid && ids.indexOf(presetPid) >= 0
      ? presetPid
      : (ctx && ctx.state.projectId && ctx.state.projectId !== 'all' ? ctx.state.projectId : ids[0]);

    function formBody(pid) {
      var p = DB.project(pid);
      var cfg = DB.costConfigs[pid] || { laborBudget: 0, expenseBudget: 0, threshold: 80 };
      return '<form id="cost-cfg-form" novalidate>' +
        UI.field('配置项目',
          '<select class="select" name="projectId" id="cost-cfg-project">' +
            ids.map(function (id) {
              var pp = DB.project(id);
              return '<option value="' + id + '"' + (id === pid ? ' selected' : '') + '>' +
                UI.esc(pp.code) + ' · ' + UI.esc(pp.name) + '</option>';
            }).join('') + '</select>',
          { required: true, icon: 'folders' }) +
        '<div class="form-grid">' +
          UI.field('项目总预算（元）',
            '<input class="input" type="number" name="totalBudget" min="1" step="1000" value="' + p.budget + '" />',
            { required: true, icon: 'coin' }) +
          UI.field('预警阈值（消耗率 %）',
            '<div class="cost-range-field"><input class="input" type="range" name="threshold" id="cost-cfg-th" min="50" max="100" step="1" value="' + cfg.threshold + '" />' +
            '<span class="cost-range-val" id="cost-cfg-th-v">' + cfg.threshold + '%</span></div>',
            { required: true, icon: 'alert' }) +
          UI.field('人工预算（元）',
            '<input class="input" type="number" name="laborBudget" min="0" step="1000" value="' + cfg.laborBudget + '" />',
            { required: true, icon: 'users' }) +
          UI.field('费用预算（元）',
            '<input class="input" type="number" name="expenseBudget" min="0" step="1000" value="' + cfg.expenseBudget + '" />',
            { required: true, icon: 'receipt' }) +
        '</div>' +
        '<div class="cost-cfg-sum" id="cost-cfg-sum"></div>' +
        '<div class="field-hint">建议人工预算 + 费用预算 = 项目总预算；阈值为实际成本消耗率预警线，达到后看板项目标记为「预警」。</div>' +
      '</form>';
    }

    var modalApi = UI.openModal({
      title: '预算设置与预警阈值', icon: 'sliders',
      body: formBody(currentPid),
      footer: '<button class="btn" data-close>取消</button>' +
        '<button class="btn btn-primary" id="cost-cfg-submit">' + UI.icon('save') + '保存配置</button>',
      onMount: function (el, api) {
        var form = el.querySelector('#cost-cfg-form');
        var projSel = el.querySelector('#cost-cfg-project');
        var th = el.querySelector('#cost-cfg-th');
        var thV = el.querySelector('#cost-cfg-th-v');
        var sum = el.querySelector('#cost-cfg-sum');

        function refreshSum() {
          var total = Number(form.totalBudget.value) || 0;
          var labor = Number(form.laborBudget.value) || 0;
          var exp = Number(form.expenseBudget.value) || 0;
          var split = labor + exp;
          var diff = total - split;
          sum.innerHTML = '拆分合计 <b class="mono">' + money(split) + '</b> / 总预算 <b class="mono">' + money(total) + '</b>' +
            (diff === 0
              ? '<span class="tag tag-green" style="margin-left:10px">拆分平衡</span>'
              : '<span class="tag tag-amber" style="margin-left:10px">差额 ' + signedVariance(diff) + '</span>');
        }

        /* 切换项目时原地回填，保留同一套事件绑定 */
        projSel.addEventListener('change', function () {
          var pid = projSel.value;
          var p = DB.project(pid);
          var cfg = DB.costConfigs[pid] || { laborBudget: 0, expenseBudget: 0, threshold: 80 };
          form.totalBudget.value = p.budget;
          form.laborBudget.value = cfg.laborBudget;
          form.expenseBudget.value = cfg.expenseBudget;
          th.value = cfg.threshold;
          thV.textContent = cfg.threshold + '%';
          UI.clearErrors(form);
          refreshSum();
        });

        th.addEventListener('input', function () { thV.textContent = th.value + '%'; });
        form.addEventListener('input', refreshSum);
        refreshSum();

        el.querySelector('#cost-cfg-submit').addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          var data = UI.validate(form, {
            totalBudget: [{ required: true, msg: '请填写总预算' }, { test: function (v) { return Number(v) > 0; }, msg: '总预算必须大于 0' }],
            laborBudget: [{ required: true, msg: '请填写人工预算' }, { test: function (v) { return Number(v) >= 0; }, msg: '不能为负' }],
            expenseBudget: [{ required: true, msg: '请填写费用预算' }, { test: function (v) { return Number(v) >= 0; }, msg: '不能为负' }]
          });
          if (!data) { UI.toast('请修正预算表单中的错误', 'error', '校验未通过'); return; }
          UI.withLoading(btn, async function () {
            try {
              await API.updateCostConfig(data.projectId, {
                totalBudget: data.totalBudget,
                laborBudget: data.laborBudget,
                expenseBudget: data.expenseBudget,
                threshold: data.threshold
              });
              UI.toast('预算拆分与预警阈值已保存，看板指标已重算', 'success', '配置已更新');
              api.close();
              await refreshAll();
            } catch (err) {
              UI.toast(err && err.message ? err.message : '保存失败', 'error', '无权操作');
            }
          });
        });
      }
    });
    return modalApi;
  }

  /* ============================================================
   * 六、台账行内审批
   * ============================================================ */
  async function decideExpense(expId, action, btn) {
    var exp = DB.expenses.filter(function (e) { return e.id === expId; })[0];
    if (!exp || !exp.approvalId) { UI.toast('未找到关联审批单', 'error'); return; }
    var approval = DB.approvals.filter(function (a) { return a.id === exp.approvalId; })[0];
    if (!approval) { UI.toast('审批单不存在', 'error'); return; }

    if (action === 'reject') {
      var ok = await UI.confirm({
        title: '驳回费用单 ' + exp.code + '？',
        danger: true,
        confirmText: '确认驳回',
        message: UI.esc(exp.title) + '（' + UI.money(exp.amount) + '）。驳回后该费用不计入实际成本，申请人可在审批中心查看驳回意见。'
      });
      if (!ok) { return; }
    }

    var run = async function () {
      await API.actApproval(approval.id, action, action === 'approve' ? '同意，费用入账。（成本台账快速审批）' : '台账快速驳回，请补充材料。');
      UI.toast(action === 'approve' ? exp.code + ' 已同意并入账，实际成本已更新' : exp.code + ' 已驳回',
        action === 'approve' ? 'success' : 'info', action === 'approve' ? '审批通过' : '已驳回');
      await refreshAll();
      if (global.PM_APP && PM_APP.refreshBadges) { PM_APP.refreshBadges(); }
    };
    if (btn) { UI.withLoading(btn, run); } else { run(); }
  }

  /* ============================================================
   * 七、状态与刷新
   * ============================================================ */
  function currentFilters() {
    var s = ctx.state;
    return {
      period: s.period,
      projectId: s.projectId,
      type: s.fType,
      status: s.fStatus,
      keyword: s.keyword
    };
  }

  async function refreshAll() {
    if (!ctx) { return; }
    var viewCtx = ctx;
    var ovBox = ctx.root.querySelector('#cost-overview');
    var body = ctx.root.querySelector('#cost-ledger-body');
    if (ovBox) { ovBox.innerHTML = overviewLoading(); }
    if (body) { body.innerHTML = ledgerLoadingHtml(); }

    var f = currentFilters();
    try {
      var results = await Promise.all([
        API.getCostOverview({ period: f.period, projectId: f.projectId }),
        API.listExpenses(f)
      ]);
      if (ctx !== viewCtx) { return; }
      var ov = results[0], list = results[1];
      ctx.state.overview = ov;
      renderOverview(ov);
      var lb = ctx.root.querySelector('#cost-ledger-body');
      if (lb) {
        lb.innerHTML = ledgerTableHtml(list);
        UI.fillIcons(lb);
      }
    } catch (err) {
      if (ctx !== viewCtx) { return; }
      if (ovBox) { ovBox.innerHTML = overviewError(err && err.message); UI.fillIcons(ovBox); }
      var lb2 = ctx.root.querySelector('#cost-ledger-body');
      if (lb2) { lb2.innerHTML = ledgerTableHtml([]); }
    }
  }

  function scrollToLedger() {
    var card = document.getElementById('cost-ledger-card');
    if (card && card.scrollIntoView) {
      try { card.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { card.scrollIntoView(); }
    }
  }

  /* ============================================================
   * 八、事件绑定
   * ============================================================ */
  function bindEvents(root) {
    /* 期间分段 */
    var period = root.querySelector('#cost-period');
    period.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-period]');
      if (!btn) { return; }
      period.querySelectorAll('button').forEach(function (b) { b.classList.toggle('active', b === btn); });
      ctx.state.period = btn.getAttribute('data-period');
      refreshAll();
    });

    /* 项目筛选 */
    root.querySelector('#cost-project').addEventListener('change', function (e) {
      ctx.state.projectId = e.target.value;
      refreshAll();
    });

    /* 头部操作 */
    root.querySelector('#cost-create').addEventListener('click', openCreateModal);
    root.querySelector('#cost-export').addEventListener('click', function (ev) {
      var btn = ev.currentTarget;
      UI.withLoading(btn, async function () {
        var r = await API.exportCostLedger(currentFilters());
        UI.toast('对账台账已生成：' + r.fileName, 'success', '导出成功');
      });
    });
    var budgetBtn = root.querySelector('#cost-budget');
    if (budgetBtn) { budgetBtn.addEventListener('click', function () { openConfigModal(); }); }

    /* 看板表：行点击联动台账 + 行内按钮 */
    root.querySelector('#cost-overview').addEventListener('click', function (e) {
      var cfgBtn = e.target.closest('[data-cost-cfg]');
      if (cfgBtn) { e.stopPropagation(); openConfigModal(cfgBtn.getAttribute('data-cost-cfg')); return; }

      var ledgerBtn = e.target.closest('[data-cost-ledger]');
      if (ledgerBtn) {
        e.stopPropagation();
        var pid = ledgerBtn.getAttribute('data-cost-ledger');
        ctx.state.projectId = pid;
        var sel = root.querySelector('#cost-project');
        if (sel) { sel.value = pid; }
        refreshAll().then(scrollToLedger);
        return;
      }

      var row = e.target.closest('[data-cost-pid]');
      if (row && !e.target.closest('button,a')) {
        var rpid = row.getAttribute('data-cost-pid');
        ctx.state.projectId = rpid;
        var sel2 = root.querySelector('#cost-project');
        if (sel2) { sel2.value = rpid; }
        refreshAll().then(scrollToLedger);
      }
    });

    /* 台账筛选 */
    root.querySelector('#cost-f-type').addEventListener('change', function (e) {
      ctx.state.fType = e.target.value; refreshLedger();
    });
    root.querySelector('#cost-f-status').addEventListener('change', function (e) {
      ctx.state.fStatus = e.target.value; refreshLedger();
    });
    root.querySelector('#cost-f-kw').addEventListener('input', function (e) {
      var v = e.target.value;
      clearTimeout(kwTimer);
      kwTimer = setTimeout(function () {
        if (!ctx) { return; }
        ctx.state.keyword = v.trim();
        refreshLedger();
      }, 320);
    });

    /* 台账行内审批（事件委托，body 会频繁重绘） */
    root.querySelector('#cost-ledger-card').addEventListener('click', function (e) {
      var ap = e.target.closest('[data-exp-approve]');
      var rj = e.target.closest('[data-exp-reject]');
      if (ap) { decideExpense(ap.getAttribute('data-exp-approve'), 'approve', ap); return; }
      if (rj) { decideExpense(rj.getAttribute('data-exp-reject'), 'reject', rj); }
    });
  }

  /* ============================================================
   * 九、视图注册
   * ============================================================ */
  global.PM_VIEWS.cost = {
    title: '成本与预算',
    render: async function (root, params) {
      seq += 1;
      if (!Auth.canViewCostModule()) {
        ctx = null;
        root.innerHTML = noAccessHtml();
        UI.fillIcons(root);
        var sw = root.querySelector('#cost-switch-account');
        if (sw && global.PM_APP && PM_APP.showLogin) {
          sw.addEventListener('click', function () { PM_APP.showLogin(); });
        }
        return;
      }

      var initialPid = (params && params.project) ? String(params.project) : 'all';
      ctx = {
        root: root,
        seq: seq,
        state: {
          period: 'all',
          projectId: initialPid,
          fType: 'all',
          fStatus: 'all',
          keyword: '',
          overview: null
        }
      };

      root.innerHTML = shellHtml();
      /* 越权深链（如子项目 PM 手动输入他人项目）：选择器如实回显，随后由接口抛错并渲染错误态 */
      if (initialPid !== 'all' && Auth.costProjectIds().indexOf(initialPid) < 0) {
        var sel0 = root.querySelector('#cost-project');
        if (sel0) {
          var opt = document.createElement('option');
          opt.value = initialPid;
          opt.textContent = initialPid + '（无权访问）';
          sel0.appendChild(opt);
          sel0.value = initialPid;
        }
      }
      UI.fillIcons(root);
      bindEvents(root);
      await refreshAll();
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
