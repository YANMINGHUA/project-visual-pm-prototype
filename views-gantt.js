/* =====================================================================
 * views-gantt.js — #/gantt 甘特图
 * 项目选择 / 左树右时间轴 / 日周缩放 / 任务条 / 里程碑 / 依赖连线 /
 * 今天线 / 定位今天 / 导出
 * ===================================================================== */
(function (global) {
  'use strict';
  var UI = global.PM_UI, API = global.PM_API, DB = global.PM_DB;
  global.PM_VIEWS = global.PM_VIEWS || {};

  var LEFT_W = 430, NARROW_LEFT_W = 300, ROW_H = 42;
  var ctx = null;

  function leftWidth() {
    return global.innerWidth <= 960 ? NARROW_LEFT_W : LEFT_W;
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function parse(s) { return new Date(s + 'T00:00:00'); }
  function toDs(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return toDs(d); }
  function diff(a, b) { return Math.round((parse(a) - parse(b)) / 86400000); }

  /* ---------------- 关键路径：依赖网络中工期最长的链路 ----------------
   * 汇总阶段（type=phase）是子任务的时间卷叠，不参与 CPM 计算，
   * 否则 phase 的长跨度会把最长链错误地吸引到汇总行上。 */
  function taskDuration(t) { return Math.max(diff(t.due, t.start) + 1, 1); }

  function computeCriticalPath(tasks) {
    var byId = {};
    tasks.forEach(function (t) { byId[t.id] = t; });
    var actives = tasks.filter(function (t) { return t.type !== 'phase'; });
    var preds = {};
    actives.forEach(function (t) {
      preds[t.id] = (t.dependencies || []).filter(function (id) {
        return byId[id] && byId[id].type !== 'phase';
      });
    });
    var memo = {}, choice = {}, state = {};
    function longest(id) {
      if (memo[id] !== undefined) { return memo[id]; }
      if (state[id] === 1) { return taskDuration(byId[id]); } // 环依赖保护
      state[id] = 1;
      var best = 0, bestPred = null;
      preds[id].forEach(function (pid) {
        var v = longest(pid);
        if (v > best) { best = v; bestPred = pid; }
      });
      state[id] = 2;
      choice[id] = bestPred;
      memo[id] = taskDuration(byId[id]) + best;
      return memo[id];
    }
    var endId = null, maxV = -1;
    actives.forEach(function (t) {
      var v = longest(t.id);
      if (v > maxV) { maxV = v; endId = t.id; }
    });
    var nodes = {}, edges = {};
    var cur = endId, guard = 0;
    while (cur && guard++ < tasks.length + 1) {
      nodes[cur] = true;
      var p = choice[cur];
      if (p) { edges[p + '->' + cur] = true; }
      cur = p;
    }
    return { nodes: nodes, edges: edges };
  }

  function f1(n) { return Math.round(n * 10) / 10; }

  /* 正交圆角折线依赖路由（替代旧贝塞尔曲线）：
   * 1) 常规排期：后继左缘位于前置右缘之后（含仅相邻 1~2px 的 FS 边），
   *    竖向通道取两端之间，末段恒为水平向右，箭头正确进入后继左缘；
   * 2) 重叠排期：后继开始早于前置结束（长任务/汇总行常见），
   *    从前置右缘向右引出，在后继行上/下缘的空白带横移，再垂直进入
   *    任务条上/下缘，避免横跨整图的向左回穿与反向箭头。 */
  function depPathD(a, b) {
    var x1 = a.x2, y1 = a.y;
    var ex = b.x1 - 1, y2 = b.y;
    var dy = y2 - y1;
    if (Math.abs(dy) < 1) {
      return 'M' + f1(x1) + ' ' + f1(y1) + ' L' + f1(ex) + ' ' + f1(y2);
    }
    if (ex - x1 >= 1) {
      var gap = ex - x1;
      var mx = x1 + Math.max(0.5, gap / 2);
      if (mx > ex - 0.5) { mx = ex - 0.5; }
      var r = Math.max(0, Math.min(5, Math.abs(dy) / 2, mx - x1, ex - mx));
      var dir = dy > 0 ? 1 : -1;
      return 'M' + f1(x1) + ' ' + f1(y1) +
        ' L' + f1(mx - r) + ' ' + f1(y1) +
        ' Q' + f1(mx) + ' ' + f1(y1) + ' ' + f1(mx) + ' ' + f1(y1 + dir * r) +
        ' L' + f1(mx) + ' ' + f1(y2 - dir * r) +
        ' Q' + f1(mx) + ' ' + f1(y2) + ' ' + f1(mx + r) + ' ' + f1(y2) +
        ' L' + f1(ex) + ' ' + f1(y2);
    }
    /* 重叠排期：上/下缘垂直进入 */
    var down = dy > 0;
    var ty = down ? b.topY : b.bottomY;
    var laneY = down ? ty - 8 : ty + 8;
    var tx = b.ms ? b.cx : b.x1 + 14;
    var cx = x1 + 14;
    var hdir = tx >= cx ? 1 : -1;
    var vdir = laneY >= y1 ? 1 : -1;
    var r2 = Math.max(0, Math.min(6, Math.abs(laneY - y1) / 2, 4, Math.abs(tx - cx) / 2));
    return 'M' + f1(x1) + ' ' + f1(y1) +
      ' L' + f1(cx - r2) + ' ' + f1(y1) +
      ' Q' + f1(cx) + ' ' + f1(y1) + ' ' + f1(cx) + ' ' + f1(y1 + vdir * r2) +
      ' L' + f1(cx) + ' ' + f1(laneY - vdir * r2) +
      ' Q' + f1(cx) + ' ' + f1(laneY) + ' ' + f1(cx + hdir * r2) + ' ' + f1(laneY) +
      ' L' + f1(tx - hdir * r2) + ' ' + f1(laneY) +
      ' Q' + f1(tx) + ' ' + f1(laneY) + ' ' + f1(tx) + ' ' + f1(laneY + (ty >= laneY ? r2 : -r2)) +
      ' L' + f1(tx) + ' ' + f1(ty);
  }

  function buildRange(tasks) {
    var minS = tasks.length ? tasks[0].start : DB.meta.today;
    var maxD = tasks.length ? tasks[0].due : DB.meta.today;
    tasks.forEach(function (t) {
      if (t.start < minS) { minS = t.start; }
      if (t.due > maxD) { maxD = t.due; }
    });
    // 契约要求至少覆盖 2026-12-15 ~ 2027-01-31
    if (minS > '2026-12-08') { minS = '2026-12-08'; }
    if (maxD < '2027-02-07') { maxD = '2027-02-07'; }
    return { start: addDays(minS, -2), end: addDays(maxD, 3) };
  }

  function monthBlocks(start, days, dw) {
    var blocks = [];
    var i = 0;
    while (i < days) {
      var d = parse(addDays(start, i));
      var m = d.getMonth(), y = d.getFullYear();
      var j = i;
      while (j < days) {
        var dj = parse(addDays(start, j));
        if (dj.getMonth() !== m || dj.getFullYear() !== y) { break; }
        j++;
      }
      blocks.push({ label: y + ' 年 ' + (m + 1) + ' 月', width: (j - i) * dw });
      i = j;
    }
    return blocks;
  }

  function render() {
    var root = ctx.root;
    var tasks = ctx.tasks;
    var critical = computeCriticalPath(tasks);
    ctx.critical = critical;
    var showCrit = ctx.showCritical !== false;
    var range = buildRange(tasks);
    ctx.range = range;
    var days = diff(range.end, range.start) + 1;
    var dw = ctx.dw;
    var leftW = leftWidth();
    ctx.leftW = leftW;
    var trackW = days * dw;
    var totalW = leftW + trackW;

    /* 缩放 / 开关会整卡重建，保留横纵滚动位置避免视图跳回起点 */
    var prevSc = root.querySelector('#gantt-scroll');
    var prevScrollLeft = prevSc ? prevSc.scrollLeft : 0;
    var prevScrollTop = prevSc ? prevSc.scrollTop : 0;

    /* 头部 */
    var months = monthBlocks(range.start, days, dw).map(function (m) {
      return '<div class="gh-month" style="width:' + m.width + 'px;min-width:' + m.width + 'px">' + m.label + '</div>';
    }).join('');
    var dayCells = '';
    for (var i = 0; i < days; i++) {
      var ds = addDays(range.start, i);
      var d = parse(ds);
      var wd = d.getDay();
      var isToday = ds === DB.meta.today;
      dayCells += '<div class="gh-day' + (wd === 0 || wd === 6 ? ' weekend' : '') + (isToday ? ' today' : '') + '" style="width:' + dw + 'px;min-width:' + dw + 'px">' +
        '<span class="gd-d">' + d.getDate() + '</span><span class="gd-w">' + ['日', '一', '二', '三', '四', '五', '六'][wd] + '</span></div>';
    }

    /* 行 */
    var posById = {};
    var rows = tasks.map(function (t, idx) {
      var off = diff(t.start, range.start);
      var span = diff(t.due, t.start) + 1;
      var startX = Math.max(0, off * dw);
      var barW = Math.max(span * dw - 5, 8);
      var left = startX + 1;
      var milestoneLeft = off * dw + dw / 2 - 8;
      var y = idx * ROW_H;
      var isMs = t.type === 'milestone';
      var isCrit = showCrit && !!critical.nodes[t.id];
      var shapeLeft = isMs ? milestoneLeft : left;
      var shapeW = isMs ? 17 : barW;
      posById[t.id] = {
        x1: leftW + shapeLeft, x2: leftW + shapeLeft + shapeW, y: y + 21,
        cx: leftW + shapeLeft + shapeW / 2, ms: isMs,
        topY: y + (isMs ? 9 : 11), bottomY: y + (isMs ? 33 : 31)
      };
      var weekendBg = '';
      for (var k = 0; k < days; k++) {
        var wd2 = parse(addDays(range.start, k)).getDay();
        if (wd2 === 0 || wd2 === 6) {
          weekendBg += '<span class="gt-weekend-col" style="left:' + (k * dw) + 'px;width:' + dw + 'px"></span>';
        }
      }
      var critCls = isCrit ? ' critical' : '';
      var critTitle = isCrit ? ' · 关键路径' : '';
      var bar = isMs
        ? '<span class="gantt-milestone' + critCls + '" data-task-bar="' + t.id + '" style="left:' + milestoneLeft + 'px" title="' + UI.esc(t.title) + '（里程碑 ' + t.due + critTitle + '）"></span>'
        : '<div class="gantt-bar st-' + t.status + critCls + '" data-task-bar="' + t.id + '" style="left:' + left + 'px;width:' + barW + 'px" title="' + UI.esc(t.title) + '（' + t.start + ' ~ ' + t.due + ' · ' + t.progress + '%' + critTitle + '）">' +
            '<span class="gb-progress" style="width:' + t.progress + '%"></span>' +
            '<span class="gb-label">' + UI.esc(t.wbs || '') + ' ' + UI.esc(t.title) + '</span></div>';
      return '<div class="gantt-row level-' + t.level + (isCrit ? ' crit-row' : '') + '">' +
        '<div class="gt-left" data-task-bar="' + t.id + '" style="width:' + leftW + 'px;min-width:' + leftW + 'px">' +
          '<span class="gt-wbs">' + UI.esc(t.wbs || '') + '</span>' +
          (isCrit ? '<span class="gt-crit-dot" title="关键路径任务"></span>' : '') +
          UI.typeIcon(t.type) +
          '<span class="gt-title">' + UI.esc(t.title) + '</span>' +
          '<span class="gt-owner">' + UI.avatar(t.ownerId, 22) + '</span>' +
        '</div>' +
        '<div class="gt-track" style="width:' + trackW + 'px;min-width:' + trackW + 'px;--dw:' + dw + 'px">' + weekendBg + bar + '</div>' +
      '</div>';
    }).join('');

    /* 依赖连线：正交圆角折线；关键链最后绘制以浮于普通线之上 */
    var normalPaths = '', critPaths = '';
    tasks.forEach(function (t) {
      (t.dependencies || []).forEach(function (depId) {
        var a = posById[depId], b = posById[t.id];
        if (!a || !b) { return; }
        var isCrit = showCrit && !!critical.edges[depId + '->' + t.id];
        var urgent = t.due < DB.meta.today && t.status !== 'done';
        var d = depPathD(a, b);
        var cls = 'gantt-dep-path' + (isCrit ? ' critical' : (urgent ? ' urgent' : ''));
        var marker = (isCrit || urgent) ? 'url(#critArrow)' : 'url(#depArrow)';
        var el = '<path class="' + cls + '" d="' + d + '" marker-end="' + marker + '"/>';
        if (isCrit) { critPaths += el; } else { normalPaths += el; }
      });
    });
    var paths = normalPaths + critPaths;

    var todayOff = diff(DB.meta.today, range.start);
    var todayLine = (todayOff >= 0 && todayOff <= days)
      ? '<div class="gantt-today-line" style="left:' + (leftW + todayOff * dw + dw / 2) + 'px"></div>' : '';

    root.querySelector('#gantt-host').innerHTML =
      '<div class="card gantt-card reveal">' +
        '<div class="gantt-toolbar">' +
          '<select class="select" id="gantt-project" style="min-width:290px;height:36px">' + UI.projectOptions(ctx.projectId) + '</select>' +
          '<div class="segmented" id="gantt-zoom">' +
            '<button data-dw="22" class="' + (dw === 22 ? 'active' : '') + '">' + UI.icon('list') + '日视图</button>' +
            '<button data-dw="46" class="' + (dw === 46 ? 'active' : '') + '">' + UI.icon('calendarRange') + '周视图</button>' +
          '</div>' +
          '<button class="btn btn-sm gantt-crit-toggle' + (showCrit ? ' active' : '') + '" id="gantt-crit-toggle" aria-pressed="' + showCrit + '" title="按依赖网络自动计算工期最长的关键路径链">' + UI.icon('zap') + '关键路径</button>' +
          '<button class="btn btn-sm" id="gantt-locate">' + UI.icon('target') + '定位今天</button>' +
          '<div class="gantt-legend grow" style="justify-content:center">' +
            '<span class="legend-item"><span class="legend-swatch" style="background:linear-gradient(180deg,#94A3B8,#64748B)"></span>普通任务</span>' +
            '<span class="legend-item"><span class="legend-swatch" style="background:linear-gradient(180deg,#2F81F7,#1D4ED8)"></span>进行中</span>' +
            '<span class="legend-item"><span class="legend-diamond"></span>里程碑</span>' +
            '<span class="legend-item"><svg class="legend-line-svg" width="26" height="10" viewBox="0 0 26 10"><path d="M1 5 H20" fill="none" stroke="#9DB2D0" stroke-width="1.5" stroke-dasharray="4 3"/><path d="M19 1.5 L25 5 L19 8.5 Z" fill="#9DB2D0"/></svg>依赖</span>' +
            '<span class="legend-item"><svg class="legend-line-svg" width="26" height="10" viewBox="0 0 26 10"><path d="M1 5 H20" fill="none" stroke="#DC2626" stroke-width="2.2"/><path d="M19 1.5 L25 5 L19 8.5 Z" fill="#DC2626"/></svg>关键路径</span>' +
            '<span class="legend-item"><span style="display:inline-block;width:2px;height:12px;background:var(--red-500)"></span>今天</span>' +
          '</div>' +
          '<button class="btn btn-primary btn-sm" id="gantt-export">' + UI.icon('download') + '导出甘特图</button>' +
        '</div>' +
        '<div class="gantt-scroll" id="gantt-scroll">' +
          '<div class="gantt-inner" style="width:' + totalW + 'px;min-width:100%">' +
            '<div class="gantt-head">' +
              '<div class="gantt-head-left" style="width:' + leftW + 'px;min-width:' + leftW + 'px">任务 / WBS / 负责人</div>' +
              '<div class="gantt-head-right" style="width:' + trackW + 'px;min-width:' + trackW + 'px">' +
                '<div class="gh-months">' + months + '</div>' +
                '<div class="gh-days">' + dayCells + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="gantt-body" style="min-height:' + (tasks.length * ROW_H) + 'px">' +
              rows +
              '<svg class="gantt-dep-svg" width="' + totalW + '" height="' + (tasks.length * ROW_H) + '" viewBox="0 0 ' + totalW + ' ' + (tasks.length * ROW_H) + '">' +
                '<defs>' +
                  '<marker id="depArrow" markerWidth="10" markerHeight="10" refX="9" refY="5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L10,5 L0,10 Z" fill="#9DB2D0"/></marker>' +
                  '<marker id="critArrow" markerWidth="10" markerHeight="10" refX="9" refY="5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L10,5 L0,10 Z" fill="#DC2626"/></marker>' +
                '</defs>' +
                paths +
              '</svg>' +
              todayLine +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    UI.fillIcons(root);
    var newSc = root.querySelector('#gantt-scroll');
    if (newSc) { newSc.scrollLeft = prevScrollLeft; newSc.scrollTop = prevScrollTop; }
    bindCard(root);
  }

  function bindCard(root) {
    root.querySelector('#gantt-project').addEventListener('change', function (e) {
      ctx.projectId = e.target.value;
      loadAndRender();
    });
    root.querySelectorAll('#gantt-zoom [data-dw]').forEach(function (b) {
      b.addEventListener('click', function () {
        ctx.dw = Number(b.getAttribute('data-dw'));
        render();
      });
    });
    var critBtn = root.querySelector('#gantt-crit-toggle');
    if (critBtn) {
      critBtn.addEventListener('click', function () {
        ctx.showCritical = ctx.showCritical === false;
        render();
      });
    }
    root.querySelector('#gantt-locate').addEventListener('click', function () {
      var sc = root.querySelector('#gantt-scroll');
      var off = diff(DB.meta.today, ctx.range.start);
      var x = (ctx.leftW || leftWidth()) + off * ctx.dw - sc.clientWidth / 2;
      sc.scrollTo({ left: Math.max(0, x), behavior: 'smooth' });
      UI.toast('已定位到今天（2026-12-24）', 'info');
    });
    root.querySelector('#gantt-export').addEventListener('click', function (ev) {
      UI.withLoading(ev.currentTarget, async function () {
        var r = await API.exportGantt(ctx.projectId);
        UI.toast('甘特图已导出：' + r.fileName + '（原型模拟下载）');
      });
    });
    root.querySelectorAll('[data-task-bar]').forEach(function (el) {
      el.addEventListener('click', function () { UI.openTask(el.getAttribute('data-task-bar')); });
    });
  }

  async function loadAndRender() {
    var host = ctx.root.querySelector('#gantt-host');
    host.innerHTML = '<div class="card card-pad">' + UI.viewLoading('正在计算甘特排期与依赖…') + '</div>';
    var pid = ctx.projectId;
    var tasks = await API.getGantt(pid);
    if (!ctx || ctx.projectId !== pid) { return; }
    ctx.tasks = tasks;
    render();
  }

  global.PM_VIEWS.gantt = {
    title: '甘特图',
    render: async function (root, params) {
      ctx = { root: root, projectId: (params && params.project) || 'PRJ-01', dw: 22, tasks: [], range: null, showCritical: true, critical: { nodes: {}, edges: {} } };
      root.innerHTML =
        UI.pageHead({
          icon: 'gantt', title: '甘特图与关键路径',
          sub: '跨 2026 Q4 – 2027 Q1 排期 · 正交依赖折线 / 自动关键路径 / 里程碑 / 今日线 / 日周缩放，点击任务条直达抽屉',
          actions: '<button class="btn" id="gantt-help">' + UI.icon('help') + '读图说明</button>'
        }) + '<div id="gantt-host">' + UI.tableSkeleton(8, 5) + '</div>';
      UI.fillIcons(root);
      root.querySelector('#gantt-help').addEventListener('click', function () {
        UI.openModal({
          title: '甘特图读图说明', icon: 'gantt', width: 'narrow',
          body: '<div class="small" style="line-height:2;color:var(--ink-700)">' +
            '<div>· <b>任务条</b>长度表示开始至截止的日历跨度，深色填充为完成百分比。</div>' +
            '<div>· <b>菱形</b>为零工期里程碑；灰色虚线折线箭头表示前后置依赖，连线采用直角折线并在间距不足时自动绕行。</div>' +
            '<div>· <b>关键路径</b>：系统按依赖网络计算工期最长的任务链（汇总阶段为卷叠行，不参与计算），以红色实线箭头、红色描边任务条与左栏红色菱点标记；可用工具栏「关键路径」开关显示 / 隐藏。</div>' +
            '<div>· <b>红色竖线</b>为今天（2026-12-24）；周末列以浅灰底标识。</div>' +
            '<div>· 点击左侧任务名或右侧任务条可打开任务抽屉，直接修改状态、进度与日期。</div>' +
            '<div>· 「周视图」按更大日宽展示，适合汇报；「日视图」适合精细排期。</div></div>',
          footer: '<button class="btn btn-primary" data-close>知道了</button>'
        });
      });
      await loadAndRender();
    },
    onDataChanged: function () { if (ctx && ctx.root && document.body.contains(ctx.root)) { loadAndRender(); } }
  };
})(window);
