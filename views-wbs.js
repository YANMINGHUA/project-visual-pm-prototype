/* =====================================================================
 * views-wbs.js — #/wbs WBS 任务
 * 项目选择 / 三级树表展开折叠 / 行内新建子任务 / 树+看板 / 看板拖拽改状态
 * ===================================================================== */
(function (global) {
  'use strict';
  var UI = global.PM_UI, API = global.PM_API, DB = global.PM_DB, Auth = global.PM_AUTH;
  global.PM_VIEWS = global.PM_VIEWS || {};

  var ctx = null;
  var qTimer = null;
  var STATUS_HEX = {
    not_started: '#94A3B8', in_progress: '#2563EB', in_review: '#D97706',
    done: '#128069', paused: '#7C3AED', cancelled: '#CBD5E1'
  };

  function isOverdue(t) {
    return t.due < DB.meta.today && ['not_started', 'in_progress', 'in_review', 'paused'].indexOf(t.status) >= 0;
  }

  /* ---------------- 树表筛选 ---------------- */
  function defaultFilters() {
    return { q: '', owner: 'all', status: 'all', priority: 'all', overdue: false };
  }

  function isFilterActive() {
    var f = ctx.filters;
    return !!f && (!!f.q.trim() || f.owner !== 'all' || f.status !== 'all' ||
      f.priority !== 'all' || f.overdue);
  }

  function matchFilter(t, f) {
    var q = f.q.trim().toLowerCase();
    if (q) {
      var hay = (t.title + ' ' + (t.wbs || '') + ' ' + (t.code || '')).toLowerCase();
      if (hay.indexOf(q) < 0) { return false; }
    }
    if (f.owner !== 'all' && t.ownerId !== f.owner) { return false; }
    if (f.status !== 'all' && t.status !== f.status) { return false; }
    if (f.priority !== 'all' && t.priority !== f.priority) { return false; }
    if (f.overdue && !isOverdue(t)) { return false; }
    return true;
  }

  /* 命中任务连同其全部祖先链一起保留，保证筛选结果仍保持 WBS 层级完整 */
  function filterWithAncestors(tasks, f) {
    var byId = {};
    tasks.forEach(function (t) { byId[t.id] = t; });
    var keep = {};
    tasks.forEach(function (t) {
      if (!matchFilter(t, f)) { return; }
      var cur = t;
      while (cur && !keep[cur.id]) {
        keep[cur.id] = true;
        cur = cur.parentId ? byId[cur.parentId] : null;
      }
    });
    return tasks.filter(function (t) { return keep[t.id]; });
  }

  /* ---------------- 树表 ---------------- */
  function visibleTasks(tasks, ignoreCollapse) {
    var byParent = {};
    tasks.forEach(function (t) {
      var key = t.parentId || '__root__';
      (byParent[key] = byParent[key] || []).push(t);
    });
    var out = [];
    function walk(parentKey) {
      (byParent[parentKey] || []).forEach(function (t) {
        out.push(t);
        if (ignoreCollapse || !ctx.collapsed.has(t.id)) { walk(t.id); }
      });
    }
    walk('__root__');
    return out;
  }

  function treeRow(t) {
    var hasChildren = DB.childrenOf(t.id).length > 0;
    /* 筛选期间强制展开命中链路，箭头统一按展开态展示且禁用，避免与真实折叠态串扰 */
    var filterOn = isFilterActive();
    var collapsed = !filterOn && ctx.collapsed.has(t.id);
    var overdue = isOverdue(t);
    var pad = (t.level - 1) * 20;
    var caretTitle = filterOn ? '筛选期间自动展开全部命中层级，重置筛选后可手动折叠' : (collapsed ? '展开子任务' : '折叠子任务');
    return '<tr class="level-' + t.level + (t.status === 'done' ? ' row-done' : '') + (overdue ? ' row-overdue' : '') + '" data-task-drawer="' + t.id + '" style="cursor:pointer">' +
      '<td><div class="wbs-title-cell" style="padding-left:' + pad + 'px">' +
        (hasChildren
          ? '<button class="caret-btn' + (collapsed ? ' collapsed' : '') + '" data-caret="' + t.id + '"' + (filterOn ? ' disabled' : '') + ' title="' + caretTitle + '" aria-label="展开折叠">' + UI.icon('chevronDown') + '</button>'
          : '<span class="caret-spacer"></span>') +
        UI.typeIcon(t.type) +
        '<span class="wbs-code-cell">' + UI.esc(t.wbs || '') + '</span>' +
        '<span class="wbs-title-text">' + UI.esc(t.title) + '</span>' +
        (t.syncStatus === 'failed' ? '<span class="tag tag-red" title="飞书同步失败" style="height:19px;font-size:10.5px">同步失败</span>' : '') +
        (t.dependencies && t.dependencies.length ? '<span title="有 ' + t.dependencies.length + ' 个前置依赖" style="color:var(--ink-400);display:inline-flex;flex:none">' + UI.icon('link', 'svg-ico') + '</span>' : '') +
      '</div></td>' +
      '<td><div class="row-flex">' + UI.avatar(t.ownerId, 26) + '<span class="small ellipsis">' + UI.esc(DB.user(t.ownerId).name) + '</span></div></td>' +
      '<td>' + UI.statusTag(t.status) + '</td>' +
      '<td>' + UI.priorityTag(t.priority) + '</td>' +
      '<td><div class="due-cell' + (overdue ? '' : ' muted') + '">' + UI.dateShort(t.start) + ' → ' + UI.dateShort(t.due) + (overdue ? '<div class="tiny" style="color:var(--red-600)">逾期 ' + (Math.round((new Date(DB.meta.today) - new Date(t.due)) / 86400000)) + ' 天</div>' : '') + '</div></td>' +
      '<td><div class="row-flex">' + UI.progressBar(t.progress) + '<span class="progress-text">' + t.progress + '%</span></div></td>' +
      '<td class="mono small muted">' + (t.spentHours || 0) + '/' + (t.estimateHours || 0) + 'h</td>' +
      '<td class="right"><button class="btn btn-xs btn-ghost subtask-add" data-add-sub="' + t.id + '" title="为该任务新建子任务">' + UI.icon('plus') + '子任务</button></td>' +
    '</tr>';
  }

  function filterBarHtml(f) {
    return '<div class="wbs-filter-bar">' +
      '<div class="wf-search">' +
        '<span class="wf-ico">' + UI.icon('search') + '</span>' +
        '<input class="input" id="wf-q" maxlength="40" placeholder="筛选任务名称 / WBS 编码" value="' + UI.esc(f.q) + '" />' +
      '</div>' +
      '<select class="select" id="wf-owner" title="按负责人筛选">' +
        '<option value="all">全部负责人</option>' + UI.userOptions(f.owner === 'all' ? null : f.owner) +
      '</select>' +
      '<select class="select" id="wf-status" title="按状态筛选">' +
        '<option value="all">全部状态</option>' + UI.statusOptions(f.status === 'all' ? null : f.status) +
      '</select>' +
      '<select class="select" id="wf-priority" title="按优先级筛选">' +
        '<option value="all">全部优先级</option>' + UI.priorityOptions(f.priority === 'all' ? null : f.priority) +
      '</select>' +
      '<button class="wf-toggle' + (f.overdue ? ' active' : '') + '" id="wf-overdue" type="button" aria-pressed="' + f.overdue + '" title="仅显示已逾期任务">' +
        UI.icon('clock') + '<span>仅看逾期</span></button>' +
      '<button class="btn btn-xs wf-reset" id="wf-reset" type="button">' + UI.icon('refresh') + '重置</button>' +
    '</div>';
  }

  /* round17：WBS 树表固定表头 + 表体内部滚动。
     按表格在文档中的绝对位置动态计算 max-height，使表底距视口底部留 20px；
     筛选条换行、窗口缩放、折叠/展开重绘后都会重新测量，避免写死像素。 */
  var wbsResizeBound = false;
  function syncTreeScroll(card) {
    var wrap = card && card.querySelector ? card.querySelector('.table-wrap') : null;
    if (!wrap) { return; }
    var GAP = 20;
    var rect = wrap.getBoundingClientRect();
    var topAbs = rect.top + window.pageYOffset;
    var maxH = window.innerHeight + window.pageYOffset - topAbs - GAP;
    maxH = Math.max(260, Math.round(maxH));
    wrap.style.maxHeight = maxH + 'px';
    /* 反馈修正：若全局页脚/祖先内边距把文档撑出视口，按溢出量收缩表体，
       保证 1080p 下页面本身不再出现纵向滚动（最小 260px 兜底）。 */
    var overflow = document.documentElement.scrollHeight - window.innerHeight;
    if (overflow > 2 && maxH > 260) {
      wrap.style.maxHeight = Math.max(260, Math.round(maxH - (overflow - 2))) + 'px';
    }
    if (!wrap.__wbsScrollBound) {
      wrap.__wbsScrollBound = true;
      wrap.addEventListener('scroll', function () {
        wrap.classList.toggle('is-scrolled', wrap.scrollTop > 2);
      }, { passive: true });
    }
    if (!wbsResizeBound) {
      wbsResizeBound = true;
      window.addEventListener('resize', function () {
        var cur = document.querySelector('.wbs-tree-card .table-wrap');
        if (cur) { syncTreeScroll(document.querySelector('.wbs-tree-card')); }
      });
    }
  }

  function renderTree(card, tasks) {
    var filtering = isFilterActive();
    var filtered = filtering ? filterWithAncestors(tasks, ctx.filters) : tasks;
    /* 筛选期间强制展开命中链路，忽略手动折叠态；无筛选时保持原有折叠行为 */
    var list = visibleTasks(filtered, filtering);
    card.className = 'card flush wbs-tree-card reveal';

    var subText = filtering
      ? DB.project(ctx.projectId).code + ' · 共 ' + tasks.length + ' 个节点 · 筛选命中 ' + list.length + ' 行（含层级祖先）'
      : DB.project(ctx.projectId).code + ' · 共 ' + tasks.length + ' 个节点 · 当前展示 ' + list.length + ' 行';

    var bodyHtml;
    if (tasks.length === 0) {
      bodyHtml = '<div style="padding:6px 18px 24px">' + UI.empty('wbs', '该项目还没有 WBS 任务', '从首个一级阶段 / 任务开始分解，再为其添加子任务、负责人、排期与依赖',
            '<button class="btn btn-primary btn-sm" id="wbs-empty-new">' + UI.icon('plus') + '新建首个任务</button>') + '</div>';
    } else if (list.length === 0) {
      bodyHtml = '<div class="wbs-filter-empty">' + UI.empty('filter', '没有符合筛选条件的任务', '当前筛选组合下无匹配的 WBS 节点，可重置筛选后查看全部任务',
            '<button class="btn btn-primary btn-sm" id="wf-empty-reset">' + UI.icon('refresh') + '清空筛选条件</button>') + '</div>';
    } else {
      bodyHtml = '<div class="table-wrap"><table class="data-table wbs-table"><thead><tr>' +
        '<th style="min-width:400px">任务 / WBS 编码</th><th style="width:132px">负责人</th><th style="width:96px">状态</th><th style="width:88px">优先级</th>' +
        '<th style="width:158px">计划周期</th><th style="width:158px">进度</th><th style="width:92px">工时</th><th style="width:92px" class="right">操作</th>' +
      '</tr></thead><tbody>' + list.map(treeRow).join('') + '</tbody></table></div>';
    }

    card.innerHTML =
      '<div class="card-head"><div class="card-title">' + UI.icon('wbs') + 'WBS 工作分解结构' +
        '<span class="card-sub">' + subText + '</span></div>' +
        '<div class="card-extra">' +
          '<button class="btn btn-xs" id="wbs-expand-all">' + UI.icon('list') + '全部展开</button>' +
          '<button class="btn btn-xs" id="wbs-collapse-all">' + UI.icon('menu') + '全部折叠</button>' +
        '</div></div>' +
      filterBarHtml(ctx.filters) +
      bodyHtml;
    UI.fillIcons(card);

    /* round17：表头固定、表体内部滚动；两帧后再测一次，兜住图标/字体导致的行高变化 */
    syncTreeScroll(card);
    requestAnimationFrame(function () { requestAnimationFrame(function () { syncTreeScroll(card); }); });

    var emptyNewBtn = card.querySelector('#wbs-empty-new');
    if (emptyNewBtn) {
      emptyNewBtn.addEventListener('click', function () { openTaskModal({ projectId: ctx.projectId }); });
    }

    card.querySelector('#wbs-expand-all').addEventListener('click', function () {
      ctx.collapsed.clear(); paint();
    });
    card.querySelector('#wbs-collapse-all').addEventListener('click', function () {
      ctx.collapsed = new Set(tasks.filter(function (t) { return DB.childrenOf(t.id).length > 0 && t.level < 2; }).map(function (t) { return t.id; }));
      paint();
    });
    card.querySelectorAll('[data-caret]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (isFilterActive()) { return; }
        var id = btn.getAttribute('data-caret');
        if (ctx.collapsed.has(id)) { ctx.collapsed.delete(id); } else { ctx.collapsed.add(id); }
        paint();
      });
    });
    card.querySelectorAll('[data-add-sub]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        openTaskModal({ projectId: ctx.projectId, parentId: btn.getAttribute('data-add-sub') });
      });
    });

    /* ---- 筛选条交互 ---- */
    function resetFilters() {
      ctx.filters = defaultFilters();
      paint();
    }
    var resetBtn = card.querySelector('#wf-reset');
    if (resetBtn) { resetBtn.addEventListener('click', resetFilters); }
    var emptyResetBtn = card.querySelector('#wf-empty-reset');
    if (emptyResetBtn) { emptyResetBtn.addEventListener('click', resetFilters); }

    var ownerSel = card.querySelector('#wf-owner');
    if (ownerSel) {
      ownerSel.addEventListener('change', function () { ctx.filters.owner = ownerSel.value; paint(); });
    }
    var statusSel = card.querySelector('#wf-status');
    if (statusSel) {
      statusSel.addEventListener('change', function () { ctx.filters.status = statusSel.value; paint(); });
    }
    var prioritySel = card.querySelector('#wf-priority');
    if (prioritySel) {
      prioritySel.addEventListener('change', function () { ctx.filters.priority = prioritySel.value; paint(); });
    }
    var overdueBtn = card.querySelector('#wf-overdue');
    if (overdueBtn) {
      overdueBtn.addEventListener('click', function () {
        ctx.filters.overdue = !ctx.filters.overdue;
        paint();
      });
    }
    var qInput = card.querySelector('#wf-q');
    if (qInput) {
      qInput.addEventListener('input', function () {
        clearTimeout(qTimer);
        var v = qInput.value;
        var pos = qInput.selectionStart;
        qTimer = setTimeout(function () {
          ctx.filters.q = v;
          /* paint 整卡重建，需在重绘后把焦点与光标恢复到搜索框，避免连续输入失焦 */
          paint().then(function () {
            var el = ctx.root.querySelector('#wf-q');
            if (el) {
              el.focus();
              try { el.setSelectionRange(pos, pos); } catch (err) {}
            }
          });
        }, 260);
      });
    }
  }

  /* ---------------- 看板 ---------------- */
  function renderKanban(card, tasks) {
    card.className = '';
    var cols = UI.STATUS_ORDER.map(function (status) {
      var items = tasks.filter(function (t) { return t.status === status; });
      var meta = UI.TASK_STATUS[status];
      return '<div class="kanban-col" data-status="' + status + '">' +
        '<div class="kcol-head"><span class="kcol-dot" style="background:' + STATUS_HEX[status] + '"></span>' +
          '<span class="kcol-title">' + meta.label + '</span><span class="kcol-count">' + items.length + '</span>' +
          '<button class="kcol-add" data-kadd="' + status + '" title="在该列新建任务">' + UI.icon('plus') + '</button></div>' +
        '<div class="kanban-cards" data-dropzone="' + status + '">' +
          items.map(kanbanCard).join('') +
          (items.length ? '' : '<div class="tiny muted" style="text-align:center;padding:18px 6px;border:1px dashed var(--line-strong);border-radius:11px">拖拽任务到此处</div>') +
        '</div></div>';
    }).join('');
    card.innerHTML = '<div class="kanban reveal">' + cols + '</div>';
    UI.fillIcons(card);
    bindDnD(card);
    card.querySelectorAll('[data-kadd]').forEach(function (b) {
      b.addEventListener('click', function () { openTaskModal({ projectId: ctx.projectId, status: b.getAttribute('data-kadd') }); });
    });
    card.querySelectorAll('.kcard').forEach(function (el) {
      el.addEventListener('click', function () { UI.openTask(el.getAttribute('data-task-id')); });
    });
  }

  function kanbanCard(t) {
    var overdue = isOverdue(t);
    return '<div class="kcard" draggable="true" data-task-id="' + t.id + '">' +
      '<div class="kcard-top"><span class="kcard-wbs">' + UI.esc(t.wbs || t.code) + '</span>' +
        '<span class="kcard-pri">' + UI.priorityTag(t.priority) + '</span></div>' +
      '<div class="kcard-title">' + UI.esc(t.title) + '</div>' +
      '<div class="kcard-foot"><div class="kcard-meta">' +
        '<span class="kcard-due' + (overdue ? ' overdue' : '') + '">' + UI.icon('calendar') + UI.dateShort(t.due) + '</span>' +
        '<span>' + UI.avatar(t.ownerId, 22) + '</span>' +
        (t.checklist && t.checklist.length ? '<span>' + UI.icon('checkCircle') + t.checklist.filter(function (c) { return c.done; }).length + '/' + t.checklist.length + '</span>' : '') +
      '</div></div></div>';
  }

  var dragId = null;
  function bindDnD(card) {
    card.querySelectorAll('.kcard[draggable="true"]').forEach(function (el) {
      el.addEventListener('dragstart', function (e) {
        dragId = el.getAttribute('data-task-id');
        el.classList.add('dragging');
        try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); } catch (err) {}
      });
      el.addEventListener('dragend', function () {
        el.classList.remove('dragging');
        card.querySelectorAll('.kanban-col.drag-over').forEach(function (c) { c.classList.remove('drag-over'); });
        dragId = null;
      });
    });
    card.querySelectorAll('.kanban-col').forEach(function (col) {
      col.addEventListener('dragover', function (e) { e.preventDefault(); col.classList.add('drag-over'); e.dataTransfer.dropEffect = 'move'; });
      col.addEventListener('dragleave', function (e) { if (!col.contains(e.relatedTarget)) { col.classList.remove('drag-over'); } });
      col.addEventListener('drop', function (e) {
        e.preventDefault();
        col.classList.remove('drag-over');
        var id = dragId || (function () { try { return e.dataTransfer.getData('text/plain'); } catch (err) { return null; } })();
        var status = col.getAttribute('data-status');
        var t = DB.task(id);
        if (!t || t.status === status) { return; }
        var cards = card.querySelector('.kanban');
        cards.style.pointerEvents = 'none';
        API.setTaskStatus(id, status).then(function () {
          UI.toast('「' + t.title.slice(0, 18) + (t.title.length > 18 ? '…' : '') + '」已移动到「' + UI.TASK_STATUS[status].label + '」');
          paint();
          if (global.PM_APP && PM_APP.refreshBadges) { PM_APP.refreshBadges(); }
        }).catch(function () {
          cards.style.pointerEvents = '';
          UI.toast('状态更新失败，请重试', 'error');
        });
      });
    });
  }

  /* ---------------- 新建任务模态框 ---------------- */
  function openTaskModal(preset) {
    preset = preset || {};
    var pid = preset.projectId || ctx.projectId;
    function parentOptions(projectId, selected) {
      var tasks = DB.tasksOf(projectId).filter(function (t) { return t.level < 3 && t.type !== 'milestone'; });
      return '<option value="">作为 WBS 一级节点</option>' + tasks.map(function (t) {
        return '<option value="' + t.id + '"' + (t.id === selected ? ' selected' : '') + '>' +
          new Array(t.level).join('　') + UI.esc(t.wbs) + ' ' + UI.esc(t.title.slice(0, 26)) + '</option>';
      }).join('');
    }
    var modal = UI.openModal({
      title: '新建 WBS 任务',
      icon: 'plus',
      subtitle: '创建后写入 Mock 数据并立即出现在树 / 看板中，可在任务抽屉继续维护',
      width: 'wide',
      body: '<form id="wbs-task-form" novalidate><div class="form-grid">' +
        UI.field('所属项目', '<select class="select" name="projectId" id="tf-project">' + UI.projectOptions(pid) + '</select>', { required: true }) +
        UI.field('父任务', '<select class="select" name="parentId" id="tf-parent">' + parentOptions(pid, preset.parentId) + '</select>', { hint: '不选则创建一级阶段' }) +
        UI.field('任务标题', '<input class="input" name="title" maxlength="60" placeholder="例如：完成审批中心批量同意交互" />', { required: true, cls: 'span-2' }) +
        UI.field('负责人 Owner', '<select class="select" name="ownerId">' + UI.userOptions('u01') + '</select>', { required: true }) +
        UI.field('优先级', '<select class="select" name="priority">' + UI.priorityOptions(preset.priority || 'medium') + '</select>') +
        UI.field('初始状态', '<select class="select" name="status">' + UI.statusOptions(preset.status || 'not_started') + '</select>') +
        UI.field('任务类型', '<select class="select" name="type"><option value="task">任务</option><option value="phase">阶段</option><option value="subtask">子任务</option><option value="milestone">里程碑（零工期）</option></select>') +
        UI.field('开始日期', '<input class="input" type="date" name="start" value="' + DB.meta.today + '" />', { required: true }) +
        UI.field('截止日期', '<input class="input" type="date" name="due" value="' + DB.meta.today + '" />', { required: true }) +
        UI.field('预估工时（h）', '<input class="input" type="number" name="estimateHours" min="0" step="0.5" value="8" />') +
        '</div></form>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="tf-submit">' + UI.icon('check') + '创建任务</button>',
      onMount: function (el, api) {
        var pSel = el.querySelector('#tf-project');
        var parSel = el.querySelector('#tf-parent');
        pSel.addEventListener('change', function () { parSel.innerHTML = parentOptions(pSel.value); });
        el.querySelector('#tf-submit').addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          var form = el.querySelector('#wbs-task-form');
          var data = UI.validate(form, {
            projectId: [{ required: true, msg: '请选择项目' }],
            title: [{ required: true, msg: '请输入任务标题' }, { minLen: 3, msg: '标题至少 3 个字符' }],
            ownerId: [{ required: true, msg: '请选择负责人' }],
            start: [{ required: true, msg: '请选择开始日期' }],
            due: [{ required: true, msg: '请选择截止日期' }, { test: function (v, d) { return !d.start || v >= d.start; }, msg: '截止日期不能早于开始日期' }],
            estimateHours: [{ test: function (v) { return v === '' || Number(v) >= 0; }, msg: '工时不能为负' }]
          });
          if (!data) { UI.toast('请修正表单中标红的字段', 'error', '校验未通过'); return; }
          /* round28：观察者对项目只读，禁止新建任务 */
          if (global.PM_AUTH && PM_AUTH.projectRole(data.projectId) === 'viewer') {
            UI.toast('你是该项目观察者，仅可查看，无法新建任务', 'error', '权限不足');
            return;
          }
          UI.withLoading(btn, async function () {
            var t = await API.createTask(data);
            UI.toast('任务 ' + t.wbs + ' 已创建：' + t.title);
            api.close();
            ctx.projectId = data.projectId;
            /* 弹窗内可改选所属项目，需同步工具栏下拉，避免下拉与看板 / 树数据不一致 */
            var projSel = ctx.root.querySelector('#wbs-project');
            if (projSel && projSel.value !== data.projectId) { projSel.value = data.projectId; }
            if (ctx.collapsed.has(data.parentId)) { ctx.collapsed.delete(data.parentId); }
            paint();
          });
        });
      }
    });
    return modal;
  }

  /* ---------------- 渲染主流程 ---------------- */
  async function paint() {
    var root = ctx.root;
    var toolbar = root.querySelector('#wbs-toolbar');
    var host = root.querySelector('#wbs-mode-host');
    var projectId = ctx.projectId;
    var tasks;
    try {
      tasks = await API.getWbs(projectId);
    } catch (err) {
      if (ctx && ctx.projectId === projectId) {
        host.innerHTML = '<div class="card card-pad" style="margin-top:8px">' +
          UI.empty('shield', '无权访问该项目', (err && err.message) || '当前身份不是该项目组成员，仅可查看自己参与的项目',
            '<button class="btn btn-primary" data-hash="#/wbs">返回我的 WBS</button>') + '</div>';
        UI.fillIcons(host);
      }
      return;
    }
    if (!ctx || ctx.projectId !== projectId) { return; }
    if (ctx.mode === 'tree') {
      renderTree(host, tasks);
    } else {
      renderKanban(host, tasks);
    }
    UI.fillIcons(toolbar);
  }

  global.PM_VIEWS.wbs = {
    title: 'WBS 任务',
    render: async function (root, params) {
      params = params || {};
      /* round15：默认进入当前身份可见的第一个项目；越权直链回退到可见项目并提示 */
      var visibleIds = Auth.visibleProjectIds();
      var wanted = params.project;
      var initialPid = (wanted && visibleIds.indexOf(wanted) >= 0) ? wanted : visibleIds[0];
      ctx = {
        root: root,
        projectId: initialPid,
        mode: params.mode === 'kanban' ? 'kanban' : 'tree',
        collapsed: new Set(),
        filters: defaultFilters()
      };
      if (wanted && wanted !== initialPid) {
        /* 同步地址栏，避免刷新后重复命中越权回退 */
        try { global.history.replaceState(null, '', '#/wbs?project=' + initialPid); } catch (e) {}
        setTimeout(function () {
          UI.toast('你无权访问项目 ' + wanted + '（仅该项目组成员可见），已自动切换到 ' + initialPid, 'info', '访问受限');
        }, 350);
      }
      root.innerHTML =
        UI.pageHead({
          icon: 'wbs', title: 'WBS 任务分解与看板',
          sub: '三级 WBS · 负责人 / 状态 / 优先级 / 依赖 / 检查清单全维护，拖拽看板即可流转状态',
          actions: '<button class="btn" id="wbs-export">' + UI.icon('download') + '导出 WBS</button>' +
            '<button class="btn btn-primary" id="wbs-new">' + UI.icon('plus') + '新建任务</button>'
        }) +
        '<div class="wbs-toolbar" id="wbs-toolbar">' +
          '<select class="select" id="wbs-project" style="min-width:300px;height:38px">' + UI.projectOptions(ctx.projectId) + '</select>' +
          '<div class="segmented" id="wbs-mode-seg">' +
            '<button data-mode="tree" class="' + (ctx.mode === 'tree' ? 'active' : '') + '">' + UI.icon('list') + '树形 WBS</button>' +
            '<button data-mode="kanban" class="' + (ctx.mode === 'kanban' ? 'active' : '') + '">' + UI.icon('kanban') + '看板</button>' +
          '</div>' +
          '<div class="grow"></div>' +
          '<span class="tag tag-outline" id="wbs-hint">' + UI.icon('grip') + '看板卡片可拖拽流转状态</span>' +
        '</div>' +
        '<div id="wbs-mode-host">' + UI.tableSkeleton(8, 7) + '</div>';
      UI.fillIcons(root);

      root.querySelector('#wbs-project').addEventListener('change', function (e) {
        ctx.projectId = e.target.value;
        ctx.collapsed = new Set();
        ctx.filters = defaultFilters();
        paint();
      });
      root.querySelectorAll('#wbs-mode-seg [data-mode]').forEach(function (b) {
        b.addEventListener('click', function () {
          root.querySelectorAll('#wbs-mode-seg [data-mode]').forEach(function (x) { x.classList.remove('active'); });
          b.classList.add('active');
          ctx.mode = b.getAttribute('data-mode');
          paint();
        });
      });
      root.querySelector('#wbs-new').addEventListener('click', function () { openTaskModal({}); });
      root.querySelector('#wbs-export').addEventListener('click', function (ev) {
        UI.withLoading(ev.currentTarget, async function () {
          var r = await API.exportGantt(ctx.projectId);
          UI.toast('WBS 已导出：' + r.fileName.replace('gantt', 'wbs'));
        });
      });

      await paint();
    },
    onDataChanged: function () { if (ctx && ctx.root && document.body.contains(ctx.root)) { paint(); } },
    openCreate: openTaskModal
  };
})(window);
