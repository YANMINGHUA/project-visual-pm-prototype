/* =====================================================================
 * views-reports.js — #/reports 报表中心
 * 筛选联动 / KPI / 状态 donut / 进度预算条形 / 燃尽 SVG / 成员负载 /
 * 成本偏差表 / 导出模态 / 订阅模态
 * ===================================================================== */
(function (global) {
  'use strict';
  var UI = global.PM_UI, API = global.PM_API, DB = global.PM_DB;
  global.PM_VIEWS = global.PM_VIEWS || {};

  var ctx = null;
  var STATUS_HEX = {
    not_started: '#94A3B8', in_progress: '#2563EB', in_review: '#D97706',
    done: '#128069', paused: '#7C3AED', cancelled: '#CBD5E1'
  };

  function donutSvg(dist, total) {
    var r = 52, c = 2 * Math.PI * r, offset = 0;
    var segments = UI.STATUS_ORDER.map(function (s) {
      var v = dist[s] || 0;
      if (!v) { return ''; }
      var len = v / total * c;
      var seg = '<circle cx="70" cy="70" r="' + r + '" fill="none" stroke="' + STATUS_HEX[s] + '" stroke-width="16" ' +
        'stroke-dasharray="' + Math.max(0, len - 1.5) + ' ' + (c - Math.max(0, len - 1.5)) + '" stroke-dashoffset="' + (-offset) + '" transform="rotate(-90 70 70)"><title>' + UI.TASK_STATUS[s].label + ' ' + v + '</title></circle>';
      offset += len;
      return seg;
    }).join('');
    return '<svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label="任务状态分布">' +
      '<circle cx="70" cy="70" r="' + r + '" fill="none" stroke="#EBF1FA" stroke-width="16"/>' + segments +
      '<text x="70" y="66" text-anchor="middle" font-size="26" font-weight="800" fill="#0F172A" font-family="Consolas,monospace">' + total + '</text>' +
      '<text x="70" y="86" text-anchor="middle" font-size="11" fill="#64748B">任务总数</text></svg>';
  }

  function burnSvg(tasks) {
    if (!tasks.length) {
      return UI.empty('chart', '当前筛选下暂无燃尽数据', '放宽周期、项目集 / 项目或部门条件后重试');
    }
    var W = 620, H = 250, PL = 40, PR = 16, PT = 18, PB = 30;
    var iw = W - PL - PR, ih = H - PT - PB;
    var N = 14;
    var end = DB.meta.today;
    function dAt(i) { var d = new Date(end + 'T00:00:00'); d.setDate(d.getDate() - (N - 1 - i)); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    var total0 = tasks.length || 1;
    var remaining = tasks.filter(function (t) { return t.status !== 'done' && t.status !== 'cancelled'; }).length;
    var deviations = [0, 1, 3, 2, 5, 4, 7, 6, 9, 8, 11, 10, 12, Math.max(0, remaining - Math.round(total0 * 0.12))];
    var plan = [], actual = [], labels = [];
    for (var i = 0; i < N; i++) {
      var p = Math.round(total0 - total0 * i / (N - 1));
      var a = Math.max(remaining, Math.min(total0, p + deviations[i]));
      if (i === N - 1) { a = remaining; }
      plan.push(p); actual.push(a); labels.push(dAt(i).slice(5));
    }
    var maxV = total0;
    function x(i) { return PL + iw * i / (N - 1); }
    function y(v) { return PT + ih - (v / maxV) * ih; }
    var grid = '';
    for (var g = 0; g <= 4; g++) {
      var gv = Math.round(maxV * g / 4), gy = y(gv);
      grid += '<line class="chart-grid-line" x1="' + PL + '" y1="' + gy + '" x2="' + (W - PR) + '" y2="' + gy + '"/>';
      grid += '<text class="chart-axis-text" x="' + (PL - 7) + '" y="' + (gy + 3.5) + '" text-anchor="end">' + gv + '</text>';
    }
    var labelHtml = '';
    for (var li = 0; li < N; li += 2) {
      labelHtml += '<text class="chart-axis-text" x="' + x(li) + '" y="' + (H - 9) + '" text-anchor="middle">' + labels[li] + '</text>';
    }
    function line(arr) { return arr.map(function (v, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); }).join(' '); }
    var area = line(actual) + ' L' + x(N - 1) + ' ' + (PT + ih) + ' L' + x(0) + ' ' + (PT + ih) + ' Z';
    var dots = actual.map(function (v, i) { return i === N - 1 ? '<circle class="chart-dot" cx="' + x(i) + '" cy="' + y(v) + '" r="4.5"/>' : ''; }).join('');
    return '<svg class="burn-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="迭代燃尽图">' +
      '<defs><linearGradient id="burnGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2563EB" stop-opacity=".28"/><stop offset="100%" stop-color="#2563EB" stop-opacity="0"/></linearGradient></defs>' +
      grid + labelHtml +
      '<path class="chart-area-actual" d="' + area + '"/>' +
      '<path class="chart-line-plan" d="' + line(plan) + '"/>' +
      '<path class="chart-line-actual" d="' + line(actual) + '"/>' + dots +
      '<circle cx="' + (W - PR - 150) + '" cy="' + (PT + 2) + '" r="4" fill="#2563EB"/><text class="chart-axis-text" x="' + (W - PR - 142) + '" y="' + (PT + 6) + '" style="fill:var(--ink-700)">实际剩余</text>' +
      '<line x1="' + (W - PR - 78) + '" y1="' + (PT + 2) + '" x2="' + (W - PR - 62) + '" y2="' + (PT + 2) + '" class="chart-line-plan"/><text class="chart-axis-text" x="' + (W - PR - 56) + '" y="' + (PT + 6) + '" style="fill:var(--ink-700)">计划</text>' +
    '</svg>';
  }

  function barRows(projects, mode) {
    return '<div class="bar-chart">' + projects.map(function (p) {
      if (mode === 'budget' && !UI.canSeeCost(p.id)) {
        return '<div class="bc-row"><span class="bc-label" title="' + UI.esc(p.name) + '">' + UI.esc(p.code) + ' ' + UI.esc(p.name) + '</span>' +
          '<div class="bc-track cost-mask-track"><span class="tiny muted">成本字段按权限隐藏</span></div>' +
          '<span class="bc-val"><span class="cost-mask">····</span></span></div>';
      }
      var v = mode === 'progress' ? p.progress : Math.round(p.actual / p.budget * 100);
      var label = mode === 'progress' ? p.progress + '%' : v + '%';
      return '<div class="bc-row"><span class="bc-label" title="' + UI.esc(p.name) + '">' + UI.esc(p.code) + ' ' + UI.esc(p.name) + '</span>' +
        '<div class="bc-track"><div class="bc-fill' + (mode === 'budget' ? ' budget' : '') + '" style="width:' + Math.max(2, Math.min(100, v)) + '%"></div></div>' +
        '<span class="bc-val">' + label + '</span></div>';
    }).join('') + '</div>';
  }

  function loadRows(tasks) {
    var map = {};
    tasks.filter(function (t) { return t.status !== 'done' && t.status !== 'cancelled'; }).forEach(function (t) {
      if (!map[t.ownerId]) { map[t.ownerId] = { hours: 0, count: 0 }; }
      map[t.ownerId].hours += Number(t.estimateHours) || 0;
      map[t.ownerId].count += 1;
    });
    var rows = Object.keys(map).map(function (id) { return { id: id, hours: map[id].hours, count: map[id].count }; }).sort(function (a, b) { return b.hours - a.hours; }).slice(0, 8);
    if (!rows.length) {
      return UI.empty('users', '当前筛选下暂无成员负载', '所选范围内没有未完成任务，放宽筛选条件后重试');
    }
    var max = rows.length ? rows[0].hours : 1;
    return '<div class="bar-chart">' + rows.map(function (r) {
      return '<div class="bc-row" style="grid-template-columns:150px 1fr 96px"><span class="bc-label"><span class="row-flex">' + UI.avatar(r.id, 24) + '<span class="ellipsis">' + UI.esc(DB.user(r.id).name) + '</span></span></span>' +
        '<div class="bc-track"><div class="bc-fill" style="width:' + Math.max(4, Math.round(r.hours / max * 100)) + '%"></div></div>' +
        '<span class="bc-val">' + r.hours + 'h · ' + r.count + '任务</span></div>';
    }).join('') + '</div>';
  }

  function varianceTable(projects) {
    return '<div class="table-wrap"><table class="data-table"><thead><tr>' +
      '<th>项目</th><th class="right">批复预算</th><th class="right">实际成本</th><th class="right">预算结余</th><th style="width:190px">预算执行率</th><th>偏差状态</th>' +
      '</tr></thead><tbody>' + projects.map(function (p) {
        if (!UI.canSeeCost(p.id)) {
          return '<tr class="clickable" data-hash="#/projects"><td><div class="cell-primary">' + UI.esc(p.name) + '</div><div class="cell-sub mono">' + p.code + '</div></td>' +
            '<td class="right mono">' + UI.costMask() + '</td>' +
            '<td class="right mono">' + UI.costMask() + '</td>' +
            '<td class="right mono">' + UI.costMask() + '</td>' +
            '<td><span class="tiny muted">无成本字段权限</span></td>' +
            '<td><span class="tag tag-neutral">已隐藏</span></td></tr>';
        }
        var used = Math.round(p.actual / p.budget * 100);
        var variance = p.budget - p.actual;
        var over = p.actual > p.budget;
        var state = over ? '<span class="tag tag-red tag-dot">超支</span>' : used > 70 ? '<span class="tag tag-amber tag-dot">偏高</span>' : '<span class="tag tag-green tag-dot">受控</span>';
        return '<tr class="clickable" data-hash="#/projects"><td><div class="cell-primary">' + UI.esc(p.name) + '</div><div class="cell-sub mono">' + p.code + '</div></td>' +
          '<td class="right mono">' + UI.money0(p.budget) + '</td>' +
          '<td class="right mono strong">' + UI.money0(p.actual) + '</td>' +
          '<td class="right mono ' + (over ? 'cost-variance-neg' : 'cost-variance-pos') + '">' + (over ? '-' : '') + UI.money0(Math.abs(variance)) + '</td>' +
          '<td><div class="row-flex">' + UI.progressBar(used, used > 85 ? 'tone-red' : used > 65 ? 'tone-amber' : '') + '<span class="progress-text">' + used + '%</span></div></td>' +
          '<td>' + state + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function exportModal() {
    UI.openModal({
      title: '导出项目组合报表', icon: 'download', width: 'narrow',
      body: '<form id="rp-export-form"><div class="field"><label class="field-label">文件格式</label>' +
        '<select class="select" name="format"><option value="xlsx">Excel 工作簿（.xlsx，含公式与多 Sheet）</option><option value="pdf">PDF 报告（.pdf，适合归档汇报）</option></select></div>' +
        '<div class="field" style="margin-top:14px"><label class="field-label">导出章节</label>' +
        [['kpi', 'KPI 摘要与筛选条件', true], ['dist', '任务状态分布', true], ['bar', '项目进度与预算执行', true], ['burn', '迭代燃尽与成员负载', true], ['cost', '成本偏差明细', false]].map(function (c) {
          return '<label class="check-item' + (c[2] ? ' done' : '') + '" style="cursor:pointer"><span class="check-box">' + UI.icon('check') + '</span>' +
            '<input type="checkbox" name="sections" value="' + c[0] + '" ' + (c[2] ? 'checked' : '') + ' style="position:absolute;opacity:0;width:0;height:0">' +
            '<span class="check-text" style="text-decoration:none;color:var(--ink-800)">' + c[1] + '</span></label>';
        }).join('') + '</div>' +
        '<div class="field-hint">导出文件将按当前筛选条件生成，并通过浏览器下载（原型为模拟生成）。</div></form>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="rp-export-ok">' + UI.icon('download') + '生成并下载</button>',
      onMount: function (el, api) {
        el.querySelectorAll('.check-item input[type=checkbox]').forEach(function (cb) {
          cb.addEventListener('change', function () {
            cb.closest('.check-item').classList.toggle('done', cb.checked);
          });
        });
        el.querySelector('#rp-export-ok').addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          var format = el.querySelector('[name=format]').value;
          var sections = Array.prototype.map.call(el.querySelectorAll('[name=sections]:checked'), function (c) { return c.value; });
          if (!sections.length) { UI.toast('请至少选择一个导出章节', 'error', '无法导出'); return; }
          UI.withLoading(btn, async function () {
            var r = await API.exportReport({ format: format, sections: sections, filters: ctx.filters });
            UI.toast('报表已生成：' + r.fileName, 'success', '导出成功');
            api.close();
          });
        });
      }
    });
  }

  function subscribeModal() {
    UI.openModal({
      title: '订阅定期报表', icon: 'mail', width: 'narrow',
      body: '<form id="rp-sub-form" novalidate>' +
        UI.field('报表类型', '<select class="select" name="reportType"><option>项目组合周报（W52）</option><option>月度成本与进度报告</option><option>资源负载与工时分析</option></select>', { required: true }) +
        '<div class="form-grid">' +
        UI.field('发送频率', '<select class="select" name="frequency"><option value="每周一 09:00">每周一 09:00</option><option value="每日 08:30">每日 08:30</option><option value="每月 1 日 10:00">每月 1 日 10:00</option></select>', { required: true }) +
        UI.field('推送渠道', '<select class="select" name="channel" id="rp-sub-channel"><option value="飞书消息">飞书消息（机器人 + 卡片）</option><option value="邮件">邮件</option><option value="飞书 + 邮件">飞书 + 邮件</option></select>', { required: true }) +
        UI.field('接收邮箱', '<input class="input" name="email" id="rp-sub-email" value="yanzhixing@qiming-tech.cn" placeholder="name@qiming-tech.cn" />', { required: true, cls: 'span-2', hint: '选择邮件渠道时必填，需为企业邮箱' }) +
        '</div></form>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="rp-sub-ok">' + UI.icon('check') + '确认订阅</button>',
      onMount: function (el, api) {
        var channel = el.querySelector('#rp-sub-channel');
        var emailField = el.querySelector('#rp-sub-email').closest('.field');
        function syncReq() {
          var needEmail = channel.value.indexOf('邮件') >= 0;
          emailField.classList.toggle('invalid', false);
          emailField.querySelector('.req') && (emailField.querySelector('.req').style.display = needEmail ? '' : 'none');
        }
        channel.addEventListener('change', syncReq); syncReq();
        el.querySelector('#rp-sub-ok').addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          var form = el.querySelector('#rp-sub-form');
          var needEmail = channel.value.indexOf('邮件') >= 0;
          var data = UI.validate(form, {
            reportType: [{ required: true }],
            frequency: [{ required: true }],
            channel: [{ required: true }],
            email: [{ required: needEmail, msg: '邮件渠道需要填写邮箱' }, { pattern: /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/, msg: '邮箱格式不正确' }]
          });
          if (!data) { UI.toast('请修正订阅表单中的错误', 'error', '校验未通过'); return; }
          UI.withLoading(btn, async function () {
            await API.subscribeReport(data);
            UI.toast('订阅成功：' + data.reportType + ' 将按「' + data.frequency + '」发送至' + data.channel);
            api.close();
          });
        });
      }
    });
  }

  async function refresh() {
    var body = ctx.root.querySelector('#rp-body');
    body.innerHTML = '<div class="card card-pad">' + UI.viewLoading('正在按筛选条件重算报表指标…') + '</div>';
    var f = ctx.filters;
    var rangeSel = ctx.root.querySelector('#rp-range');
    var hint = ctx.root.querySelector('#rp-range-hint');
    if (hint && rangeSel && rangeSel.selectedIndex >= 0) {
      hint.innerHTML = '<span class="status-dot" style="display:inline-block;background:var(--pine-500);margin-right:6px"></span>当前口径：' +
        UI.esc(rangeSel.options[rangeSel.selectedIndex].text) + ' · 任务按计划截止日归集 · 指标实时重算（Mock）';
    }
    var data = await API.getReports(f);
    if (!ctx || ctx.filters !== f) { return; }
    var tasks = data.tasks.filter(function (t) {
      if (f.dept !== 'all') { var u = DB.user(t.ownerId); return u && u.department === f.dept; }
      return true;
    });
    var dist = { not_started: 0, in_progress: 0, in_review: 0, done: 0, paused: 0, cancelled: 0 };
    tasks.forEach(function (t) { dist[t.status]++; });
    var total = tasks.length;
    var done = dist.done;
    var rate = total ? Math.round(done / total * 100) : 0;
    var overdue = tasks.filter(function (t) { return t.due < DB.meta.today && ['not_started', 'in_progress', 'in_review', 'paused'].indexOf(t.status) >= 0; }).length;
    var projects = data.projects.filter(function (p) {
      if (f.projectId !== 'all') { return p.id === f.projectId; }
      if (f.programId !== 'all') { return p.programId === f.programId; }
      return true;
    });
    /* round19 COST-007：预算 KPI 仅汇总当前身份有成本字段权限的项目 */
    var costProjects = projects.filter(function (p) { return UI.canSeeCost(p.id); });
    var budget = costProjects.reduce(function (s, p) { return s + p.budget; }, 0);
    var actual = costProjects.reduce(function (s, p) { return s + p.actual; }, 0);
    var execRate = budget ? Math.round(actual / budget * 100) : 0;
    var budgetKpi = costProjects.length
      ? { l: '预算执行率', v: execRate, u: '%', i: 'coin', t: 'amber',
          sub: UI.wan(actual) + ' / ' + UI.wan(budget) + (costProjects.length < projects.length ? '（仅 ' + costProjects.length + ' 个可见成本项目）' : '') }
      : { l: '预算执行率', v: '—', u: '', i: 'coin', t: 'amber', sub: '当前身份无成本字段查看权限（COST-007）' };

    var kpis = [
      { l: '筛选范围内任务', v: total, u: '项', i: 'wbs', t: 'green', sub: '覆盖 ' + projects.length + ' 个项目' },
      { l: '任务完成率', v: rate, u: '%', i: 'target', t: 'blue', sub: '已完成 ' + done + ' 项' },
      { l: '逾期任务', v: overdue, u: '项', i: 'alert', t: 'red', sub: '需本周内闭环' },
      budgetKpi
    ];

    body.innerHTML =
      '<div class="grid grid-4" style="margin-bottom:16px">' + kpis.map(function (k) {
        return '<div class="card kpi-card" style="cursor:default"><div class="kpi-top"><span class="kpi-label">' + k.l + '</span><span class="kpi-ico ico-tone-' + k.t + '">' + UI.icon(k.i) + '</span></div>' +
          '<div class="kpi-value num" style="font-size:28px">' + k.v + '<span class="unit">' + k.u + '</span></div><div class="kpi-foot"><span class="ellipsis">' + k.sub + '</span></div></div>';
      }).join('') + '</div>' +

      '<div class="grid grid-2" style="margin-bottom:16px">' +
        '<div class="card reveal"><div class="card-head"><div class="card-title">' + UI.icon('chart') + '任务状态分布</div><span class="tag tag-outline">实时口径</span></div>' +
          '<div class="card-body"><div class="donut-wrap">' + donutSvg(dist, total) +
            '<div class="donut-legend">' + UI.STATUS_ORDER.map(function (s) {
              var v = dist[s], pct = total ? Math.round(v / total * 100) : 0;
              return '<div class="dl-item"><span class="dl-swatch" style="background:' + STATUS_HEX[s] + '"></span><span class="dl-label">' + UI.TASK_STATUS[s].label + '</span><span class="dl-val">' + v + '</span><span class="dl-pct">' + pct + '%</span></div>';
            }).join('') + '</div></div></div></div>' +
        '<div class="card reveal"><div class="card-head"><div class="card-title">' + UI.icon('trendDown') + '迭代燃尽趋势<span class="card-sub">近 14 天 · 虚线为计划，实线为实际剩余</span></div><span class="tag tag-green tag-dot">W52</span></div>' +
          '<div class="card-body" style="padding-top:8px">' + burnSvg(tasks) + '</div></div>' +
      '</div>' +

      '<div class="grid grid-2" style="margin-bottom:16px">' +
        '<div class="card reveal"><div class="card-head"><div class="card-title">' + UI.icon('trendUp') + '项目总体进度</div><button class="btn btn-xs" data-hash="#/projects">项目台账</button></div>' +
          '<div class="card-body">' + barRows(projects, 'progress') + '</div></div>' +
        '<div class="card reveal"><div class="card-head"><div class="card-title">' + UI.icon('receipt') + '预算执行率</div><span class="tag tag-outline">实际 / 批复</span></div>' +
          '<div class="card-body">' + barRows(projects, 'budget') + '</div></div>' +
      '</div>' +

      '<div class="card reveal" style="margin-bottom:16px"><div class="card-head"><div class="card-title">' + UI.icon('users') + '成员负载（按未完成任务预估工时）</div><span class="tag tag-outline">单位 h</span></div>' +
        '<div class="card-body">' + loadRows(tasks) + '</div></div>' +

      '<div class="card flush reveal"><div class="card-head"><div class="card-title">' + UI.icon('coin') + '成本偏差分析</div><button class="btn btn-sm" id="rp-export-2">' + UI.icon('download') + '导出偏差表</button></div>' +
        varianceTable(projects) + '</div>';

    UI.fillIcons(body);
    var ex2 = body.querySelector('#rp-export-2');
    if (ex2) { ex2.addEventListener('click', exportModal); }
    body.querySelectorAll('.reveal').forEach(function (el, i) { el.style.animationDelay = Math.min(i, 10) * 40 + 'ms'; });
  }

  global.PM_VIEWS.reports = {
    title: '报表',
    /* params.project：被项目聚合壳（PRD 7.3）嵌入时预选并锁定项目口径；独立报表中心不传则为全部 */
    render: async function (root, params) {
      params = params || {};
      var initPid = (params.project && DB.project(params.project) &&
        global.PM_AUTH && global.PM_AUTH.visibleProjectIds().indexOf(params.project) >= 0)
        ? params.project : 'all';
      var departments = [];
      DB.users.forEach(function (u) { if (departments.indexOf(u.department) < 0) { departments.push(u.department); } });
      ctx = { root: root, filters: { range: 'all', programId: 'all', projectId: initPid, dept: 'all' } };
      root.innerHTML =
        UI.pageHead({
          icon: 'chart', title: '报表中心',
          sub: '组合进度、质量、资源与成本统一口径 · 数据截至 2026-12-24 09:40',
          actions: '<button class="btn" id="rp-subscribe">' + UI.icon('mail') + '订阅报表</button>' +
            '<button class="btn btn-primary" id="rp-export">' + UI.icon('download') + '导出报表</button>'
        }) +
        '<div class="filter-bar">' +
          '<select class="select" id="rp-range"><option value="all">全部周期（组合全量）</option><option value="week">本周（W52 · 12.21–12.27）</option><option value="month">本月（2026-12）</option><option value="quarter">本季度（2026 Q4）</option><option value="custom">自定义区间…</option></select>' +
          '<select class="select" id="rp-program"><option value="all">全部项目集</option>' + DB.programs.map(function (p) { return '<option value="' + p.id + '">' + UI.esc(p.code) + ' · ' + UI.esc(p.name) + '</option>'; }).join('') + '</select>' +
          '<select class="select" id="rp-project"><option value="all">全部项目</option>' + DB.projects.map(function (p) { return '<option value="' + p.id + '">' + UI.esc(p.code) + ' · ' + UI.esc(p.name) + '</option>'; }).join('') + '</select>' +
          '<select class="select" id="rp-dept"><option value="all">全部部门</option>' + departments.map(function (d) { return '<option>' + UI.esc(d) + '</option>'; }).join('') + '</select>' +
          '<div class="grow"></div><span class="tiny muted" id="rp-range-hint"><span class="status-dot" style="display:inline-block;background:var(--pine-500);margin-right:6px"></span>指标随筛选实时重算（Mock）</span>' +
        '</div>' +
        '<div id="rp-body"></div>';
      UI.fillIcons(root);

      /* 壳内嵌入：把项目筛选器同步到初始项目（用户仍可手动放宽到全部项目） */
      if (initPid !== 'all') {
        var initPsel = root.querySelector('#rp-project');
        if (initPsel) { initPsel.value = initPid; }
      }

      root.querySelector('#rp-export').addEventListener('click', exportModal);
      root.querySelector('#rp-subscribe').addEventListener('click', subscribeModal);
      root.querySelector('#rp-range').addEventListener('change', function (e) {
        if (e.target.value === 'custom') {
          UI.toast('原型提供全部周期 / 周 / 月 / 季四种口径，已保留当前选择', 'info');
          e.target.value = ctx.filters.range;
          return;
        }
        ctx.filters.range = e.target.value; refresh();
      });
      root.querySelector('#rp-program').addEventListener('change', function (e) {
        ctx.filters.programId = e.target.value;
        var pSel = root.querySelector('#rp-project');
        pSel.innerHTML = '<option value="all">全部项目</option>' + DB.projects.filter(function (p) { return e.target.value === 'all' || p.programId === e.target.value; })
          .map(function (p) { return '<option value="' + p.id + '">' + UI.esc(p.code) + ' · ' + UI.esc(p.name) + '</option>'; }).join('');
        ctx.filters.projectId = 'all';
        refresh();
      });
      root.querySelector('#rp-project').addEventListener('change', function (e) { ctx.filters.projectId = e.target.value; refresh(); });
      root.querySelector('#rp-dept').addEventListener('change', function (e) { ctx.filters.dept = e.target.value; refresh(); });

      await refresh();
    }
  };
})(window);
