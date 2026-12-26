/* =====================================================================
 * views-programs.js — #/programs 项目集
 * 项目集卡片 / 组合矩阵表 / 跨项目路线图 / 新建项目集模态框
 * ===================================================================== */
(function (global) {
  'use strict';
  var UI = global.PM_UI, API = global.PM_API, DB = global.PM_DB, Auth = global.PM_AUTH;
  global.PM_VIEWS = global.PM_VIEWS || {};
  var rootEl = null;

  function pctBetween(date, start, end) {
    var d = new Date(date + 'T00:00:00').getTime();
    var s = new Date(start + 'T00:00:00').getTime();
    var e = new Date(end + 'T00:00:00').getTime();
    return Math.max(0, Math.min(100, (d - s) / (e - s) * 100));
  }

  function programCard(pg) {
    var owner = DB.user(pg.pmId || pg.ownerId);
    var visiblePids = Auth.visibleProjectIds();
    var projs = DB.projects.filter(function (p) { return p.programId === pg.id && visiblePids.indexOf(p.id) >= 0; });
    var budgetUsedPct = Math.round(pg.actual / pg.budget * 100);
    var canCost = UI.canSeeCost(null);
    var manage = Auth.canManageProgram();
    var roleHint = manage
      ? '<span class="tag tag-blue tag-dot">PMO 全权</span>'
      : '<span class="tag tag-outline" title="子项目经理 / 成员对项目集仅拥有查看权限">只读</span>';
    return '<div class="card card-pad program-card reveal">' +
      '<div class="pc-top"><span class="pc-code">' + UI.esc(pg.code) + '</span>' +
        '<div class="grow"><div class="pc-name">' + UI.esc(pg.name) + '</div>' +
        '<div class="pc-sub">' + UI.healthTag(pg.health) + '<span class="mono">' + pg.start + ' 至 ' + pg.end + '</span></div></div>' +
        roleHint +
      '</div>' +
      '<p class="small muted" style="line-height:1.7;min-height:44px">' + UI.esc(pg.summary) + '</p>' +
      '<div><div class="spread tiny" style="margin-bottom:6px"><span class="muted">组合整体进度</span><span class="mono strong" style="color:var(--pine-700)">' + pg.progress + '%</span></div>' +
        UI.progressBar(pg.progress, pg.health === 'amber' ? 'tone-amber' : pg.health === 'red' ? 'tone-red' : '') + '</div>' +
      '<div class="pc-budget">' +
        '<div class="pb-box"><div class="pb-label">组合预算</div><div class="pb-value">' + (canCost ? UI.wan(pg.budget) : '<span class="cost-mask">···· 万</span>') + '</div></div>' +
        '<div class="pb-box"><div class="pb-label">已执行（' + (canCost ? budgetUsedPct + '%' : '··') + '）</div><div class="pb-value" style="color:' + (canCost && budgetUsedPct > 75 ? 'var(--amber-700)' : 'var(--pine-700)') + '">' + (canCost ? UI.wan(pg.actual) : '<span class="cost-mask">···· 万</span>') + '</div></div>' +
      '</div>' +
      '<div class="spread small"><span class="muted">我可见 ' + projs.length + ' 个子项目 · ' + pg.risks + ' 项登记风险</span>' +
        '<span class="avatar-group">' + projs.slice(0, 4).map(function (p) { return UI.avatar(p.pmId || p.ownerId, 24); }).join('') + '</span></div>' +
      '<div class="pc-foot"><span class="pc-owner">' + UI.avatar(owner.id, 28) + UI.esc(owner.name) + '<span class="muted">· 项目集 PM（PMO）</span></span>' +
        '<a class="btn btn-sm btn-subtle" data-hash="#/projects?program=' + pg.id + '">查看项目' + UI.icon('arrowRight') + '</a></div>' +
    '</div>';
  }

  function roadmapHtml(programs) {
    var rs = '2026-12-01', re = '2027-03-31';
    var months = [['2026-12', '12 月'], ['2027-01', '1 月'], ['2027-02', '2 月'], ['2027-03', '3 月']];
    var todayPct = pctBetween(DB.meta.today, rs, re);
    var bars = ['b1', 'b2', 'b3'];
    return '<div class="card reveal"><div class="card-head"><div class="card-title">' + UI.icon('gantt') + '跨项目集路线图<span class="card-sub">2026 Q4 – 2027 Q1 · 条带为项目集执行区间，菱形为关键交付里程碑</span></div>' +
        '<div class="card-extra"><span class="tag tag-red tag-dot">今天 12-24</span><button class="btn btn-sm" id="pg-roadmap-export">' + UI.icon('download') + '导出</button></div></div>' +
      '<div class="card-body"><div class="roadmap"><div class="roadmap-inner" style="min-width:900px">' +
        '<div class="rm-months" style="grid-template-columns:210px repeat(4,1fr)">' +
          '<div class="rm-month">项目集 / 月份</div>' + months.map(function (m) { return '<div class="rm-month">' + m[1] + '</div>'; }).join('') +
        '</div>' +
        programs.map(function (pg, i) {
          var left = pctBetween(pg.start < rs ? rs : pg.start, rs, re);
          var endClamped = pg.end > re ? re : pg.end;
          var width = Math.max(6, pctBetween(endClamped, rs, re) - left);
          var msPct = pctBetween(pg.id === 'PRG-01' ? '2027-02-05' : pg.id === 'PRG-02' ? '2027-01-15' : '2026-12-28', rs, re);
          return '<div class="rm-row" style="grid-template-columns:210px 1fr">' +
            '<div class="rm-label"><strong>' + UI.esc(pg.name) + '</strong><small class="mono">' + pg.code + ' · 进度 ' + pg.progress + '%</small></div>' +
            '<div class="rm-track" style="background-image:linear-gradient(90deg,transparent calc(25% - 1px),var(--line) calc(25% - 1px),var(--line) 25%,transparent 25%),linear-gradient(90deg,transparent calc(50% - 1px),var(--line) calc(50% - 1px),var(--line) 50%,transparent 50%),linear-gradient(90deg,transparent calc(75% - 1px),var(--line) calc(75% - 1px),var(--line) 75%,transparent 75%)">' +
              '<div class="rm-bar ' + bars[i] + '" style="left:' + left + '%;width:' + width + '%">' + UI.esc(pg.code) + ' · ' + pg.progress + '%</div>' +
              '<span class="rm-milestone" style="left:calc(' + msPct + '% - 7px)" title="关键里程碑"></span>' +
              (i === 0 ? '<span class="rm-today" style="left:' + todayPct + '%"></span>' : '') +
            '</div></div>';
        }).join('') +
      '</div></div></div></div>';
  }

  function matrixHtml(programs) {
    return '<div class="card flush reveal"><div class="card-head"><div class="card-title">' + UI.icon('chart') + '项目集组合矩阵</div>' +
        '<button class="btn btn-sm" id="pg-matrix-export">' + UI.icon('download') + '导出矩阵</button></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr>' +
        '<th>项目集</th><th>负责人</th><th class="right">项目数</th><th class="right">总预算</th><th class="right">已执行</th><th style="width:150px">预算执行率</th><th style="width:150px">平均进度</th><th class="right">风险</th><th>健康度</th><th>状态</th>' +
      '</tr></thead><tbody>' +
      programs.map(function (pg) {
        var visiblePids = Auth.visibleProjectIds();
        var projs = DB.projects.filter(function (p) { return p.programId === pg.id && visiblePids.indexOf(p.id) >= 0; });
        var avg = projs.length ? Math.round(projs.reduce(function (s, p) { return s + p.progress; }, 0) / projs.length) : 0;
        var used = Math.round(pg.actual / pg.budget * 100);
        var canCost = UI.canSeeCost(null);
        var pgOwner = DB.user(pg.pmId || pg.ownerId) || {};
        return '<tr class="clickable" data-hash="#/projects?program=' + pg.id + '">' +
          '<td><div class="cell-primary">' + UI.esc(pg.name) + '</div><div class="cell-sub mono">' + pg.id + ' · ' + UI.esc(pg.start) + ' ~ ' + UI.esc(pg.end) + '</div></td>' +
          '<td><div class="row-flex">' + UI.avatar(pg.pmId || pg.ownerId, 26) + UI.esc(pgOwner.name || '—') + '<span class="tag tag-blue" style="margin-left:2px">PMO</span></div></td>' +
          '<td class="right mono strong">' + projs.length + '</td>' +
          '<td class="right mono">' + (canCost ? UI.money0(pg.budget) : UI.costMask()) + '</td>' +
          '<td class="right mono">' + (canCost ? UI.money0(pg.actual) : UI.costMask()) + '</td>' +
          '<td><div class="row-flex">' + (canCost ? UI.progressBar(used, used > 80 ? 'tone-red' : used > 65 ? 'tone-amber' : '') + '<span class="progress-text">' + used + '%</span>' : '<span class="tiny muted">无成本字段权限</span>') + '</div></td>' +
          '<td><div class="row-flex">' + UI.progressBar(avg) + '<span class="progress-text">' + avg + '%</span></div></td>' +
          '<td class="right"><span class="tag ' + (pg.risks > 2 ? 'tag-red' : pg.risks ? 'tag-amber' : 'tag-green') + '">' + pg.risks + '</span></td>' +
          '<td>' + UI.healthTag(pg.health) + '</td>' +
          '<td><span class="tag tag-blue tag-dot">进行中</span></td></tr>';
      }).join('') +
      '</tbody></table></div></div>';
  }

  function openCreateModal() {
    UI.openModal({
      title: '新建项目集',
      icon: 'folderPlus',
      subtitle: '建立项目组合、预算基线与负责人，创建后可在项目页挂载项目',
      width: 'wide',
      body: '<form id="program-form" novalidate><div class="form-grid">' +
        UI.field('项目集名称', '<input class="input" name="name" maxlength="40" placeholder="例如：客户体验与数字化升级项目集" />', { required: true, cls: 'span-2' }) +
        UI.field('组合编号', '<input class="input mono" name="code" maxlength="6" placeholder="例如 CXP（2-6 位大写字母）" />', { required: true, hint: '用于项目编号前缀与路线图展示' }) +
        UI.field('项目集负责人', '<select class="select" name="ownerId">' + UI.userOptions('u09') + '</select>', { required: true }) +
        UI.field('开始日期', '<input class="input" type="date" name="start" value="2027-01-04" />', { required: true }) +
        UI.field('结束日期', '<input class="input" type="date" name="end" value="2027-06-30" />', { required: true }) +
        UI.field('组合预算（元）', '<input class="input" type="number" name="budget" min="0" step="10000" value="3000000" />', { required: true }) +
        UI.field('健康度初始值', '<select class="select" name="health"><option value="green">健康</option><option value="amber">关注</option><option value="red">风险</option></select>') +
        UI.field('项目集说明', '<textarea class="textarea" name="summary" maxlength="160" placeholder="组合目标、范围与关键交付…"></textarea>', { cls: 'span-2' }) +
        '</div></form>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="pg-submit">' + UI.icon('check') + '创建项目集</button>',
      onMount: function (el, api) {
        el.querySelector('#pg-submit').addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          var form = el.querySelector('#program-form');
          var data = UI.validate(form, {
            name: [{ required: true, msg: '请输入项目集名称' }, { minLen: 4, msg: '名称至少 4 个字符' }],
            code: [{ required: true, msg: '请输入组合编号' }, { pattern: /^[A-Z]{2,6}$/, msg: '编号需为 2-6 位大写字母' }],
            ownerId: [{ required: true, msg: '请选择负责人' }],
            start: [{ required: true, msg: '请选择开始日期' }],
            end: [{ required: true, msg: '请选择结束日期' }, {
              test: function (v, d) { return !d.start || v > d.start; }, msg: '结束日期必须晚于开始日期'
            }],
            budget: [{ required: true, msg: '请填写组合预算' }, { test: function (v) { return Number(v) >= 0; }, msg: '预算不能为负数' }]
          });
          if (!data) { UI.toast('请修正表单中标红的字段', 'error', '校验未通过'); return; }
          UI.withLoading(btn, async function () {
            var pg = await API.createProgram(data);
            UI.toast('项目集「' + pg.name + '」已创建，编号 ' + pg.id);
            api.close();
            if (rootEl) { PM_VIEWS.programs.render(rootEl); }
          });
        });
      }
    });
  }

  global.PM_VIEWS.programs = {
    title: '项目集',
    render: async function (root) {
      rootEl = root;
      var canManage = Auth.canManageProgram();
      var newBtnHtml = canManage
        ? '<button class="btn btn-primary" id="pg-new">' + UI.icon('folderPlus') + '新建项目集</button>'
        : '<span class="btn" style="cursor:default;opacity:.72" title="项目集由 PMO 统一管理，当前身份仅可查看">项目集由 PMO 统一管理</span>';
      root.innerHTML = UI.pageHead({
        icon: 'folders', title: '项目集管理',
        sub: '项目集 PM（PMO）对项目集及子项目拥有全权；子 PM / 成员按授权查看',
        actions: '<button class="btn" id="pg-export-all">' + UI.icon('download') + '导出组合报告</button>' + newBtnHtml
      }) + '<div id="pg-loading">' + UI.cardSkeletonGrid(3) + '</div>';
      UI.fillIcons(root);
      var firstNew = root.querySelector('#pg-new');
      if (firstNew) { firstNew.addEventListener('click', openCreateModal); }
      root.querySelector('#pg-export-all').addEventListener('click', function (b) {
        UI.withLoading(b.currentTarget, async function () {
          await API.delay(500);
          UI.toast('组合周报 PRG-PORTFOLIO-W52.xlsx 已生成（模拟下载）');
        });
      });

      var programs = await API.listPrograms();
      var canCostAll = UI.canSeeCost(null);
      var totalBudget = programs.reduce(function (s, p) { return s + p.budget; }, 0);
      var totalActual = programs.reduce(function (s, p) { return s + p.actual; }, 0);
      var avgProgress = programs.length ? Math.round(programs.reduce(function (s, p) { return s + p.progress; }, 0) / programs.length) : 0;
      var budgetSub = canCostAll ? '组合预算 ' + UI.wan(totalBudget) + ' · 已执行 ' + UI.wan(totalActual) + ' · ' : '组合预算与执行金额按权限隐藏 · ';

      root.innerHTML = UI.pageHead({
        icon: 'folders', title: '项目集管理',
        sub: '我可见 ' + programs.length + ' 个项目集 · ' + budgetSub + '平均进度 ' + avgProgress + '%',
        actions: '<button class="btn" id="pg-export-all">' + UI.icon('download') + '导出组合报告</button>' + newBtnHtml
      }) +
      '<div class="grid grid-4 reveal" style="margin-bottom:16px">' +
        [
          { l: '在管项目集', v: programs.length, u: '个', i: 'folders', t: 'green' },
          { l: '组合总预算', v: canCostAll ? UI.wan(totalBudget) : '····', u: canCostAll ? '' : '万', i: 'coin', t: 'blue', mask: !canCostAll },
          { l: '累计已执行', v: canCostAll ? UI.wan(totalActual) : '····', u: canCostAll ? '' : '万', i: 'receipt', t: 'amber', mask: !canCostAll },
          { l: '组合平均进度', v: avgProgress, u: '%', i: 'trendUp', t: 'violet' }
        ].map(function (s) {
          return '<div class="card kpi-card" style="cursor:default"><div class="kpi-top"><span class="kpi-label">' + s.l + '</span><span class="kpi-ico ico-tone-' + s.t + '">' + UI.icon(s.i) + '</span></div>' +
            '<div class="kpi-value num" style="font-size:28px">' + (s.mask ? '<span class="cost-mask">¥&nbsp;····</span>' : s.v) + '<span class="unit">' + s.u + '</span></div></div>';
        }).join('') +
      '</div>' +
      '<div class="grid grid-3" style="margin-bottom:16px">' + programs.map(programCard).join('') + '</div>' +
      roadmapHtml(programs) +
      '<div style="height:16px"></div>' +
      matrixHtml(programs);

      UI.fillIcons(root);
      var secondNew = root.querySelector('#pg-new');
      if (secondNew) { secondNew.addEventListener('click', openCreateModal); }
      root.querySelector('#pg-export-all').addEventListener('click', function (e) {
        var btn = e.currentTarget;
        UI.withLoading(btn, async function () { await API.delay(500); UI.toast('组合周报 PRG-PORTFOLIO-W52.xlsx 已生成（模拟下载）'); });
      });
      ['#pg-roadmap-export', '#pg-matrix-export'].forEach(function (sel) {
        var b = root.querySelector(sel);
        if (b) { b.addEventListener('click', function () { UI.toast('导出任务已创建，完成后将通过飞书通知（原型模拟）', 'info'); }); }
      });
      root.querySelectorAll('.reveal').forEach(function (el, i) { el.style.animationDelay = Math.min(i, 12) * 40 + 'ms'; });
    }
  };
})(window);
