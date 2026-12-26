/* =====================================================================
 * views-dashboard.js — 路由 #/dashboard 工作台
 * KPI / 项目健康度 / 项目集进度 / 风险逾期 / 今日日程 / 飞书状态 / 动态
 * ===================================================================== */
(function (global) {
  'use strict';
  var UI = global.PM_UI, API = global.PM_API, DB = global.PM_DB, Auth = global.PM_AUTH;
  global.PM_VIEWS = global.PM_VIEWS || {};

  function kpiCard(cfg) {
    return '<div class="card kpi-card reveal" data-hash="' + cfg.hash + '" role="button" tabindex="0">' +
      '<div class="kpi-top"><span class="kpi-label">' + cfg.label + '</span>' +
      '<span class="kpi-ico ico-tone-' + cfg.tone + '">' + UI.icon(cfg.icon) + '</span></div>' +
      '<div class="kpi-value num">' + cfg.value + '<span class="unit">' + cfg.unit + '</span></div>' +
      '<div class="kpi-foot"><span class="kpi-trend ' + cfg.trendCls + '">' + cfg.trend + '</span><span class="ellipsis">' + cfg.foot + '</span></div>' +
      '</div>';
  }

  global.PM_VIEWS.dashboard = {
    title: '工作台',
    render: async function (root) {
      root.innerHTML =
        UI.pageHead({
          icon: 'dashboard', title: '工作台',
          sub: '2026 年 12 月 24 日 · 周四 · 启明数字科技交付一部 · 数据截至今日 09:40',
          actions:
            '<button class="btn" id="dash-export">' + UI.icon('download') + '导出周报</button>' +
            '<button class="btn btn-primary" id="dash-new">' + UI.icon('plus') + '新建任务</button>'
        }) +
        '<div class="grid grid-4" id="dash-kpis">' +
          [1, 2, 3, 4].map(function () {
            return '<div class="card kpi-card"><div class="sk-block" style="height:12px;width:45%"></div><div class="sk-block" style="height:32px;width:55%;margin:14px 0 10px"></div><div class="sk-line w70"></div></div>';
          }).join('') +
        '</div>' +
        '<div class="dash-grid" style="margin-top:16px"><div class="dash-left">' +
          '<div class="card flush" id="dash-health">' + UI.tableSkeleton(6, 6) + '</div>' +
          '<div class="grid grid-2">' +
            '<div class="card" id="dash-programs"><div class="sk-line w50"></div><div class="sk-line w90"></div><div class="sk-line w80"></div><div class="sk-line w70"></div></div>' +
            '<div class="card" id="dash-risks"><div class="sk-line w50"></div><div class="sk-line w90"></div><div class="sk-line w80"></div></div>' +
          '</div>' +
        '</div><div class="dash-right">' +
          '<div class="card" id="dash-schedule"><div class="sk-line w50"></div><div class="sk-line w90"></div><div class="sk-line w80"></div></div>' +
          '<div class="card feishu-hero" id="dash-feishu"></div>' +
          '<div class="card" id="dash-activity"><div class="sk-line w50"></div>' + UI.tableSkeleton(4, 2) + '</div>' +
        '</div></div>';
      UI.fillIcons(root);
      bindHeadActions(root);

      var data = await API.getDashboard();
      var k = data.kpi;

      /* KPI */
      root.querySelector('#dash-kpis').innerHTML = [
        kpiCard({ label: '进行中项目', value: k.projectCount, unit: '个', icon: 'projects', tone: 'green', trendCls: 'up', trend: '▲ 2', foot: '较上月新增 2 个 · 覆盖 3 个项目集', hash: '#/projects' }),
        kpiCard({ label: '本周到期任务', value: k.weekDue, unit: '项', icon: 'calendarCheck', tone: 'blue', trendCls: 'flat', trend: '今日 7', foot: '12/21 – 12/27 交付周', hash: '#/calendar' }),
        kpiCard({ label: '逾期任务', value: k.overdue, unit: '项', icon: 'alert', tone: 'red', trendCls: 'down', trend: '▲ 1', foot: '最长逾期 4 天 · 已通知 Owner', hash: '#/wbs' }),
        kpiCard({ label: '待我审批', value: k.pendingApproval, unit: '条', icon: 'check-check', tone: 'violet', trendCls: 'up', trend: '2 紧急', foot: '2 条 SLA 剩余不足 6 小时', hash: '#/approvals' })
      ].join('');

      /* 项目健康度表 */
      root.querySelector('#dash-health').innerHTML =
        '<div class="card-head"><div class="card-title">' + UI.icon('chart') + '项目健康度总览<span class="card-sub">' + Auth.visibleProjects().length + ' 个我可见的项目 · 点击行进入 WBS</span></div>' +
        '<a class="btn btn-ghost btn-sm" data-hash="#/projects">全部项目' + UI.icon('arrowRight') + '</a></div>' +
        '<div class="table-wrap"><table class="data-table"><thead><tr>' +
          '<th>项目</th><th>PM</th><th>健康度</th><th style="width:170px">总体进度</th><th>计划完成</th><th class="right">任务</th>' +
        '</tr></thead><tbody>' +
        Auth.visibleProjects().map(function (p) {
          var pg = DB.program(p.programId) || {};
          var pmu = DB.user(p.pmId || p.ownerId) || {};
          return '<tr class="clickable" data-hash="#/project?project=' + p.id + '">' +
            '<td><div class="cell-primary">' + UI.esc(p.name) + '</div><div class="cell-sub mono">' + p.code + ' · ' + UI.esc(pg.code || p.programId) + '</div></td>' +
            '<td><div class="row-flex">' + UI.avatar(p.pmId || p.ownerId, 26) + '<span class="small">' + UI.esc(pmu.name || '—') + '</span></div></td>' +
            '<td>' + UI.healthTag(p.health) + '</td>' +
            '<td><div class="row-flex">' + UI.progressBar(p.progress) + '<span class="progress-text">' + p.progress + '%</span></div></td>' +
            '<td class="mono small">' + p.end + '</td>' +
            '<td class="right mono strong">' + p.taskCount + '</td></tr>';
        }).join('') +
        '</tbody></table></div>';

      /* 项目集进度 */
      root.querySelector('#dash-programs').innerHTML =
        '<div class="card-head"><div class="card-title">' + UI.icon('folders') + '项目集进度</div><a class="btn btn-ghost btn-xs" data-hash="#/programs">管理</a></div>' +
        '<div class="card-body" style="padding-top:14px">' + Auth.visibleProgramIds().map(function (pid) { return DB.program(pid); }).filter(Boolean).map(function (pg) {
          var tone = pg.health === 'amber' ? 'tone-amber' : pg.health === 'red' ? 'tone-red' : '';
          var costTxt = UI.canSeeCost(null)
            ? '<span>预算 ' + UI.wan(pg.budget) + '</span><span>已执行 ' + UI.wan(pg.actual) + '</span>'
            : '<span class="cost-mask">预算 ····</span><span class="cost-mask">执行 ····</span>';
          return '<div style="margin-bottom:15px;cursor:pointer" data-hash="#/programs">' +
            '<div class="spread" style="margin-bottom:7px"><strong class="small">' + UI.esc(pg.name) + '</strong>' +
            '<span class="mono strong" style="font-size:12.5px;color:var(--pine-700)">' + pg.progress + '%</span></div>' +
            '<div class="progress"><div class="progress-fill ' + tone + '" style="width:' + pg.progress + '%"></div></div>' +
            '<div class="spread tiny muted" style="margin-top:6px">' + costTxt + '<span>' + pg.risks + ' 风险</span></div></div>';
        }).join('') + '</div>';

      /* 风险 / 逾期（仅统计当前身份可见项目） */
      var scopedTasks = Auth.scopeTasks(DB.tasks);
      var visiblePidMap = {};
      Auth.visibleProjectIds().forEach(function (pid) { visiblePidMap[pid] = true; });
      var overdue = scopedTasks.filter(function (t) {
        return t.due < DB.meta.today && ['not_started', 'in_progress', 'in_review', 'paused'].indexOf(t.status) >= 0;
      });
      var risks = [
        { level: 'red', title: '供应链协同平台主数据接口延期', meta: ['PRJ-07', '影响外部集成联调', 'Owner 周牧野'], taskId: 't0706', pid: 'PRJ-07' },
        { level: 'red', title: '行级数据权限越权回归未完成', meta: ['PRJ-01', '逾期 2 天', 'Owner 周牧野'], taskId: 't125', pid: 'PRJ-01' },
        { level: 'amber', title: '飞书日历权限待管理员审批', meta: ['PRJ-02', '日历 v4 scope', '负责人 叶听澜'], hash: '#/feishu', pid: 'PRJ-02' },
        { level: 'amber', title: '客户门户高保真设计今日 v3 评审', meta: ['PRJ-01', '今日截止', 'Owner 许清和'], taskId: 't111', pid: 'PRJ-01' }
      ].filter(function (r) { return visiblePidMap[r.pid]; });
      root.querySelector('#dash-risks').innerHTML =
        '<div class="card-head"><div class="card-title">' + UI.icon('alert') + '风险与逾期</div><span class="tag tag-red">' + overdue.length + ' 逾期</span></div>' +
        '<div class="card-body" style="padding-top:12px">' + risks.map(function (r) {
          var attr = r.taskId ? 'data-task-drawer="' + r.taskId + '"' : 'data-hash="' + (r.hash || '#/approvals') + '"';
          return '<div class="risk-item ' + r.level + '" ' + attr + ' role="button" tabindex="0"><div class="risk-main">' +
            '<div class="risk-title">' + UI.esc(r.title) + '</div>' +
            '<div class="risk-meta">' + r.meta.map(function (m) { return '<span>' + UI.esc(m) + '</span>'; }).join('') + '</div></div>' +
            UI.icon('chevronRight') + '</div>';
        }).join('') + '</div>';

      /* 今日日程 */
      var todayTasks = scopedTasks.filter(function (t) { return t.due === DB.meta.today && t.status !== 'done'; });
      var schedule = [
        { time: '09:30', d: '45 分钟', title: '客户门户 2.0 每日站会', meta: '飞书会议 · 前端 / 后端 / 测试', tone: 'blue', hash: '#/calendar' },
        { time: '10:30', d: '60 分钟', title: '门户核心页面高保真 v3 设计走查', meta: '许清和 · 严知行 · 林晚晴', tone: 'amber', taskId: 't111' },
        { time: '14:00', d: '90 分钟', title: '行级权限与客户主数据联调收尾', meta: '周牧野 · 陆则明 · 沈知微', tone: 'red', taskId: 't125' },
        { time: '16:30', d: '30 分钟', title: '集中处理 6 条待审批（含 2 条紧急 SLA）', meta: '审批中心', tone: 'green', hash: '#/approvals' }
      ];
      root.querySelector('#dash-schedule').innerHTML =
        '<div class="card-head"><div class="card-title">' + UI.icon('calendar') + '今日日程</div><span class="tag tag-outline">' + todayTasks.length + ' 个任务今日截止</span></div>' +
        '<div class="card-body" style="padding-top:8px">' + schedule.map(function (s) {
          var attr = s.taskId ? 'data-task-drawer="' + s.taskId + '"' : 'data-hash="' + s.hash + '"';
          return '<div class="schedule-item" ' + attr + ' role="button" tabindex="0"><div class="sched-time"><div class="st-h">' + s.time + '</div><div class="st-d">' + s.d + '</div></div>' +
            '<div class="sched-bar ' + s.tone + '"></div><div class="sched-main"><div class="sched-title">' + UI.esc(s.title) + '</div><div class="sched-meta">' + UI.esc(s.meta) + '</div></div></div>';
        }).join('') + '</div>';

      /* 飞书状态 Hero */
      var fs = DB.feishu;
      root.querySelector('#dash-feishu').innerHTML =
        '<div class="card-body"><div class="feishu-status-hero">' +
          '<span class="fsh-ico">' + UI.icon('feishu') + '</span>' +
          '<div class="fsh-main"><strong>飞书适配层运行正常 <span class="tag tag-green tag-dot">L2 单向同步</span></strong>' +
          '<p>' + UI.esc(fs.tenant) + ' · 最近检测 ' + fs.lastCheck.slice(11) + ' · 延迟 ' + fs.latencyMs + 'ms · 今日同步 131 次，失败 2 次</p></div>' +
          '<button class="btn btn-subtle btn-sm" data-hash="#/feishu">集成中心' + UI.icon('arrowRight') + '</button>' +
        '</div>' +
        '<div class="mini-stat-row" style="margin-top:14px">' +
          '<div class="mini-stat"><div class="ms-v num">128</div><div class="ms-l">同步成功</div></div>' +
          '<div class="mini-stat"><div class="ms-v num" style="color:var(--red-700)">2</div><div class="ms-l">失败待重试</div></div>' +
          '<div class="mini-stat"><div class="ms-v num" style="color:var(--amber-700)">1</div><div class="ms-l">退避重试中</div></div>' +
          '<div class="mini-stat"><div class="ms-v num">11/12</div><div class="ms-l">账号已绑定</div></div>' +
        '</div></div>';

      /* 最新动态 */
      root.querySelector('#dash-activity').innerHTML =
        '<div class="card-head"><div class="card-title">' + UI.icon('history') + '最新动态</div><a class="btn btn-ghost btn-xs" data-hash="#/reports">查看报表</a></div>' +
        '<div class="card-body" style="padding-top:6px">' + data.activities.slice(0, 8).map(function (a) {
          var u = DB.user(a.userId);
          var tone = a.type === 'sync' ? 'ico-tone-violet' : a.type === 'approval' ? 'ico-tone-green' : a.type === 'date' ? 'ico-tone-amber' : a.type === 'alert' ? 'ico-tone-red' : 'ico-tone-blue';
          var ic = a.type === 'sync' ? 'refresh' : a.type === 'approval' ? 'check-check' : a.type === 'date' ? 'calendar' : a.type === 'comment' ? 'comment' : a.type === 'attachment' ? 'paperclip' : a.type === 'program' ? 'folders' : a.type === 'timesheet' ? 'clock' : 'edit';
          var attr = a.taskId ? 'data-task-drawer="' + a.taskId + '"' : '';
          return '<div class="activity-item" ' + attr + ' style="' + (a.taskId ? 'cursor:pointer' : '') + '"><span class="act-ico ' + tone + '">' + UI.icon(ic) + '</span>' +
            '<div class="act-body"><div class="act-text"><strong>' + UI.esc(u.name) + '</strong> ' + UI.esc(a.text) + '</div>' +
            '<div class="act-time">' + UI.esc(a.time) + '</div></div></div>';
        }).join('') + '</div>';

      UI.fillIcons(root);
      stagger(root);
    }
  };

  function bindHeadActions(root) {
    var newBtn = root.querySelector('#dash-new');
    if (newBtn) { newBtn.addEventListener('click', function () { UI.quickNewTask(); }); }
    var exBtn = root.querySelector('#dash-export');
    if (exBtn) {
      exBtn.addEventListener('click', function () {
        UI.withLoading(exBtn, async function () {
          var r = await API.exportReport({ format: 'xlsx' });
          UI.toast('周报已生成：' + r.fileName + '（原型下载已模拟）', 'success', '导出成功');
        });
      });
    }
  }

  function stagger(root) {
    root.querySelectorAll('.reveal').forEach(function (el, i) {
      el.style.animationDelay = Math.min(i, 10) * 40 + 'ms';
    });
  }
})(window);
