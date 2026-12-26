/* =====================================================================
 * views-calendar.js — #/calendar 日历
 * 2026-12 月视图（周一起始 42 格）/ 负责人+项目+状态筛选 /
 * 任务跨天 chip / 拖拽平移日期 / 当日议程 / 成员负载
 * ===================================================================== */
(function (global) {
  'use strict';
  var UI = global.PM_UI, API = global.PM_API, DB = global.PM_DB, Auth = global.PM_AUTH;
  global.PM_VIEWS = global.PM_VIEWS || {};

  var ctx = null;
  var WEEK = ['一', '二', '三', '四', '五', '六', '日'];
  var STATUS_DOT = { not_started: '#94A3B8', in_progress: '#2563EB', in_review: '#D97706', done: '#128069', paused: '#7C3AED', cancelled: '#CBD5E1' };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ds(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { return new Date(s + 'T00:00:00'); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return ds(d); }
  function diffDays(a, b) { return Math.round((parse(a) - parse(b)) / 86400000); }

  /* round16：工作日历唯一“可否排任务”口径——法定节假日、普通周末不可；调休补班的周末可。
     月格 chip、当日议程、拖拽改期、新建日程全部复用 DB.isWorkday，避免多处各算各的。 */
  function canScheduleOn(day) { return DB.isWorkday(day); }
  function nextWorkday(day) {
    var cur = day, guard = 0;
    while (!DB.isWorkday(cur) && guard < 15) { cur = addDays(cur, 1); guard++; }
    return cur;
  }
  function restReason(day) {
    var hol = DB.holidayAt(day);
    if (hol) { return { rest: true, holiday: true, label: hol.name, note: '法定节假日 · 不排任务' }; }
    if (!DB.isWorkday(day)) { return { rest: true, holiday: false, label: '周末休息', note: '周末休息 · 不排任务' }; }
    return { rest: false, holiday: false, label: '', note: '' };
  }

  function tasksOn(tasks, day) {
    /* 非工作日（周六日 / 法定节假日，调休补班日除外）工作日历不出现任何工作任务 */
    if (!canScheduleOn(day)) { return []; }
    return tasks.filter(function (t) { return t.start <= day && t.due >= day; })
      .sort(function (a, b) {
        var ao = a.due < DB.meta.today && a.status !== 'done' ? 0 : 1;
        var bo = b.due < DB.meta.today && b.status !== 'done' ? 0 : 1;
        if (ao !== bo) { return ao - bo; }
        return (a.priority === 'urgent' ? 0 : a.priority === 'high' ? 1 : 2) - (b.priority === 'urgent' ? 0 : b.priority === 'high' ? 1 : 2);
      });
  }

  async function loadTasks() {
    var owner = ctx.scope === 'mine' ? Auth.uid() : ctx.ownerId;
    return API.getCalendar(ctx.year, ctx.month + 1, {
      ownerId: owner, projectId: ctx.projectId, status: ctx.status
    });
  }

  function renderShell(root) {
    root.innerHTML =
      UI.pageHead({
        icon: 'calendar', title: '交付日历',
        sub: '月视图 · 周六日与法定节假日不排工作任务（调休补班日正常排期）· 任务条可在工作日间拖拽改期；成员可切换「我的工作日历」',
        actions: '<button class="btn" id="cal-today-top">' + UI.icon('calendarCheck') + '回到今天</button>' +
          '<button class="btn btn-primary" id="cal-new">' + UI.icon('calendarPlus') + '新建日程任务</button>'
      }) +
      '<div class="cal-layout cal-fixed">' +
        '<aside class="cal-side">' +
          '<div class="cal-panel"><div class="cal-panel-head">' + UI.icon('users') + '负责人</div>' +
            '<div class="cal-panel-body" id="cal-owner-list"></div></div>' +
          '<div class="cal-panel"><div class="cal-panel-head">' + UI.icon('filter') + '范围筛选</div><div class="cal-panel-body" style="display:flex;flex-direction:column;gap:10px">' +
            '<select class="select" id="cal-project">' + UI.projectOptions(ctx.projectId, true) + '</select>' +
            '<select class="select" id="cal-status">' +
              '<option value="all">全部状态</option>' +
              UI.STATUS_ORDER.map(function (s) { return '<option value="' + s + '"' + (ctx.status === s ? ' selected' : '') + '>' + UI.TASK_STATUS[s].label + '</option>'; }).join('') +
            '</select>' +
            '<button class="btn btn-sm" id="cal-clear">' + UI.icon('refresh') + '清除全部筛选</button>' +
          '</div></div>' +
          '<div class="cal-panel"><div class="cal-panel-head">' + UI.icon('info') + '图例</div><div class="cal-panel-body">' +
            UI.STATUS_ORDER.slice(0, 5).map(function (s) {
              return '<div class="dl-item" style="margin-bottom:8px"><span class="dl-swatch" style="background:' + STATUS_DOT[s] + '"></span><span class="dl-label">' + UI.TASK_STATUS[s].label + '</span></div>';
            }).join('') +
          '</div></div>' +
        '</aside>' +
        '<section class="cal-main">' +
          '<div class="cal-toolbar">' +
            '<div class="segmented cal-scope-seg" id="cal-scope-seg" role="tablist" aria-label="日历视角">' +
              '<button type="button" data-cal-scope="team"' + (ctx.scope === 'team' ? ' class="active"' : '') + '>' + UI.icon('users') + '团队交付日历</button>' +
              '<button type="button" data-cal-scope="mine"' + (ctx.scope === 'mine' ? ' class="active"' : '') + '>' + UI.icon('user') + '我的工作日历</button>' +
            '</div>' +
            '<span class="cal-scope-hint" id="cal-scope-hint"></span>' +
            '<div class="grow"></div>' +
            '<button class="btn btn-icon" id="cal-prev" aria-label="上一月" title="上一月">' + UI.icon('chevronLeft') + '</button>' +
            '<button class="btn btn-icon" id="cal-next" aria-label="下一月" title="下一月">' + UI.icon('chevronRight') + '</button>' +
            '<div class="cal-title" id="cal-title"></div>' +
            '<button class="btn btn-sm" id="cal-today">' + UI.icon('target') + '今天</button>' +
            '<span class="tag tag-outline" id="cal-count-tag"></span>' +
          '</div>' +
          '<div class="cal-grid-wrap"><div class="cal-grid" id="cal-grid"></div></div>' +
        '</section>' +
        '<aside class="cal-side cal-right">' +
          '<div class="cal-panel"><div class="cal-panel-head" id="cal-agenda-head">' + UI.icon('calendarRange') + '当日议程</div>' +
            '<div class="cal-panel-body" id="cal-agenda"></div></div>' +
          '<div class="cal-panel"><div class="cal-panel-head">' + UI.icon('chart') + '成员在途负载（工时）</div>' +
            '<div class="cal-panel-body" id="cal-load"></div></div>' +
        '</aside>' +
      '</div>';
    UI.fillIcons(root);

    root.querySelector('#cal-prev').addEventListener('click', function () { shiftMonth(-1); });
    root.querySelector('#cal-next').addEventListener('click', function () { shiftMonth(1); });
    root.querySelector('#cal-today').addEventListener('click', goToday);
    root.querySelector('#cal-today-top').addEventListener('click', goToday);
    root.querySelector('#cal-new').addEventListener('click', function () {
      var day = ctx.selected;
      var target = day;
      /* round16：休息日不允许直接新建落到当天的工作任务，自动顺延到最近工作日 */
      if (!canScheduleOn(day)) {
        target = nextWorkday(day);
        UI.toast((DB.holidayAt(day) ? '法定节假日' : '周六日') + '不排工作任务，日期已自动顺延到最近工作日 ' + target, 'info', '非工作日');
      }
      UI.quickNewTask({ start: target, due: target });
    });
    root.querySelector('#cal-project').addEventListener('change', function (e) { ctx.projectId = e.target.value; reload(); });
    root.querySelector('#cal-status').addEventListener('change', function (e) { ctx.status = e.target.value; reload(); });
    root.querySelector('#cal-clear').addEventListener('click', function () {
      ctx.ownerId = 'all'; ctx.projectId = 'all'; ctx.status = 'all';
      root.querySelector('#cal-project').value = 'all';
      root.querySelector('#cal-status').value = 'all';
      reload();
    });
    root.querySelectorAll('#cal-scope-seg [data-cal-scope]').forEach(function (b) {
      b.addEventListener('click', function () {
        var scope = b.getAttribute('data-cal-scope');
        if (scope === ctx.scope) { return; }
        ctx.scope = scope;
        root.querySelectorAll('#cal-scope-seg [data-cal-scope]').forEach(function (x) { x.classList.toggle('active', x === b); });
        reload();
      });
    });
  }

  function shiftMonth(delta) {
    var d = new Date(ctx.year, ctx.month + delta, 1);
    ctx.year = d.getFullYear(); ctx.month = d.getMonth();
    paintCalendar();
  }
  function goToday() {
    ctx.year = 2026; ctx.month = 11; ctx.selected = DB.meta.today;
    paintCalendar(); paintAgenda();
  }

  function renderOwnerList() {
    var el = ctx.root.querySelector('#cal-owner-list');
    var hint = ctx.root.querySelector('#cal-scope-hint');
    var me = Auth.user();
    if (hint) {
      hint.innerHTML = ctx.scope === 'mine'
        ? UI.icon('shield') + '仅显示 <strong>' + UI.esc(me.name) + '</strong> 负责/参与的日程（' + UI.esc(me.roleLabel || '成员') + '）'
        : UI.icon('users') + '按负责人查看我可见项目的交付安排';
    }
    if (ctx.scope === 'mine') {
      var myCount = ctx.tasks.length;
      el.innerHTML = '<button class="filter-user active" data-owner="' + Auth.uid() + '">' +
        UI.avatar(Auth.uid(), 26) + '<span class="ellipsis">' + UI.esc(me.name) + '（我）</span><span class="fu-count">' + myCount + '</span></button>' +
        '<div class="cal-mine-note">' + UI.icon('lock') + '我的工作日历只统计你负责或参与、且项目在你可见范围内的任务；法定节假日不计工作时间。</div>';
      return;
    }
    var counts = {};
    ctx.tasks.forEach(function (t) { counts[t.ownerId] = (counts[t.ownerId] || 0) + 1; });
    var total = ctx.tasks.length;
    var html = '<button class="filter-user' + (ctx.ownerId === 'all' ? ' active' : '') + '" data-owner="all">' +
      '<span class="avatar avatar-26" data-av="all" style="background:var(--pine-700);color:#fff">全</span>全部负责人<span class="fu-count">' + total + '</span></button>';
    /* 团队视图仅列出在当前可见任务中出现或属于可见项目成员的人，避免泄露无权项目成员 */
    var visibleIds = {};
    Auth.visibleProjectIds().forEach(function (pid) {
      DB.projectMemberIds(pid).forEach(function (id) { visibleIds[id] = true; });
    });
    html += DB.users.filter(function (u) { return visibleIds[u.id]; }).map(function (u) {
      return '<button class="filter-user' + (ctx.ownerId === u.id ? ' active' : '') + '" data-owner="' + u.id + '">' +
        UI.avatar(u.id, 26) + '<span class="ellipsis">' + UI.esc(u.name) + '</span><span class="fu-count">' + (counts[u.id] || 0) + '</span></button>';
    }).join('');
    el.innerHTML = html;
    el.querySelectorAll('[data-owner]').forEach(function (b) {
      b.addEventListener('click', function () {
        ctx.ownerId = b.getAttribute('data-owner');
        el.querySelectorAll('.filter-user').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        reload();
      });
    });
  }

  function chipHtml(t, day) {
    var milestone = t.type === 'milestone';
    return '<div class="cal-chip ' + (milestone ? 'milestone-chip' : 'st-' + t.status) + '" ' +
      'data-task-id="' + t.id + '" data-from="' + day + '" role="button" tabindex="0" ' +
      'title="' + UI.esc(t.title) + '（点击查看详情，按住拖拽可平移计划日期）">' +
      (milestone ? UI.icon('diamond') : '') +
      '<span class="ellipsis">' + UI.esc(t.title) + '</span></div>';
  }

  function paintCalendar() {
    var grid = ctx.root.querySelector('#cal-grid');
    var title = ctx.root.querySelector('#cal-title');
    title.textContent = ctx.year + ' 年 ' + (ctx.month + 1) + ' 月';
    var first = new Date(ctx.year, ctx.month, 1);
    var offset = (first.getDay() + 6) % 7;
    var start = new Date(ctx.year, ctx.month, 1 - offset);
    var today = DB.meta.today;
    var html = WEEK.map(function (w, i) {
      return '<div class="cal-dow' + (i >= 5 ? ' weekend' : '') + '">周' + w + '</div>';
    }).join('');

    for (var i = 0; i < 42; i++) {
      var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      var day = ds(d);
      var other = d.getMonth() !== ctx.month;
      var dow = i % 7;
      var holiday = DB.holidayAt(day);
      var adjusted = DB.adjustedWorkdays && DB.adjustedWorkdays[day];
      var rest = restReason(day);
      var nonWork = rest.rest;
      /* tasksOn 在非工作日返回空数组：周末/节假日格不渲染任何任务 chip 与“还有 N 项” */
      var dayTasks = tasksOn(ctx.tasks, day);
      var shown = dayTasks.slice(0, 3);
      html += '<div class="cal-cell' + (other ? ' other-month' : '') + (day === today ? ' today' : '') + (day === ctx.selected ? ' selected' : '') + (dow >= 5 ? ' weekend-col' : '') + (holiday ? ' holiday-col' : '') + (nonWork ? ' rest-col' : ' work-col') + '" data-day="' + day + '">' +
        '<span class="cal-date">' + d.getDate() +
          (holiday ? '<em class="cal-holiday-badge" title="' + UI.esc(holiday.name) + '">' + UI.esc(holiday.name.slice(0, 2)) + '</em>'
                   : adjusted ? '<em class="cal-adjust-badge" title="调休工作日（周末补班，正常排任务）">班</em>'
                   : nonWork ? '<em class="cal-rest-badge" title="周六日休息，不排工作任务">休</em>' : '') +
        '</span>' +
        (nonWork ? '<span class="cal-rest-note' + (rest.holiday ? ' hol' : ' we') + '">' + UI.icon(rest.holiday ? 'calendar' : 'clock') + UI.esc(rest.note) + '</span>' : '') +
        shown.map(function (t) { return chipHtml(t, day); }).join('') +
        (dayTasks.length > 3 ? '<span class="cal-more" data-more="' + day + '">还有 ' + (dayTasks.length - 3) + ' 项…</span>' : '') +
      '</div>';
    }
    grid.innerHTML = html;
    ctx.root.querySelector('#cal-count-tag').textContent = '当前筛选 ' + ctx.tasks.length + ' 个任务';
    UI.fillIcons(grid);
    bindGrid(grid);
  }

  /* =====================================================================
   * 指针拖拽改期（Pointer Events 统一鼠标 / 触控笔 / 触摸）
   * - pointerdown 记录会话，移动超过阈值才正式进入拖拽（保留普通点击）
   * - 拖拽中：浮动 ghost 跟随指针，elementFromPoint 命中 .cal-cell 高亮
   * - pointerup：按 目标日 - 抓取日 得到平移天数，整体平移 start/due
   * - 触摸纵向手势不劫持（touch-action: pan-y），留给页面滚动
   * - ESC 取消；真正发生过拖拽后抑制本次兼容 click，避免误开详情
   * ===================================================================== */
  var drag = null;
  var moving = false;
  var suppressClickUntil = 0;
  var CLICK_GUARD_MS = 350;

  function bindGrid(grid) {
    /* #cal-grid 为持久节点（仅 innerHTML 重建），委托监听只注册一次，避免重绘累积 */
    if (!grid.__calPointerBound) {
      grid.__calPointerBound = true;
      grid.addEventListener('pointerdown', onGridPointerDown);
    }

    grid.querySelectorAll('.cal-chip').forEach(function (chip) {
      chip.addEventListener('click', function (e) {
        e.stopPropagation();
        if (Date.now() < suppressClickUntil) { e.preventDefault(); return; }
        UI.openTask(chip.getAttribute('data-task-id'));
      });
      /* 键盘可达：Enter / Space 打开任务详情（拖拽改期仍以指针为主） */
      chip.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
          e.preventDefault();
          e.stopPropagation();
          UI.openTask(chip.getAttribute('data-task-id'));
        }
      });
    });

    grid.querySelectorAll('.cal-more').forEach(function (m) {
      m.addEventListener('click', function (e) {
        e.stopPropagation();
        ctx.selected = m.getAttribute('data-more');
        paintCalendar(); paintAgenda();
        UI.toast('已在右侧展开 ' + ctx.selected + ' 的全部日程', 'info');
      });
    });

    grid.querySelectorAll('.cal-cell').forEach(function (cell) {
      cell.addEventListener('click', function () {
        if (Date.now() < suppressClickUntil) { return; }
        ctx.selected = cell.getAttribute('data-day');
        paintCalendar(); paintAgenda();
      });
    });
  }

  function onGridPointerDown(e) {
    if (drag || moving) { return; }
    if (e.pointerType === 'mouse' && e.button !== 0) { return; }
    var chip = e.target && e.target.closest ? e.target.closest('.cal-chip') : null;
    if (!chip || !e.currentTarget.contains(chip)) { return; }
    /* 阻止文本选择 / 原生拖拽等默认手势；不影响后续 click */
    e.preventDefault();
    var session = {
      grid: e.currentTarget,
      chip: chip,
      id: chip.getAttribute('data-task-id'),
      from: chip.getAttribute('data-from'),
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      armed: false,
      targetDay: null,
      ghost: null
    };
    drag = session;
    try { chip.setPointerCapture(e.pointerId); } catch (err) {}
    window.addEventListener('pointermove', onDragPointerMove, true);
    window.addEventListener('pointerup', onDragPointerUp, true);
    window.addEventListener('pointercancel', onDragPointerCancel, true);
    window.addEventListener('keydown', onDragKeyDown, true);
  }

  function onDragPointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) { return; }
    updateDrag(drag, e);
  }

  function onDragPointerUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) { return; }
    var s = drag;
    var wasArmed = s.armed;
    var targetDay = s.targetDay;
    var delta = targetDay ? diffDays(targetDay, s.from) : 0;
    drag = null;
    detachDragListeners();
    releaseCapture(s, e.pointerId);
    clearDragVisuals(s);

    if (!wasArmed) { return; } /* 未越过阈值 = 普通点击，交给 click 开详情 */
    e.preventDefault();
    e.stopPropagation();
    suppressClickUntil = Date.now() + CLICK_GUARD_MS;

    if (!targetDay || delta === 0 || moving) { return; }
    /* round16：禁止把任务拖到周六日 / 法定节假日（调休补班日除外） */
    if (!canScheduleOn(targetDay)) {
      UI.toast((DB.holidayAt(targetDay) ? '法定节假日' : '周六日') + '为非工作日，任务不能排到该日期', 'error', '无法改期');
      return;
    }
    var t = DB.task(s.id);
    if (!t) { return; }
    moving = true;
    var ns = addDays(t.start, delta);
    var nd = addDays(t.due, delta);
    API.moveTaskDate(t.id, ns, nd).then(function () {
      UI.toast('「' + t.title.slice(0, 16) + '…」已平移 ' + (delta > 0 ? '+' : '') + delta + ' 天（' + ns + ' ~ ' + nd + '）', 'success', '改期成功');
      reload();
    }).catch(function () {
      UI.toast('改期失败，请重试', 'error');
    }).then(function () { moving = false; });
  }

  function onDragPointerCancel(e) {
    if (!drag || e.pointerId !== drag.pointerId) { return; }
    cancelDragSession(true);
  }

  function onDragKeyDown(e) {
    if (e.key === 'Escape' && drag) {
      e.preventDefault();
      e.stopPropagation();
      cancelDragSession(true);
    }
  }

  function updateDrag(s, e) {
    s.x = e.clientX;
    s.y = e.clientY;
    var dx = e.clientX - s.startX;
    var dy = e.clientY - s.startY;

    if (!s.armed) {
      var threshold = s.pointerType === 'touch' ? 9 : 5;
      if (Math.hypot(dx, dy) < threshold) { return; }
      /* 触摸纵向滑动优先让给页面/网格滚动，不进入改期拖拽 */
      if (s.pointerType === 'touch' && Math.abs(dx) <= Math.abs(dy) + 2) {
        cancelDragSession(false);
        return;
      }
      armDrag(s);
    }

    e.preventDefault();

    /* ghost 为 pointer-events:none，elementFromPoint 可直接命中下层日期格 */
    var el = document.elementFromPoint(e.clientX, e.clientY);
    var cell = el && el.closest ? el.closest('.cal-cell') : null;
    if (cell && !s.grid.contains(cell)) { cell = null; }
    var day = cell ? cell.getAttribute('data-day') : null;

    if (day !== s.targetDay) {
      var prev = s.grid.querySelector('.cal-cell.drag-over,.cal-cell.drag-forbid');
      if (prev) { prev.classList.remove('drag-over', 'drag-forbid'); }
      s.targetDay = day;
      if (cell) { cell.classList.add(day && !canScheduleOn(day) ? 'drag-forbid' : 'drag-over'); }
    }
    renderGhost(s);
  }

  function armDrag(s) {
    s.armed = true;
    document.body.classList.add('cal-dragging');
    s.chip.classList.add('drag-source');
    var t = DB.task(s.id);
    var ghost = document.createElement('div');
    ghost.className = 'cal-drag-ghost';
    var color = (t && STATUS_DOT[t.status]) || '#128069';
    ghost.innerHTML =
      '<span class="cdg-dot" style="background:' + color + '"></span>' +
      '<span class="cdg-title">' + UI.esc(t ? t.title : '') + '</span>' +
      '<span class="cdg-delta zero">移动到目标日期</span>';
    document.body.appendChild(ghost);
    s.ghost = ghost;
    renderGhost(s);
  }

  function renderGhost(s) {
    if (!s.ghost) { return; }
    var delta = s.targetDay ? diffDays(s.targetDay, s.from) : 0;
    var label;
    if (!s.targetDay) {
      label = '移动到目标日期';
    } else if (delta === 0) {
      label = '放回 ' + s.targetDay.slice(5).replace('-', '/');
    } else {
      label = (delta > 0 ? '+' + delta : String(delta)) + ' 天 · ' + s.targetDay.slice(5).replace('-', '/');
    }
    var badge = s.ghost.querySelector('.cdg-delta');
    badge.textContent = label;
    badge.classList.toggle('zero', !s.targetDay || delta === 0);

    var w = s.ghost.offsetWidth || 230;
    var h = s.ghost.offsetHeight || 38;
    var left = s.x + 15;
    var top = s.y + 14;
    if (left + w > window.innerWidth - 8) { left = s.x - w - 12; }
    if (top + h > window.innerHeight - 8) { top = s.y - h - 12; }
    s.ghost.style.left = Math.max(8, left) + 'px';
    s.ghost.style.top = Math.max(8, top) + 'px';
  }

  function cancelDragSession(lockClick) {
    if (!drag) { return; }
    var s = drag;
    drag = null;
    detachDragListeners();
    releaseCapture(s, s.pointerId);
    clearDragVisuals(s);
    if (lockClick && s.armed) { suppressClickUntil = Date.now() + CLICK_GUARD_MS; }
  }

  function detachDragListeners() {
    window.removeEventListener('pointermove', onDragPointerMove, true);
    window.removeEventListener('pointerup', onDragPointerUp, true);
    window.removeEventListener('pointercancel', onDragPointerCancel, true);
    window.removeEventListener('keydown', onDragKeyDown, true);
  }

  function releaseCapture(s, pointerId) {
    try {
      if (s.chip && s.chip.hasPointerCapture && s.chip.hasPointerCapture(pointerId)) {
        s.chip.releasePointerCapture(pointerId);
      }
    } catch (err) {}
  }

  function clearDragVisuals(s) {
    document.body.classList.remove('cal-dragging');
    if (s.chip) { s.chip.classList.remove('drag-source'); }
    if (s.grid) {
      s.grid.querySelectorAll('.cal-cell.drag-over,.cal-cell.drag-forbid').forEach(function (c) { c.classList.remove('drag-over', 'drag-forbid'); });
    }
    if (s.ghost && s.ghost.parentNode) { s.ghost.parentNode.removeChild(s.ghost); }
    s.ghost = null;
  }

  function paintAgenda() {
    var head = ctx.root.querySelector('#cal-agenda-head');
    var box = ctx.root.querySelector('#cal-agenda');
    var d = parse(ctx.selected);
    var hol = DB.holidayAt(ctx.selected);
    var adjusted = DB.adjustedWorkdays && DB.adjustedWorkdays[ctx.selected];
    var restInfo = restReason(ctx.selected);
    var nonWork = restInfo.rest;
    head.innerHTML = UI.icon('calendarRange') + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 · 周' + WEEK[(d.getDay() + 6) % 7] +
      (ctx.selected === DB.meta.today ? ' <span class="tag tag-green" style="margin-left:6px">今天</span>' : '') +
      (hol ? ' <span class="tag tag-red" style="margin-left:6px">法定节假日 · ' + UI.esc(hol.name) + '</span>'
           : adjusted ? ' <span class="tag tag-amber" style="margin-left:6px">调休工作日</span>'
           : nonWork ? ' <span class="tag tag-outline" style="margin-left:6px">周末休息</span>' : '');
    /* round16：休息日议程不显示任何工作任务（tasksOn 本身也返回空，这里给出明确规则说明） */
    if (nonWork) {
      box.innerHTML = '<div class="cal-agenda-rest">' +
        '<div class="car-ico' + (restInfo.holiday ? ' hol' : ' we') + '">' + UI.icon(restInfo.holiday ? 'calendar' : 'clock') + '</div>' +
        '<div class="car-title">' + UI.esc(restInfo.holiday ? restInfo.label + ' · 法定节假日' : '周六日 · 休息日') + '</div>' +
        '<div class="car-desc">' + (restInfo.holiday
          ? '按国务院办公厅节假日安排与公司工作日历，法定节假日不计工作时间，工作日历不在此日展示或编排任务。'
          : '周六、周日不安排工作任务；若逢调休补班，该周末将自动按工作日显示并允许排期。') + '</div>' +
        '<div class="car-next">最近工作日：<strong>' + nextWorkday(ctx.selected) + '</strong></div>' +
      '</div>';
      UI.fillIcons(box);
      return;
    }
    var list = tasksOn(ctx.tasks, ctx.selected);
    if (!list.length) {
      box.innerHTML = UI.empty('calendar', '当日暂无任务安排',
        '工作日可拖拽其他日期的任务到这一天，或点击右上角「新建日程任务」');
      UI.fillIcons(box);
      return;
    }
    box.innerHTML = list.map(function (t) {
      return '<div class="agenda-item" data-task-drawer="' + t.id + '">' +
        '<span class="ag-dot" style="background:' + STATUS_DOT[t.status] + '"></span>' +
        '<div class="grow"><div class="ag-title">' + UI.esc(t.title) + '</div>' +
        '<div class="ag-meta">' + UI.esc((DB.user(t.ownerId) || {}).name || '未分配') + ' · ' + UI.esc(t.wbs || t.code) + ' · ' +
          (t.start === ctx.selected && t.due === ctx.selected ? '当日截止' : t.due === ctx.selected ? '截止日' : '区间进行中') +
          (isOverdue(t) ? ' · <span style="color:var(--red-700);font-weight:700">已逾期</span>' : '') +
        '</div></div>' + UI.icon('chevronRight') + '</div>';
    }).join('');
    UI.fillIcons(box);
  }

  function isOverdue(t) { return t.due < DB.meta.today && ['not_started', 'in_progress', 'in_review', 'paused'].indexOf(t.status) >= 0; }

  function paintLoad() {
    var box = ctx.root.querySelector('#cal-load');
    var map = {};
    ctx.tasks.filter(function (t) { return t.status !== 'done' && t.status !== 'cancelled'; }).forEach(function (t) {
      if (!map[t.ownerId]) { map[t.ownerId] = { hours: 0, count: 0 }; }
      map[t.ownerId].hours += Number(t.estimateHours) || 0;
      map[t.ownerId].count += 1;
    });
    /* 负载为未完成任务预估工时口径（绝对值大），按相对最大值分档，避免全部误报过载 */
    var rows = Object.keys(map).map(function (id) { return { id: id, hours: map[id].hours, count: map[id].count }; })
      .sort(function (a, b) { return b.hours - a.hours; });
    var max = rows.length ? rows[0].hours : 1;
    box.innerHTML = rows.map(function (r) {
      var ratio = r.hours / max;
      var tone = ratio >= 0.92 ? ' tone-red' : ratio >= 0.72 ? ' tone-amber' : '';
      return '<div class="load-bar-row"><div class="load-bar-top"><span class="lb-name">' + UI.avatar(r.id, 22) + UI.esc((DB.user(r.id) || {}).name || '未知') + '</span>' +
        '<span class="lb-val">' + r.hours + 'h / ' + r.count + ' 任务</span></div>' +
        '<div class="progress" style="height:7px"><div class="progress-fill' + tone + '" style="width:' + Math.max(6, Math.round(ratio * 100)) + '%"></div></div></div>';
    }).join('') || '<div class="tiny muted">当前筛选下暂无负载数据</div>';
  }

  async function reload() {
    ctx.tasks = await loadTasks();
    if (!ctx.root || !document.body.contains(ctx.root)) { return; }
    renderOwnerList();
    paintCalendar();
    paintAgenda();
    paintLoad();
  }

  global.PM_VIEWS.calendar = {
    title: '日历',
    render: async function (root, params) {
      params = params || {};
      var _role = Auth.user() && Auth.user().role;
      var _defaultMine = !Auth.isPMO() && _role !== 'pm';
      /* Round24：项目聚合壳可通过 params.project 预选项目 */
      var _projectId = (params.project && Auth.visibleProjectIds().indexOf(params.project) >= 0) ? params.project : 'all';
      ctx = { root: root, year: 2026, month: 11, selected: DB.meta.today, ownerId: 'all', projectId: _projectId, status: 'all', scope: _defaultMine ? 'mine' : 'team', tasks: [] };
      renderShell(root);
      root.querySelector('#cal-grid').innerHTML = '<div style="grid-column:1/-1;padding:30px">' + UI.viewLoading('正在编排日历…') + '</div>';
      ctx.tasks = await loadTasks();
      renderOwnerList();
      paintCalendar();
      paintAgenda();
      paintLoad();
    },
    onDataChanged: function () { if (ctx && ctx.root && document.body.contains(ctx.root)) { reload(); } }
  };
})(window);
