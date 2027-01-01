/* =====================================================================
 * views-projects.js — #/projects 项目列表
 * 搜索 / 项目集筛选 / 状态筛选 / 卡片+表格双视图 / 新建项目
 * ===================================================================== */
(function (global) {
  'use strict';
  var UI = global.PM_UI, API = global.PM_API, DB = global.PM_DB, Auth = global.PM_AUTH;
  global.PM_VIEWS = global.PM_VIEWS || {};

  var state = { q: '', programId: 'all', status: 'all', view: 'card' };
  var rootEl = null;
  var searchTimer = null;

  function projectCard(p) {
    var pg = DB.program(p.programId);
    var role = Auth.projectRole(p.id);
    var editBtn = '';
    if (role === 'pmo') {
      editBtn = '<button class="btn btn-sm" data-pj-edit="' + p.id + '" title="PMO 可直接编辑项目关键信息">' + UI.icon('edit') + '编辑</button>';
    } else if (role === 'pm') {
      editBtn = '<button class="btn btn-sm" data-pj-change="' + p.id + '" title="子项目经理修改关键信息需提交 PMO 审批">' + UI.icon('gitBranch') + '申请变更</button>';
    }
    return '<div class="card card-pad project-card reveal" data-hash="#/project?project=' + p.id + '">' +
      '<div class="pj-top"><span class="pj-code">' + p.code + '</span>' +
        '<span class="tag tag-blue">' + UI.esc(pg ? pg.code : p.programId) + '</span>' +
        '<div class="pj-tags">' + UI.healthTag(p.health) + (role === 'pm' ? '<span class="tag tag-outline">我是 PM</span>' : role === 'member' ? '<span class="tag tag-outline">我参与</span>' : role === 'pmo' ? '<span class="tag tag-blue">PMO 管辖</span>' : '') + '</div></div>' +
      '<div class="grow"><div class="pj-name">' + UI.esc(p.name) + '</div>' +
      '<div class="pj-desc" style="margin-top:5px">' + UI.esc(p.description) + '</div></div>' +
      '<div class="pj-progress-row">' + UI.progressBar(p.progress) + '<span class="mono strong small" style="color:var(--pine-700)">' + p.progress + '%</span></div>' +
      '<div class="pj-meta-grid">' +
        '<div class="pj-meta">' + UI.icon('user') + '<span>' + UI.esc((DB.user(p.pmId || p.ownerId) || {}).name || '—') + ' · 子项目 PM</span></div>' +
        '<div class="pj-meta">' + UI.icon('calendarRange') + '<span class="mono">' + p.start + ' ~ ' + p.end + '</span></div>' +
        '<div class="pj-meta">' + UI.icon('receipt') + '<span>预算 <strong class="mono">' + UI.wanCost(p.id, p.budget) + '</strong></span></div>' +
        '<div class="pj-meta">' + UI.icon('checkCircle') + '<span>' + p.taskCount + ' 个 WBS 任务</span></div>' +
      '</div>' +
      '<div class="pj-foot"><div class="pj-team avatar-group">' +
          DB.projectMemberIds(p.id).slice(0, 5).map(function (id, i, arr) {
            return arr.indexOf(id) === i ? UI.avatar(id, 26) : '';
          }).join('') +
        '</div>' +
        '<span class="row-flex" style="gap:8px" onclick="event.stopPropagation()">' + editBtn +
        '<button class="btn btn-sm btn-primary" data-hash="#/wbs?project=' + p.id + '">进入 WBS' + UI.icon('arrowRight') + '</button></span>' +
      '</div></div>';
  }

  function tableRows(list) {
    return '<div class="card flush reveal"><div class="table-wrap"><table class="data-table"><thead><tr>' +
      '<th>项目编号 / 名称</th><th>所属项目集</th><th>PM</th><th>健康度</th><th style="width:170px">进度</th>' +
      '<th>计划周期</th><th class="right">预算</th><th class="right">任务</th><th class="right">操作</th>' +
      '</tr></thead><tbody>' +
      list.map(function (p) {
        var role = Auth.projectRole(p.id);
        var op = '<button class="btn btn-xs btn-subtle" data-hash="#/wbs?project=' + p.id + '">WBS</button>';
        if (role === 'pmo') { op += '<button class="btn btn-xs" data-pj-edit="' + p.id + '">编辑</button>'; }
        else if (role === 'pm') { op += '<button class="btn btn-xs" data-pj-change="' + p.id + '">申请变更</button>'; }
        var pmUser = DB.user(p.pmId || p.ownerId) || {};
        return '<tr>' +
          '<td class="clickable" data-hash="#/project?project=' + p.id + '"><div class="cell-primary">' + UI.esc(p.name) + '</div><div class="cell-sub mono">' + p.code + '</div></td>' +
          '<td><span class="tag tag-outline">' + UI.esc((DB.program(p.programId) || {}).code || p.programId) + '</span></td>' +
          '<td><div class="row-flex">' + UI.avatar(p.pmId || p.ownerId, 26) + UI.esc(pmUser.name || '—') + (role === 'pm' ? '<span class="tag tag-blue" style="margin-left:4px">我</span>' : '') + '</div></td>' +
          '<td>' + UI.healthTag(p.health) + '</td>' +
          '<td><div class="row-flex">' + UI.progressBar(p.progress) + '<span class="progress-text">' + p.progress + '%</span></div></td>' +
          '<td class="mono small">' + p.start + '<br>' + p.end + '</td>' +
          '<td class="right mono">' + UI.money0Cost(p.id, p.budget) + '</td>' +
          '<td class="right mono strong">' + p.taskCount + '</td>' +
          '<td class="right"><span class="row-flex" style="gap:6px;justify-content:flex-end" onclick="event.stopPropagation()">' + op + '</span></td>' +
        '</tr>';
      }).join('') +
      '</tbody></table></div></div>';
  }

  function openCreateModal() {
    UI.openModal({
      title: '新建项目',
      icon: 'folderPlus',
      subtitle: '创建后自动挂载到项目集，并可在 WBS 中按标准模板初始化任务',
      width: 'wide',
      body: '<form id="project-form" novalidate><div class="form-grid">' +
        UI.field('项目名称', '<input class="input" name="name" maxlength="40" placeholder="例如：供应商协同门户一期" />', { required: true, cls: 'span-2' }) +
        UI.field('所属项目集', '<select class="select" name="programId">' + DB.programs.map(function (pg) {
          return '<option value="' + pg.id + '">' + UI.esc(pg.code) + ' · ' + UI.esc(pg.name) + '</option>';
        }).join('') + '</select>', { required: true }) +
        UI.field('项目编号（留空自动生成）', '<input class="input mono" name="code" maxlength="10" placeholder="PRJ-11" />', { hint: '如填写需匹配 PRJ-数字 格式' }) +
        (Auth.isPMO()
          ? UI.field('项目经理 PM', '<select class="select" name="ownerId">' + UI.userOptions('u01') + '</select>', { required: true })
          : UI.field('项目经理 PM', '<div class="di-value">' + UI.esc((Auth.user() || {}).name || '我') + '（本人）</div>' +
              '<input type="hidden" name="ownerId" value="' + Auth.uid() + '" />', { hint: '自建项目默认由你担任项目经理，创建后可在「设置」Tab 邀请成员' })) +
        UI.field('项目状态', '<select class="select" name="status"><option value="in_progress">进行中</option><option value="not_started">未启动</option></select>') +
        UI.field('开始日期', '<input class="input" type="date" name="start" value="2027-01-04" />', { required: true }) +
        UI.field('计划完成', '<input class="input" type="date" name="end" value="2027-03-31" />', { required: true }) +
        UI.field('项目预算（元）', '<input class="input" type="number" name="budget" min="0" step="50000" value="800000" />', { required: true }) +
        UI.field('项目描述', '<textarea class="textarea" name="description" maxlength="160" placeholder="项目目标、范围与关键交付…"></textarea>', { cls: 'span-2' }) +
        '</div></form>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="pj-submit">' + UI.icon('check') + '创建项目</button>',
      onMount: function (el, api) {
        el.querySelector('#pj-submit').addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          var form = el.querySelector('#project-form');
          var data = UI.validate(form, {
            name: [{ required: true, msg: '请输入项目名称' }, { minLen: 4, msg: '项目名称至少 4 个字符' }],
            programId: [{ required: true, msg: '请选择所属项目集' }],
            code: [{ test: function (v) { return !v || /^PRJ-\d{2,3}$/.test(v); }, msg: '编号格式应为 PRJ-11' },
              { test: function (v) { return !v || !DB.projects.some(function (p) { return p.id === v || p.code === v; }); }, msg: '该编号已被占用，请更换或留空自动生成' }],
            ownerId: [{ required: true, msg: '请选择项目经理' }],
            start: [{ required: true, msg: '请选择开始日期' }],
            end: [{ required: true, msg: '请选择计划完成日期' }, { test: function (v, d) { return !d.start || v > d.start; }, msg: '完成日期必须晚于开始日期' }],
            budget: [{ required: true, msg: '请填写项目预算' }, { test: function (v) { return Number(v) >= 0; }, msg: '预算不能为负' }]
          });
          if (!data) { UI.toast('请修正表单中标红的字段', 'error', '校验未通过'); return; }
          UI.withLoading(btn, async function () {
            var p = await API.createProject(data);
            UI.toast('项目「' + p.name + '」已创建（' + p.id + '），可进入 WBS 初始化');
            api.close();
            state.programId = p.programId;
            if (rootEl) { PM_VIEWS.projects.render(rootEl, { program: p.programId }); }
          });
        });
      }
    });
  }

  /* round15：PMO 直接编辑项目关键信息。
     Round24：增加可选 onSaved 回调，供项目聚合壳保存后就地刷新壳界面。 */
  function openEditModal(p, onSaved) {
    UI.openModal({
      title: '编辑项目 · ' + p.code,
      icon: 'edit',
      subtitle: '以项目集 PMO 身份直接修改，保存后立即生效并写入审计日志',
      width: 'wide',
      body: '<form id="pj-edit-form" novalidate><div class="form-grid">' +
        UI.field('项目名称', '<input class="input" name="name" maxlength="40" value="' + UI.esc(p.name) + '" />', { required: true, cls: 'span-2' }) +
        UI.field('计划开始', '<input class="input" type="date" name="start" value="' + p.start + '" />', { required: true }) +
        UI.field('计划完成', '<input class="input" type="date" name="end" value="' + p.end + '" />', { required: true }) +
        UI.field('项目预算（元）', '<input class="input" type="number" name="budget" min="0" step="50000" value="' + p.budget + '" />', { required: true }) +
        UI.field('项目经理 PM', '<select class="select" name="ownerId">' + UI.userOptions(p.pmId || p.ownerId) + '</select>', { required: true }) +
        UI.field('项目说明', '<textarea class="textarea" name="description" maxlength="160">' + UI.esc(p.description || '') + '</textarea>', { cls: 'span-2' }) +
        '</div></form>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="pj-edit-submit">' + UI.icon('check') + '保存修改</button>',
      onMount: function (el, api) {
        el.querySelector('#pj-edit-submit').addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          var form = el.querySelector('#pj-edit-form');
          var data = UI.validate(form, {
            name: [{ required: true, msg: '请输入项目名称' }],
            start: [{ required: true, msg: '请选择开始日期' }],
            end: [{ required: true, msg: '请选择完成日期' }, { test: function (v, d) { return !d.start || v > d.start; }, msg: '完成日期必须晚于开始日期' }],
            budget: [{ required: true, msg: '请填写预算' }]
          });
          if (!data) { return; }
          UI.withLoading(btn, async function () {
            await API.updateProject(p.id, { name: data.name, start: data.start, end: data.end, budget: Number(data.budget), ownerId: data.ownerId, pmId: data.ownerId, description: data.description });
            UI.toast('项目「' + data.name + '」已更新');
            api.close();
            if (onSaved) { onSaved(p); }
            else if (rootEl) { PM_VIEWS.projects.render(rootEl, {}); }
          });
        });
      }
    });
  }

  /* round15：子 PM 发起关键信息变更 → PMO 审批通过后才生效（需求 7）。
     Round24：增加可选 onSubmitted 回调，供聚合壳刷新项目审批列表。 */
  function openChangeModal(p, onSubmitted) {
    var fields = [
      { key: 'name', label: '项目名称', type: 'text', value: p.name },
      { key: 'end', label: '计划完成日期', type: 'date', value: p.end },
      { key: 'start', label: '计划开始日期', type: 'date', value: p.start },
      { key: 'budget', label: '项目预算（元）', type: 'number', value: p.budget }
    ];
    var rows = fields.map(function (f) {
      return '<div class="change-row" data-change-row="' + f.key + '">' +
        '<label class="change-check"><input type="checkbox" name="fields" value="' + f.key + '"><span>' + f.label + '</span></label>' +
        '<div class="change-from"><span class="tiny muted">现值</span><strong class="mono">' + UI.esc(String(f.value)) + '</strong></div>' +
        '<div class="change-arrow">' + UI.icon('arrowRight') + '</div>' +
        '<div class="change-to"><span class="tiny muted">申请改为</span>' +
        (f.type === 'textarea' ? '<textarea class="input" name="v_' + f.key + '">' + UI.esc(String(f.value)) + '</textarea>'
          : '<input class="input" type="' + f.type + '" name="v_' + f.key + '" value="' + UI.esc(String(f.value)) + '"' + (f.key === 'budget' ? ' min="0" step="50000"' : '') + ' />') +
        '</div></div>';
    }).join('');

    UI.openModal({
      title: '申请项目变更 · ' + p.code,
      icon: 'gitBranch',
      subtitle: '子项目经理提交的关键信息修改，需由项目集 PMO（' + ((DB.user('u09') || {}).name || 'PMO') + '）审批通过后才会生效',
      width: 'wide',
      body: '<form id="pj-change-form" novalidate>' +
        '<div class="change-notice">' + UI.icon('shield') + '<span>勾选需要变更的字段并填写新值；提交后可在「审批中心 → 我发起的」跟踪进度，审批期间项目保持原值。</span></div>' +
        '<div class="change-list">' + rows + '</div>' +
        UI.field('变更原因', '<textarea class="textarea" name="reason" maxlength="160" placeholder="例如：验收与等保测评排期，申请上线日期顺延至…"></textarea>', { required: true }) +
        '</form>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="pj-change-submit">' + UI.icon('send') + '提交 PMO 审批</button>',
      onMount: function (el, api) {
        el.querySelector('#pj-change-submit').addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          var form = el.querySelector('#pj-change-form');
          var reason = form.querySelector('[name="reason"]').value.trim();
          if (!reason) { UI.toast('请填写变更原因', 'error', '校验未通过'); return; }
          var patch = {};
          var checked = Array.prototype.slice.call(form.querySelectorAll('input[name="fields"]:checked'));
          if (!checked.length) { UI.toast('请至少勾选一个变更字段', 'error', '校验未通过'); return; }
          checked.forEach(function (cb) {
            var k = cb.value;
            var raw = form.querySelector('[name="v_' + k + '"]').value;
            patch[k] = k === 'budget' ? Number(raw) : raw;
          });
          UI.withLoading(btn, async function () {
            var a = await API.submitProjectChange(p.id, { patch: patch, reason: reason });
            UI.toast('变更申请 ' + a.code + ' 已提交，等待 PMO 审批', 'success', '已提交审批');
            api.close();
            if (onSubmitted) { onSubmitted(a); }
          });
        });
      }
    });
  }

  function bindResultActions(host) {
    /* 使用捕获阶段：操作按钮外层包裹 span 带内联 stopPropagation（阻止卡片
       data-hash 跳转），冒泡阶段委托无法收到事件；捕获阶段先于该内联处理器。 */
    host.addEventListener('click', function (e) {
      var editBtn = e.target.closest('[data-pj-edit]');
      if (editBtn) {
        e.preventDefault(); e.stopPropagation();
        var p1 = DB.project(editBtn.getAttribute('data-pj-edit'));
        if (p1) { openEditModal(p1); }
        return;
      }
      var chgBtn = e.target.closest('[data-pj-change]');
      if (chgBtn) {
        e.preventDefault(); e.stopPropagation();
        var p2 = DB.project(chgBtn.getAttribute('data-pj-change'));
        if (p2) { openChangeModal(p2); }
        return;
      }
      /* round18：卡片/表格中的「进入 WBS / WBS」按钮同样位于带内联
         stopPropagation 的操作 span 内，document 冒泡阶段的 data-hash 全局
         委托收不到点击（表现为按钮无反应）；在捕获阶段补齐声明式跳转。
         编辑/变更按钮已在上方提前 return，不会被当成卡片跳转。 */
      var hashEl = e.target.closest && e.target.closest('[data-hash]');
      if (hashEl && host.contains(hashEl)) {
        var h = hashEl.getAttribute('data-hash');
        if (h && h.indexOf('#/') === 0) {
          e.preventDefault();
          e.stopPropagation();
          global.PM_APP.navigate(h);
        }
      }
    }, true);
  }

  function renderResult(root, list) {
    var host = root.querySelector('#pj-result');
    if (!list.length) {
      var canCreate = Auth.canCreateProject();
      host.innerHTML = UI.empty('projects', '没有你可见的项目',
        canCreate ? '请调整筛选条件，或新建一个子项目' : '当前身份仅能查看自己参与的项目；如需更多项目权限，请联系项目集 PMO（韩观澜）',
        canCreate ? '<button class="btn btn-primary" id="pj-empty-new">' + UI.icon('plus') + '新建项目</button>' : '');
      var nb = host.querySelector('#pj-empty-new');
      if (nb) { nb.addEventListener('click', openCreateModal); }
      bindResultActions(host);
      return;
    }
    if (state.view === 'card') {
      host.innerHTML = '<div class="grid grid-3">' + list.map(projectCard).join('') + '</div>';
    } else {
      host.innerHTML = tableRows(list);
    }
    bindResultActions(host);
    UI.fillIcons(host);
  }

  async function refreshList(root) {
    var host = root.querySelector('#pj-result');
    host.innerHTML = '<div class="grid grid-3">' + [1, 2, 3].map(function () {
      return '<div class="card card-pad"><div class="sk-block" style="height:20px;width:40%"></div><div class="sk-block" style="height:14px;width:90%;margin:12px 0 8px"></div><div class="sk-line w70"></div><div class="sk-line w60"></div></div>';
    }).join('') + '</div>';
    var list = await API.listProjects({ q: state.q, programId: state.programId, status: state.status });
    if (rootEl !== root) { return; }
    renderResult(root, list);
  }

  global.PM_VIEWS.projects = {
    title: '项目',
    render: async function (root, params) {
      rootEl = root;
      params = params || {};
      state.q = '';
      state.status = 'all';
      state.programId = params.program || 'all';

      var visiblePrograms = Auth.visibleProgramIds();
      var programOptionsHtml = DB.programs.filter(function (pg) { return visiblePrograms.indexOf(pg.id) >= 0; })
        .map(function (pg) { return '<option value="' + pg.id + '"' + (state.programId === pg.id ? ' selected' : '') + '>' + UI.esc(pg.code) + ' · ' + UI.esc(pg.name) + '</option>'; }).join('');
      var headActions = '<button class="btn" id="pj-export">' + UI.icon('download') + '导出项目台账</button>';
      if (Auth.canCreateProject()) {
        headActions += '<button class="btn btn-primary" id="pj-new">' + UI.icon('plus') + '新建项目</button>';
      } else if (Auth.user() && Auth.user().role === 'pm') {
        headActions += '<span class="btn" style="cursor:default;opacity:.72" title="子项目经理可在项目卡片上发起关键信息变更">' + UI.icon('gitBranch') + '项目变更需 PMO 审批</span>';
      }

      root.innerHTML =
        UI.pageHead({
          icon: 'projects', title: '项目管理',
          sub: '当前身份可见 ' + Auth.visibleProjectIds().length + ' 个项目 · 项目集 PMO / 子项目 PM / 项目成员按角色授权',
          actions: headActions
        }) +
        '<div class="filter-bar">' +
          '<div style="position:relative;flex:1;min-width:220px;max-width:380px">' +
            '<span data-icon="search" style="position:absolute;left:11px;top:50%;transform:translateY(-50%);color:var(--ink-400);display:inline-flex;z-index:1"></span>' +
            '<input class="input" id="pj-q" style="padding-left:36px;width:100%" placeholder="搜索我可见的项目名称 / 编号 / 描述" value="' + UI.esc(state.q) + '">' +
          '</div>' +
          '<select class="select" id="pj-program">' +
            '<option value="all">全部可见项目集</option>' +
            programOptionsHtml +
          '</select>' +
          '<select class="select" id="pj-status">' +
            '<option value="all"' + (state.status === 'all' ? ' selected' : '') + '>全部状态</option>' +
            '<option value="in_progress"' + (state.status === 'in_progress' ? ' selected' : '') + '>进行中</option>' +
            '<option value="not_started"' + (state.status === 'not_started' ? ' selected' : '') + '>未启动</option>' +
          '</select>' +
          '<div class="grow"></div>' +
          '<div class="view-toggle" role="tablist" aria-label="视图切换">' +
            '<button id="pj-view-card" class="' + (state.view === 'card' ? 'active' : '') + '" title="卡片视图" aria-label="卡片视图">' + UI.icon('grid') + '</button>' +
            '<button id="pj-view-table" class="' + (state.view === 'table' ? 'active' : '') + '" title="表格视图" aria-label="表格视图">' + UI.icon('list') + '</button>' +
          '</div>' +
        '</div>' +
        '<div id="pj-result"></div>';
      UI.fillIcons(root);

      var newBtn = root.querySelector('#pj-new');
      if (newBtn) { newBtn.addEventListener('click', openCreateModal); }
      root.querySelector('#pj-export').addEventListener('click', function (ev) {
        UI.withLoading(ev.currentTarget, async function () {
          var r = await API.exportReport({ format: 'xlsx' });
          UI.toast('项目台账已导出：' + r.fileName, 'success', '导出成功');
        });
      });

      var qInput = root.querySelector('#pj-q');
      qInput.addEventListener('input', function () {
        clearTimeout(searchTimer);
        var v = qInput.value;
        searchTimer = setTimeout(function () { state.q = v.trim(); refreshList(root); }, 260);
      });
      root.querySelector('#pj-program').addEventListener('change', function (e) { state.programId = e.target.value; refreshList(root); });
      root.querySelector('#pj-status').addEventListener('change', function (e) { state.status = e.target.value; refreshList(root); });
      root.querySelector('#pj-view-card').addEventListener('click', function () {
        state.view = 'card';
        this.classList.add('active'); root.querySelector('#pj-view-table').classList.remove('active');
        refreshList(root);
      });
      root.querySelector('#pj-view-table').addEventListener('click', function () {
        state.view = 'table';
        this.classList.add('active'); root.querySelector('#pj-view-card').classList.remove('active');
        refreshList(root);
      });

      await refreshList(root);
    }
  };

  /* =====================================================================
   * Round24 · #/project 项目聚合壳（PRD 7.3 项目工作台）
   * 顶部项目身份条 + 固定 10 Tab：概览 / WBS / 看板 / 日历 / 甘特 /
   * 工时 / 成本 / 审批 / 报表 / 设置。
   * wbs/calendar/gantt/cost/reports 复用既有成熟视图（懒挂载 + 缓存），
   * 概览、项目维度工时、项目相关审批、项目设置为本壳自研聚合。
   * ===================================================================== */
  var PJ_TABS = [
    { key: 'overview', label: '概览', icon: 'dashboard', pane: 'overview' },
    { key: 'wbs', label: 'WBS', icon: 'wbs', pane: 'board', boardMode: 'tree' },
    { key: 'kanban', label: '看板', icon: 'kanban', pane: 'board', boardMode: 'kanban' },
    { key: 'calendar', label: '日历', icon: 'calendar', pane: 'calendar' },
    { key: 'gantt', label: '甘特', icon: 'gantt', pane: 'gantt' },
    { key: 'timesheet', label: '工时', icon: 'clock', pane: 'timesheet' },
    { key: 'cost', label: '成本', icon: 'coin', pane: 'cost' },
    { key: 'approvals', label: '审批', icon: 'check-check', pane: 'approvals' },
    { key: 'reports', label: '报表', icon: 'chart', pane: 'reports' },
    { key: 'settings', label: '设置', icon: 'settings', pane: 'settings' }
  ];
  var PJ_TAB_KEYS = PJ_TABS.map(function (t) { return t.key; });
  var PJ_HEALTH_META = {
    green: { label: '健康', cls: 'tag-green' },
    amber: { label: '关注', cls: 'tag-amber' },
    red: { label: '风险', cls: 'tag-red' }
  };
  var PJ_STATUS_META = {
    in_progress: { label: '进行中', cls: 'tag-blue' },
    not_started: { label: '未启动', cls: 'tag-outline' },
    done: { label: '已完成', cls: 'tag-green' },
    paused: { label: '已暂停', cls: 'tag-amber' },
    cancelled: { label: '已取消', cls: 'tag-red' }
  };
  var PJ_AP_TYPE_META = {
    timesheet: { label: '工时审批', icon: 'clock', tone: 'blue' },
    expense: { label: '费用报销', icon: 'coin', tone: 'amber' },
    delay: { label: '延期申请', icon: 'calendarRange', tone: 'red' },
    completion: { label: '完成验收', icon: 'checkCircle', tone: 'green' },
    baseline: { label: '基线变更', icon: 'gitBranch', tone: 'violet' },
    project_change: { label: '项目变更', icon: 'gitBranch', tone: 'blue' }
  };
  var PJ_AP_STATUS_META = {
    pending: { label: '待审批', cls: 'tag-amber' },
    approved: { label: '已通过', cls: 'tag-green' },
    rejected: { label: '已驳回', cls: 'tag-red' }
  };
  var PJ_TS_STATUS_META = {
    draft: { label: '草稿', cls: 'tag-outline' },
    submitted: { label: '待审批', cls: 'tag-blue' },
    pending: { label: '待审批', cls: 'tag-blue' },
    approved: { label: '已审批', cls: 'tag-green' },
    rejected: { label: '已驳回', cls: 'tag-red' }
  };
  var PJ_PRIO_BAR = { urgent: 'ps-prio-urgent', high: 'ps-prio-high', medium: 'ps-prio-medium', low: 'ps-prio-low' };

  var shellCtx = null;

  function pjRound1(v) { return Math.round(Number(v || 0) * 10) / 10; }

  /* 按项目归集全部工时单：累计 / 本周 / 已批 / 草稿 + 逐单明细 */
  function pjTimeData(pid) {
    var today = DB.meta.today;
    var d = new Date(today + 'T00:00:00');
    var monday = new Date(d);
    monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    function iso(x) {
      return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
    }
    var weekStart = iso(monday);
    var total = 0, week = 0, approved = 0, draft = 0;
    var rows = [];
    (DB.timesheets || []).forEach(function (s) {
      var hours = 0;
      var acts = {};
      (s.entries || []).forEach(function (e) {
        if (e.projectId !== pid) { return; }
        var h = (e.hoursByDay || []).reduce(function (a, b) { return a + Number(b || 0); }, 0);
        hours += h;
        var key = e.activityType || '其他';
        acts[key] = (acts[key] || 0) + h;
      });
      if (!hours) { return; }
      total += hours;
      if (s.weekStart <= today && s.weekEnd >= today) { week += hours; }
      if (s.status === 'approved') { approved += hours; } else { draft += hours; }
      rows.push({
        sheet: s,
        user: DB.user(s.userId),
        hours: pjRound1(hours),
        activities: Object.keys(acts).map(function (k) { return { name: k, hours: pjRound1(acts[k]) }; })
      });
    });
    rows.sort(function (a, b) { return a.sheet.weekStart < b.sheet.weekStart ? 1 : -1; });
    return { total: pjRound1(total), week: pjRound1(week), approved: pjRound1(approved), draft: pjRound1(draft), weekStart: weekStart, rows: rows };
  }

  /* 与本项目相关的审批：显式 relatedProjectId 或关联任务属于本项目 */
  function pjApprovalsOf(pid) {
    var taskIds = {};
    DB.tasksOf(pid).forEach(function (t) { taskIds[t.id] = true; });
    return (DB.approvals || []).filter(function (a) {
      return a.relatedProjectId === pid || (a.relatedTaskId && taskIds[a.relatedTaskId]);
    }).sort(function (a, b) { return a.submittedAt < b.submittedAt ? 1 : -1; });
  }

  function psKpi(ico, tone, label, value, unit, sub) {
    return '<div class="card ps-kpi">' +
      '<div class="ps-kpi-top"><span class="ps-kpi-label">' + label + '</span>' +
      '<span class="ps-kpi-ico ps-tone-' + tone + '">' + UI.icon(ico) + '</span></div>' +
      '<div class="ps-kpi-value num">' + value + (unit ? '<span class="ps-kpi-unit">' + unit + '</span>' : '') + '</div>' +
      '<div class="ps-kpi-sub" title="' + UI.esc(sub || '') + '">' + UI.esc(sub || '') + '</div></div>';
  }

  /* ---------------- Tab 1：概览（PRD 六要素） ---------------- */
  function renderOverview(pane, pid) {
    var p = DB.project(pid);
    var tasks = DB.tasksOf(pid);
    var today = DB.meta.today;
    function closed(t) { return t.status === 'done' || t.status === 'cancelled'; }
    var doneCount = tasks.filter(function (t) { return t.status === 'done'; }).length;
    var overdue = tasks.filter(function (t) { return !closed(t) && t.due && t.due < today; })
      .sort(function (a, b) { return a.due < b.due ? -1 : 1; });
    var milestones = tasks.filter(function (t) { return t.type === 'milestone'; })
      .sort(function (a, b) { return (a.due || '9999') < (b.due || '9999') ? -1 : 1; });
    var msDone = milestones.filter(function (t) { return t.status === 'done'; }).length;
    var urgent = tasks.filter(function (t) {
      return !closed(t) && (t.priority === 'urgent' || t.priority === 'high') && overdue.indexOf(t) < 0;
    });
    var focus = overdue.concat(urgent).slice(0, 7);
    var td = pjTimeData(pid);
    var budgetPct = p.budget ? Math.min(100, Math.round((p.actual || 0) / p.budget * 100)) : 0;

    var kpis =
      psKpi('target', 'pine', '整体进度', p.progress, '%', p.code + ' · 计划 ' + p.end + ' 完成') +
      psKpi('checkCircle', 'blue', '任务完成', doneCount, '/' + tasks.length, 'WBS 任务口径（含里程碑）') +
      psKpi('alertCircle', overdue.length ? 'red' : 'green', '逾期任务', overdue.length, '项', overdue.length ? '需重点跟进与风险同步' : '当前无逾期任务') +
      psKpi('flag', 'violet', '里程碑', msDone, '/' + milestones.length, milestones.length ? '按计划日期排序' : '尚未维护里程碑') +
      psKpi('coin', 'amber', '预算执行', budgetPct, '%', '实际 ' + UI.money0(p.actual || 0) + ' / 预算 ' + UI.money0(p.budget)) +
      psKpi('clock', 'green', '累计工时', td.total, 'h', '本周 ' + td.week + 'h · 已批 ' + td.approved + 'h');

    var msHtml = milestones.length ? '<ul class="ps-ms-list">' + milestones.map(function (m) {
      var done = m.status === 'done';
      var late = !done && m.due && m.due < today;
      var dotCls = done ? ' is-done' : (late ? ' is-late' : '');
      var state = done
        ? '<span class="tag tag-green">已完成</span>'
        : (late ? '<span class="tag tag-red">已逾期</span>' : '<span class="tag tag-outline">' + m.progress + '%</span>');
      return '<li class="ps-ms-item' + (done ? ' is-done' : '') + '">' +
        '<span class="ps-ms-dot' + dotCls + '">' + UI.icon(done ? 'checkCircle' : 'flag') + '</span>' +
        '<div class="ps-ms-body"><div class="ps-ms-title">' + UI.esc(m.title) + '</div>' +
        '<div class="ps-ms-meta mono">' + UI.esc(m.wbs || '—') + ' · ' + (m.due ? UI.dateCN(m.due) : '日期待定') +
          (m.ownerId ? ' · ' + UI.esc(DB.user(m.ownerId).name) : '') + '</div></div>' +
        '<div class="ps-ms-state">' + (done || late ? state : '<span class="ps-ms-bar">' + UI.progressBar(m.progress || 0) + '</span>' + state) + '</div></li>';
    }).join('') + '</ul>' : '<div class="ps-block-pad">' + UI.empty('flag', '暂无里程碑', '可在 WBS 中新建类型为「里程碑」的任务') + '</div>';

    var focusHtml = focus.length ? '<div class="ps-task-list">' + focus.map(function (t) {
      var u = DB.user(t.ownerId);
      var isOverdue = !closed(t) && t.due && t.due < today;
      return '<div class="ps-task-row" data-task="' + t.id + '" role="button" tabindex="0">' +
        '<span class="ps-task-prio ' + (PJ_PRIO_BAR[t.priority] || 'ps-prio-medium') + '"></span>' +
        '<div class="grow"><div class="ps-task-title">' + UI.esc(t.title) + '</div>' +
        '<div class="ps-task-meta"><span class="mono">' + UI.esc(t.wbs || '') + '</span>' + UI.avatar(t.ownerId, 20) + UI.esc(u.name) + '</div></div>' +
        '<div class="ps-task-right">' +
          (t.due ? (isOverdue ? '<span class="tag tag-red">逾期 ' + UI.dateShort(t.due) + '</span>' : '<span class="tag tag-outline">' + UI.dateShort(t.due) + '</span>') : '') +
          UI.priorityTag(t.priority) +
        '</div></div>';
    }).join('') + '</div>' : '<div class="ps-block-pad">' + UI.empty('checkCircle', '暂无逾期 / 高风险任务', '项目执行健康，继续保持节奏') + '</div>';

    var members = DB.projectMemberIds(pid);
    var pmId = p.pmId || p.ownerId;
    var loadRows = members.map(function (uid) {
      var mine = tasks.filter(function (t) { return t.ownerId === uid || (t.assigneeIds || []).indexOf(uid) >= 0; });
      var active = mine.filter(function (t) { return !closed(t); });
      var est = mine.reduce(function (s, t) { return s + Number(t.estimateHours || 0); }, 0);
      var spent = mine.reduce(function (s, t) { return s + Number(t.spentHours || 0); }, 0);
      var pct = est > 0 ? Math.min(100, Math.round(spent / est * 100)) : (active.length ? Math.min(100, active.length * 25) : 0);
      return { u: DB.user(uid), active: active.length, est: Math.round(est), spent: Math.round(spent), pct: pct, isPm: uid === pmId };
    }).sort(function (a, b) { return b.active - a.active || b.spent - a.spent; });

    var loadHtml = '<div class="ps-load-list">' + loadRows.map(function (r) {
      return '<div class="ps-load-row">' +
        '<div class="ps-load-top">' + UI.avatar(r.u.id, 26) +
          '<span class="ps-load-name">' + UI.esc(r.u.name) + (r.isPm ? '<span class="tag tag-blue" style="margin-left:2px">PM</span>' : '') + '</span>' +
          '<span class="ps-load-stats">' + r.active + ' 个在途 · ' + r.spent + '/' + r.est + 'h</span></div>' +
        '<div class="ps-load-bar"><div class="ps-load-fill" style="width:' + r.pct + '%"></div></div></div>';
    }).join('') + '</div>';

    function sumRow(label, val) {
      return '<div class="ps-sum-row"><span class="ps-sum-label">' + label + '</span><span class="v mono">' + val + '</span></div>';
    }

    pane.innerHTML =
      '<div class="ps-kpi-grid">' + kpis + '</div>' +
      '<div class="ps-ov-grid">' +
        '<div class="ps-ov-main">' +
          '<div class="card ps-block"><div class="card-head"><div class="card-title">' + UI.icon('flag') + '里程碑路线</div>' +
            '<span class="card-sub tiny muted">' + msDone + '/' + milestones.length + ' 已完成</span></div>' + msHtml + '</div>' +
          '<div class="card ps-block"><div class="card-head"><div class="card-title">' + UI.icon('alertCircle') + '逾期与高风险任务</div>' +
            '<span class="card-sub tiny muted">点击行打开任务详情</span></div>' + focusHtml + '</div>' +
        '</div>' +
        '<div class="ps-ov-side">' +
          '<div class="card ps-block"><div class="card-head"><div class="card-title">' + UI.icon('coin') + '预算与工时摘要</div></div>' +
            '<div class="ps-side-pad">' +
              sumRow('项目预算', UI.money0Cost(p.id, p.budget)) +
              sumRow('实际成本', UI.money0Cost(p.id, p.actual || 0)) +
              '<div style="margin-top:9px">' + UI.progressBar(budgetPct) + '</div>' +
              '<div class="tiny muted" style="margin-top:6px">预算执行率 ' + budgetPct + '% · 剩余 ' + UI.money0Cost(p.id, Math.max((p.budget || 0) - (p.actual || 0), 0)) + '</div>' +
              '<div style="height:8px"></div>' +
              sumRow('累计归集工时', td.total + ' h') +
              sumRow('本周工时（' + td.weekStart + ' 起）', td.week + ' h') +
              sumRow('已审批工时', td.approved + ' h') +
              '<div class="ps-side-actions">' +
                '<button class="btn btn-sm btn-primary" data-ps-gotab="timesheet">' + UI.icon('clock') + '工时明细</button>' +
                '<button class="btn btn-sm" data-ps-gotab="approvals">' + UI.icon('check-check') + '项目审批</button>' +
              '</div>' +
            '</div></div>' +
          '<div class="card ps-block"><div class="card-head"><div class="card-title">' + UI.icon('users') + '成员负载</div>' +
            '<span class="card-sub tiny muted">' + members.length + ' 名成员</span></div>' + loadHtml + '</div>' +
        '</div>' +
      '</div>';
    UI.fillIcons(pane);

    pane.querySelectorAll('.ps-task-row[data-task]').forEach(function (row) {
      row.addEventListener('click', function () { UI.openTask(row.getAttribute('data-task')); });
    });
    pane.querySelectorAll('[data-ps-gotab]').forEach(function (btn) {
      btn.addEventListener('click', function () { activateTab(btn.getAttribute('data-ps-gotab')); });
    });
  }

  /* ---------------- Tab 6：工时（项目维度聚合） ---------------- */
  function renderTimesheet(pane, pid) {
    var td = pjTimeData(pid);
    var mini =
      psKpi('clock', 'pine', '累计项目工时', td.total, 'h', '全部工时单按条目归集') +
      psKpi('calendarRange', 'blue', '本周工时', td.week, 'h', td.weekStart + ' 起一周') +
      psKpi('checkCircle', 'green', '已审批', td.approved, 'h', '已通过审批的工时单') +
      psKpi('edit', 'amber', '草稿 / 在途', td.draft, 'h', '草稿或待审批工时单');

    var body;
    if (!td.rows.length) {
      body = '<div class="ps-block-pad">' + UI.empty('clock', '该项目暂无工时记录', '成员在工时填报中选择本项目任务后，工时会自动归集到这里') + '</div>';
    } else {
      body = '<div class="table-wrap"><table class="data-table"><thead><tr>' +
        '<th>成员</th><th>周次</th><th>工时单</th><th>活动明细</th><th class="right">合计</th><th>审批状态</th>' +
        '</tr></thead><tbody>' + td.rows.map(function (r) {
          var st = PJ_TS_STATUS_META[r.sheet.status] || PJ_TS_STATUS_META.draft;
          return '<tr>' +
            '<td><div class="row-flex">' + UI.avatar(r.user.id, 26) + UI.esc(r.user.name) + '</div></td>' +
            '<td class="mono small nowrap">' + r.sheet.weekStart + '<br>~ ' + r.sheet.weekEnd + '</td>' +
            '<td class="mono small">' + UI.esc(r.sheet.id) + '</td>' +
            '<td class="small ps-act-cell">' + r.activities.map(function (a) {
              return '<span class="ps-act-chip">' + UI.esc(a.name) + ' <strong class="mono">' + a.hours + 'h</strong></span>';
            }).join('') + '</td>' +
            '<td class="right mono strong">' + r.hours + ' h</td>' +
            '<td><span class="tag ' + st.cls + '">' + st.label + '</span></td>' +
          '</tr>';
        }).join('') + '</tbody></table></div>';
    }

    pane.innerHTML =
      '<div class="ps-mini-grid">' + mini + '</div>' +
      '<div class="card ps-block"><div class="card-head"><div class="card-title">' + UI.icon('clock') + '项目工时明细（按工时单归集）</div>' +
        '<a class="btn btn-sm btn-primary" data-hash="#/timesheet">' + UI.icon('edit') + '前往工时填报' + UI.icon('arrowRight') + '</a></div>' +
        body + '</div>';
    UI.fillIcons(pane);
  }

  /* ---------------- Tab 8：审批（仅本项目相关） ---------------- */
  function renderApprovals(pane, pid, filter) {
    filter = filter || 'all';
    if (shellCtx) { shellCtx.apFilter = filter; }
    var all = pjApprovalsOf(pid);
    var pendingCount = all.filter(function (a) { return a.status === 'pending'; }).length;
    var handledCount = all.length - pendingCount;
    var list = all.filter(function (a) {
      if (filter === 'pending') { return a.status === 'pending'; }
      if (filter === 'handled') { return a.status !== 'pending'; }
      return true;
    });

    function chip(key, label, count) {
      return '<button type="button" class="ps-chip' + (filter === key ? ' active' : '') + '" data-apf="' + key + '">' +
        label + '<span class="ps-chip-n">' + count + '</span></button>';
    }

    var listHtml = list.length ? list.map(function (a) {
      var tm = PJ_AP_TYPE_META[a.type] || { label: '审批', icon: 'check-check', tone: 'blue' };
      var sm = PJ_AP_STATUS_META[a.status] || PJ_AP_STATUS_META.pending;
      var applicant = DB.user(a.applicantId);
      var rightVal = a.amount ? '<span class="ps-ap-amount mono">' + UI.money0(a.amount) + '</span>'
        : (a.hours ? '<span class="ps-ap-amount mono">' + a.hours + ' h</span>' : '<span class="ps-ap-amount ps-ap-empty" aria-hidden="true">—</span>');
      return '<div class="ps-ap-row" data-apid="' + a.id + '" role="button" tabindex="0">' +
        '<span class="ps-ap-ico ps-tone-' + tm.tone + '">' + UI.icon(tm.icon) + '</span>' +
        '<div class="ps-ap-body">' +
          '<div class="ps-ap-top"><span class="ps-ap-code mono">' + UI.esc(a.code) + '</span>' +
            '<span class="tag tag-outline">' + tm.label + '</span>' +
            '<span class="tag ' + sm.cls + '">' + sm.label + '</span></div>' +
          '<div class="ps-ap-title">' + UI.esc(a.title) + '</div>' +
          '<div class="ps-ap-summary">' + UI.esc(a.summary || '') + '</div>' +
          '<div class="ps-ap-meta">' + UI.avatar(a.applicantId, 20) + '<span>' + UI.esc(applicant.name) + ' 提交于 ' + UI.esc(a.submittedAt) + '</span>' +
            (a.sla ? '<span class="ps-ap-sla">' + UI.icon('bell') + UI.esc(a.sla) + '</span>' : '') + '</div>' +
        '</div>' +
        '<div class="ps-ap-right">' + rightVal + UI.icon('chevronRight') + '</div>' +
      '</div>';
    }).join('') : UI.empty('check-check', '当前筛选下暂无项目相关审批', '工时 / 费用 / 延期 / 完成 / 基线与项目变更审批会按项目与关联任务归集');

    pane.innerHTML =
      '<div class="ps-filter-bar">' +
        chip('all', '全部', all.length) + chip('pending', '待处理', pendingCount) + chip('handled', '已处理', handledCount) +
        '<div class="grow"></div>' +
        '<a class="btn btn-sm" data-hash="#/approvals">' + UI.icon('check-check') + '前往审批中心' + UI.icon('arrowRight') + '</a>' +
      '</div>' +
      '<div class="card ps-block ps-ap-list-card">' + listHtml + '</div>';
    UI.fillIcons(pane);

    pane.querySelectorAll('[data-apf]').forEach(function (b) {
      b.addEventListener('click', function () { renderApprovals(pane, pid, b.getAttribute('data-apf')); });
    });
    pane.querySelectorAll('[data-apid]').forEach(function (row) {
      function open() {
        if (PM_VIEWS.approvals && typeof PM_VIEWS.approvals.openApproval === 'function') {
          PM_VIEWS.approvals.openApproval(row.getAttribute('data-apid'), function () {
            if (shellCtx && document.body.contains(pane)) {
              renderApprovals(pane, pid, shellCtx.apFilter || 'all');
            }
          });
        }
      }
      row.addEventListener('click', open);
    });
  }

  /* ---------------- Tab 10：设置（项目级信息/成员/操作） ---------------- */
  /* round28：项目成员自助管理 —— 角色选项与角色文案 */
  function memberRoleOptions(cur) {
    var opts = [['member', '成员'], ['viewer', '观察者'], ['pm', '项目经理']];
    return opts.map(function (o) {
      return '<option value="' + o[0] + '"' + (o[0] === cur ? ' selected' : '') + '>' + o[1] + '</option>';
    }).join('');
  }
  function cloneRoles(src) {
    try { return JSON.parse(JSON.stringify(src || {})); } catch (e) { return {}; }
  }

  function renderSettings(pane, pid) {
    var p = DB.project(pid);
    var pg = DB.program(p.programId);
    var role = Auth.projectRole(pid);
    var pmId = p.pmId || p.ownerId;
    var members = DB.projectMemberIds(pid);
    var canManage = Auth.canManageMembers(pid);
    var roles = p.memberRoles || {};
    var hm = PJ_HEALTH_META[p.health] || PJ_HEALTH_META.green;
    var sm = PJ_STATUS_META[p.status] || PJ_STATUS_META.in_progress;

    function def(label, val, full) {
      return '<div class="ps-def' + (full ? ' ps-def-full' : '') + '"><dt>' + label + '</dt><dd>' + val + '</dd></div>';
    }

    var infoHtml = '<dl class="ps-def-grid">' +
      def('项目编号', '<span class="mono">' + UI.esc(p.code) + '</span>') +
      def('项目 ID', '<span class="mono">' + UI.esc(p.id) + '</span>') +
      def('所属项目集', UI.esc(pg ? pg.code + ' · ' + pg.name : p.programId)) +
      def('项目健康度', '<span class="tag ' + hm.cls + '">' + hm.label + '</span>') +
      def('项目状态', '<span class="tag ' + sm.cls + '">' + sm.label + '</span>') +
      def('整体进度', p.progress + '%') +
      def('计划开始', '<span class="mono">' + p.start + '</span>') +
      def('计划完成', '<span class="mono">' + p.end + '</span>') +
      def('项目预算', '<span class="mono">' + UI.money0Cost(p.id, p.budget) + '</span>') +
      def('实际成本', '<span class="mono">' + UI.money0Cost(p.id, p.actual || 0) + '</span>') +
      def('项目说明', UI.esc(p.description || '—'), true) +
    '</dl>';

    var memberHtml = '<div class="ps-member-grid">' + members.map(function (uid) {
      var u = DB.user(uid) || { name: uid, department: '' };
      var isPm = uid === pmId;
      var roleKey = isPm ? 'pm' : (roles[uid] || 'member');
      var roleTag = isPm || roleKey === 'pm'
        ? '<span class="tag tag-blue">' + (isPm ? '子项目经理' : '项目经理') + '</span>'
        : (roleKey === 'viewer' ? '<span class="tag tag-amber">观察者 · 只读</span>' : '<span class="tag tag-outline">成员</span>');
      var ops = '';
      if (canManage && !isPm) {
        ops = '<span class="ps-member-ops">' +
          '<select class="select ps-m-role" data-mrole="' + uid + '" title="设置项目角色">' + memberRoleOptions(roleKey) + '</select>' +
          '<button class="btn btn-xs btn-subtle" data-mdel="' + uid + '" title="移出项目成员">' + UI.icon('trash') + '</button>' +
        '</span>';
      }
      return '<div class="ps-member' + (isPm ? ' is-pm' : '') + '">' + UI.avatar(uid, 34) +
        '<div class="ps-m-info"><div class="ps-m-name">' + UI.esc(u.name) + '</div>' +
        '<div class="ps-m-dept">' + UI.esc(u.department || '') + (u.title ? ' · ' + UI.esc(u.title) : '') + '</div></div>' +
        roleTag + ops +
      '</div>';
    }).join('') + '</div>';

    var memberHint = canManage
      ? '<div class="ps-member-hint">' + UI.icon('shield') +
          '<span>你是本项目的管理员：可添加 / 移出成员并设置角色。<b>项目经理</b>可维护成员与任务，<b>成员</b>可协作，<b>观察者</b>仅只读（隐藏编辑类操作）。</span></div>'
      : '<div class="ps-member-hint">' + UI.icon('eye') +
          '<span>当前身份为' + (role === 'viewer' ? '观察者（只读）' : '项目成员') + '，成员名单由项目经理 / PMO 维护。</span></div>';

    var actionBtn = role === 'pmo'
      ? '<button class="btn btn-primary" id="ps-set-edit">' + UI.icon('edit') + '编辑项目关键信息</button>'
      : (role === 'pm'
        ? '<button class="btn btn-primary" id="ps-set-change">' + UI.icon('gitBranch') + '提交关键信息变更（PMO 审批）</button>'
        : '<span class="tag tag-outline">当前为项目成员视角，关键信息由 PM / PMO 维护</span>');

    pane.innerHTML =
      '<div class="ps-settings-grid">' +
        '<div class="ps-set-main">' +
          '<div class="card ps-block"><div class="card-head"><div class="card-title">' + UI.icon('briefcase') + '项目信息</div></div>' + infoHtml + '</div>' +
          '<div class="card ps-block"><div class="card-head"><div class="card-title">' + UI.icon('users') + '成员与角色</div>' +
            '<span class="row-flex" style="gap:10px">' +
              '<span class="card-sub tiny muted">' + members.length + ' 人（含任务负责人/参与人）</span>' +
              (canManage ? '<button class="btn btn-sm btn-primary" id="ps-add-member">' + UI.icon('userPlus') + '添加成员</button>' : '') +
            '</span></div>' + memberHint + memberHtml + '</div>' +
        '</div>' +
        '<div class="ps-set-side">' +
          '<div class="card ps-block"><div class="card-head"><div class="card-title">' + UI.icon('shield') + '项目管理操作</div></div>' +
            '<div class="ps-side-pad ps-set-actions">' + actionBtn +
              '<a class="btn" data-hash="#/projects">' + UI.icon('layers') + '返回项目列表</a>' +
            '</div></div>' +
          '<div class="card ps-block"><div class="card-head"><div class="card-title">' + UI.icon('settings') + '系统级设置</div></div>' +
            '<div class="ps-side-pad"><div class="tiny muted" style="line-height:1.7;margin-bottom:12px">组织与用户组、角色权限与安全、自定义字段、项目模板、通知规则、备份与审计等系统级配置，请前往系统设置。</div>' +
              '<a class="btn btn-primary" data-hash="#/settings">' + UI.icon('settings') + '打开系统设置' + UI.icon('arrowRight') + '</a>' +
            '</div></div>' +
        '</div>' +
      '</div>';
    UI.fillIcons(pane);

    var ed = pane.querySelector('#ps-set-edit');
    if (ed) {
      ed.addEventListener('click', function () {
        openEditModal(p, function () { renderProjectShell(shellCtx.root, { project: pid, tab: 'settings' }); });
      });
    }
    var ch = pane.querySelector('#ps-set-change');
    if (ch) {
      ch.addEventListener('click', function () {
        openChangeModal(p, function () { UI.toast('变更申请已提交，可在「审批」Tab 跟踪', 'success', '已提交'); });
      });
    }

    /* round28：成员自助维护（添加 / 改角色 / 移出），全部落 localStorage */
    function saveMembers(payload, okMsg) {
      return API.saveProjectMembers(pid, payload).then(function () {
        UI.toast(okMsg, 'success', '成员已更新');
        if (global.PM_APP && PM_APP.onDataChanged) { PM_APP.onDataChanged('project:members', pid); }
        renderSettings(pane, pid);
      }).catch(function (err) {
        UI.toast((err && err.message) || '保存失败', 'error', '操作被拒绝');
      });
    }

    var addBtn = pane.querySelector('#ps-add-member');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        var pool = DB.users.filter(function (u) { return members.indexOf(u.id) < 0; });
        if (!pool.length) { UI.toast('所有账号都已是本项目成员', 'info', '无可添加'); return; }
        UI.openModal({
          title: '添加项目成员',
          icon: 'userPlus',
          subtitle: '成员可查看并协作本项目；观察者仅只读，看不到任何编辑入口',
          body: '<form id="ps-arm-form" novalidate><div class="form-grid">' +
            UI.field('选择账号', '<select class="select" name="uid">' + pool.map(function (u) {
              return '<option value="' + u.id + '">' + UI.esc(u.name) + ' · ' + UI.esc(u.department || '') + '</option>';
            }).join('') + '</select>', { required: true }) +
            UI.field('项目角色', '<select class="select" name="role">' + memberRoleOptions('member') + '</select>', { required: true }) +
          '</div></form>',
          footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="ps-arm-submit">' + UI.icon('check') + '添加成员</button>',
          onMount: function (el, api) {
            el.querySelector('#ps-arm-submit').addEventListener('click', function (ev) {
              var form = el.querySelector('#ps-arm-form');
              var uid = form.elements.uid.value;
              var nextRole = form.elements.role.value;
              var nextRoles = cloneRoles(roles);
              nextRoles[uid] = nextRole;
              var nextIds = (p.memberIds || []).slice();
              if (nextIds.indexOf(uid) < 0) { nextIds.push(uid); }
              UI.withLoading(ev.currentTarget, function () {
                return saveMembers({ memberIds: nextIds, memberRoles: nextRoles },
                  '已添加 ' + ((DB.user(uid) || {}).name || uid) + '（' + (Auth.ROLE_LABEL[nextRole] || nextRole) + '）').then(function () { api.close(); });
              });
            });
          }
        });
      });
    }

    pane.querySelectorAll('[data-mrole]').forEach(function (sel) {
      sel.addEventListener('change', function () {
        var uid = sel.getAttribute('data-mrole');
        var nextRoles = cloneRoles(roles);
        nextRoles[uid] = sel.value;
        saveMembers({ memberIds: (p.memberIds || []).slice(), memberRoles: nextRoles },
          ((DB.user(uid) || {}).name || uid) + ' 的角色已设为「' + (Auth.ROLE_LABEL[sel.value] || sel.value) + '」');
      });
    });

    pane.querySelectorAll('[data-mdel]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var uid = btn.getAttribute('data-mdel');
        var u = DB.user(uid) || {};
        UI.confirm({
          title: '移出项目成员',
          danger: true,
          message: '确认将 <b>' + UI.esc(u.name || uid) + '</b> 移出项目「' + UI.esc(p.name) + '」？移出后该账号将不再看到本项目数据。',
          confirmText: '移出成员'
        }).then(function (ok) {
          if (!ok) { return; }
          var nextRoles = cloneRoles(roles);
          nextRoles[uid] = 'none';
          saveMembers({
            memberIds: (p.memberIds || []).filter(function (x) { return x !== uid; }),
            memberRoles: nextRoles
          }, '已移出成员 ' + (u.name || uid));
        });
      });
    });
  }

  /* ---------------- Tab 懒挂载 / 切换 ---------------- */
  function tabDef(key) {
    for (var i = 0; i < PJ_TABS.length; i++) { if (PJ_TABS[i].key === key) { return PJ_TABS[i]; } }
    return PJ_TABS[0];
  }

  function mountTab(def) {
    var ctx = shellCtx;
    if (!ctx) { return; }
    var pane = ctx.root.querySelector('.ps-pane[data-ppane="' + def.pane + '"]');
    if (!pane) { return; }

    /* WBS / 看板共用同一个 wbs 模块单例与同一宿主，按 mode 重渲 */
    if (def.pane === 'board') {
      if (ctx.boardMounted && ctx.boardMode === def.boardMode) { return; }
      ctx.boardMode = def.boardMode;
      ctx.boardMounted = true;
      PM_VIEWS.wbs.render(pane, { project: ctx.pid, mode: def.boardMode, embedded: true });
      return;
    }

    if (ctx.mounted[def.pane]) { return; }
    ctx.mounted[def.pane] = true;

    if (def.pane === 'overview') { renderOverview(pane, ctx.pid); }
    else if (def.pane === 'calendar') { PM_VIEWS.calendar.render(pane, { project: ctx.pid }); }
    else if (def.pane === 'gantt') { PM_VIEWS.gantt.render(pane, { project: ctx.pid }); }
    else if (def.pane === 'timesheet') { renderTimesheet(pane, ctx.pid); }
    else if (def.pane === 'cost') { PM_VIEWS.cost.render(pane, { project: ctx.pid }); }
    else if (def.pane === 'approvals') { renderApprovals(pane, ctx.pid, 'all'); }
    else if (def.pane === 'reports') { PM_VIEWS.reports.render(pane, { project: ctx.pid }); }
    else if (def.pane === 'settings') { renderSettings(pane, ctx.pid); }
  }

  function activateTab(key) {
    var ctx = shellCtx;
    if (!ctx) { return; }
    if (PJ_TAB_KEYS.indexOf(key) < 0) { key = 'overview'; }
    var def = tabDef(key);
    ctx.tab = key;
    ctx.root.querySelectorAll('#ps-tabs [data-ptab]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-ptab') === key);
    });
    ctx.root.querySelectorAll('.ps-pane').forEach(function (pn) {
      pn.hidden = pn.getAttribute('data-ppane') !== def.pane;
    });
    try { global.history.replaceState(null, '', '#/project?project=' + ctx.pid + '&tab=' + key); } catch (e) {}
    mountTab(def);
  }

  function renderProjectShell(root, params) {
    params = params || {};
    var visibleIds = Auth.visibleProjectIds();
    var wanted = params.project;
    var pid = (wanted && DB.project(wanted) && visibleIds.indexOf(wanted) >= 0) ? wanted : visibleIds[0];

    if (!pid) {
      shellCtx = null;
      root.innerHTML = UI.pageHead({ icon: 'briefcase', title: '项目工作台', sub: 'PRD 7.3 · 项目聚合壳' }) +
        '<div class="card card-pad">' + UI.empty('shield', '没有可访问的项目',
          '当前身份未加入任何项目；如需项目权限，请联系项目集 PMO（韩观澜）。',
          '<a class="btn btn-primary" data-hash="#/projects">' + UI.icon('layers') + '返回项目列表</a>') + '</div>';
      UI.fillIcons(root);
      return;
    }
    if (wanted && wanted !== pid) {
      var denied = wanted;
      setTimeout(function () { UI.toast('你无权访问项目 ' + denied + '（仅项目组成员可见），已切换到 ' + pid, 'info', '访问受限'); }, 300);
    }

    var initialTab = PJ_TAB_KEYS.indexOf(params.tab) >= 0 ? params.tab : 'overview';
    var p = DB.project(pid);
    var pg = DB.program(p.programId);
    var role = Auth.projectRole(pid);
    var pmId = p.pmId || p.ownerId;
    var pm = DB.user(pmId) || {};
    var memberCount = DB.projectMemberIds(pid).length;
    var sm = PJ_STATUS_META[p.status] || PJ_STATUS_META.in_progress;
    var hm = PJ_HEALTH_META[p.health] || PJ_HEALTH_META.green;

    var switchOptions = visibleIds.map(function (id) {
      var pp = DB.project(id);
      return '<option value="' + id + '"' + (id === pid ? ' selected' : '') + '>' +
        UI.esc(pp.code) + ' · ' + UI.esc(pp.name) + '</option>';
    }).join('');

    var heroAction = role === 'pmo'
      ? '<button class="btn btn-sm" id="ps-edit">' + UI.icon('edit') + '编辑项目</button>'
      : (role === 'pm'
        ? '<button class="btn btn-sm" id="ps-change">' + UI.icon('gitBranch') + '申请变更</button>'
        : '<span class="tag tag-outline ps-role-tag">项目成员视角</span>');

    var tabsHtml = PJ_TABS.map(function (t) {
      return '<button type="button" class="ps-tab' + (t.key === initialTab ? ' active' : '') + '" data-ptab="' + t.key + '" role="tab">' +
        UI.icon(t.icon) + '<span>' + t.label + '</span></button>';
    }).join('');

    root.innerHTML =
      '<div class="ps-wrap">' +
        '<section class="card ps-hero"><div class="ps-hero-grid">' +
          '<div class="ps-hero-main">' +
            '<div class="ps-breadcrumb"><a data-hash="#/projects">' + UI.icon('layers') + '项目管理</a>' +
              UI.icon('chevronRight') + '<span class="mono">' + UI.esc(p.code) + '</span></div>' +
            '<div class="ps-title-row"><h1 class="ps-title">' + UI.esc(p.name) + '</h1>' +
              '<span class="tag ' + hm.cls + '">' + hm.label + '</span>' +
              '<span class="tag ' + sm.cls + '">' + sm.label + '</span>' +
              '<span class="tag tag-outline mono">' + UI.esc(p.code) + '</span></div>' +
            '<div class="ps-desc">' + UI.esc(p.description || '暂无项目说明') + '</div>' +
            '<div class="ps-meta">' +
              '<span class="ps-meta-item">' + UI.avatar(pmId, 22) + UI.esc(pm.name) + ' · 子项目经理</span>' +
              '<span class="ps-meta-item">' + UI.icon('calendarRange') + '<span class="mono">' + p.start + ' ~ ' + p.end + '</span></span>' +
              '<span class="ps-meta-item">' + UI.icon('users') + memberCount + ' 名成员</span>' +
              '<span class="ps-meta-item">' + UI.icon('briefcase') + UI.esc(pg ? pg.code + ' · ' + pg.name : p.programId) + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="ps-hero-side">' +
            '<div><div class="ps-hp-top"><span>整体进度</span><strong>' + p.progress + '%</strong></div>' + UI.progressBar(p.progress) + '</div>' +
            '<div class="ps-budget">' +
              '<div class="pb-box"><span class="pb-label">项目预算</span><span class="pb-val mono">' + UI.wanCost(p.id, p.budget) + '</span></div>' +
              '<div class="pb-box"><span class="pb-label">实际成本</span><span class="pb-val mono">' + UI.wanCost(p.id, p.actual || 0) + '</span></div>' +
            '</div>' +
            '<div class="ps-switch-row"><select class="select" id="ps-switch" aria-label="切换项目">' + switchOptions + '</select>' + heroAction + '</div>' +
          '</div>' +
        '</div></section>' +
        '<nav class="ps-tabs" id="ps-tabs" role="tablist" aria-label="项目工作台标签页">' + tabsHtml + '</nav>' +
        '<div class="ps-panes">' +
          '<section class="ps-pane" data-ppane="overview" role="tabpanel"></section>' +
          '<section class="ps-pane ps-embedded" data-ppane="board" role="tabpanel" hidden></section>' +
          '<section class="ps-pane ps-embedded" data-ppane="calendar" role="tabpanel" hidden></section>' +
          '<section class="ps-pane ps-embedded" data-ppane="gantt" role="tabpanel" hidden></section>' +
          '<section class="ps-pane" data-ppane="timesheet" role="tabpanel" hidden></section>' +
          '<section class="ps-pane ps-embedded" data-ppane="cost" role="tabpanel" hidden></section>' +
          '<section class="ps-pane" data-ppane="approvals" role="tabpanel" hidden></section>' +
          '<section class="ps-pane ps-embedded" data-ppane="reports" role="tabpanel" hidden></section>' +
          '<section class="ps-pane" data-ppane="settings" role="tabpanel" hidden></section>' +
        '</div>' +
      '</div>';
    UI.fillIcons(root);

    shellCtx = { root: root, pid: pid, tab: initialTab, mounted: {}, boardMounted: false, boardMode: null, apFilter: 'all' };

    var sw = root.querySelector('#ps-switch');
    if (sw) {
      sw.addEventListener('change', function () { global.PM_APP.navigate('#/project?project=' + sw.value); });
    }
    var editBtn = root.querySelector('#ps-edit');
    if (editBtn) {
      editBtn.addEventListener('click', function () {
        openEditModal(p, function () { renderProjectShell(root, { project: pid, tab: shellCtx.tab }); });
      });
    }
    var changeBtn = root.querySelector('#ps-change');
    if (changeBtn) {
      changeBtn.addEventListener('click', function () {
        openChangeModal(p, function () {
          if (!shellCtx) { return; }
          shellCtx.mounted.approvals = false;
          if (shellCtx.tab === 'approvals') {
            var apPane = root.querySelector('.ps-pane[data-ppane="approvals"]');
            if (apPane) { renderApprovals(apPane, pid, 'all'); }
          }
          UI.toast('变更申请已提交，可在「审批」Tab 跟踪', 'success', '已提交');
        });
      });
    }

    root.querySelector('#ps-tabs').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-ptab]') : null;
      if (b && root.contains(b)) { activateTab(b.getAttribute('data-ptab')); }
    });

    activateTab(initialTab);
  }

  PM_VIEWS.project = {
    title: '项目工作台',
    render: renderProjectShell,
    onDataChanged: function () {
      var ctx = shellCtx;
      if (!ctx || !ctx.root || !document.body.contains(ctx.root)) { return; }
      var key = ctx.tab;
      if (key === 'wbs' || key === 'kanban') {
        if (PM_VIEWS.wbs && PM_VIEWS.wbs.onDataChanged) { PM_VIEWS.wbs.onDataChanged(); }
        return;
      }
      var proxyMap = { calendar: 'calendar', gantt: 'gantt', cost: 'cost', reports: 'reports' };
      if (proxyMap[key]) {
        var v = PM_VIEWS[proxyMap[key]];
        if (v && typeof v.onDataChanged === 'function') {
          try { v.onDataChanged(); } catch (err) {}
        }
        return;
      }
      var def = tabDef(key);
      var pane = ctx.root.querySelector('.ps-pane[data-ppane="' + def.pane + '"]');
      if (!pane) { return; }
      if (key === 'overview') { renderOverview(pane, ctx.pid); }
      else if (key === 'timesheet') { renderTimesheet(pane, ctx.pid); }
      else if (key === 'approvals') { renderApprovals(pane, ctx.pid, ctx.apFilter || 'all'); }
      else if (key === 'settings') { renderSettings(pane, ctx.pid); }
    }
  };
})(window);
