/* =====================================================================
 * views-timesheet.js — #/timesheet 工时
 * 周导航 / 任务×7 天可编辑网格 / 行日合计 / 保存草稿 / 提交审批 /
 * 待我审批的工时快捷同意驳回
 * ===================================================================== */
(function (global) {
  'use strict';
  var UI = global.PM_UI, API = global.PM_API, DB = global.PM_DB, Auth = global.PM_AUTH;
  global.PM_VIEWS = global.PM_VIEWS || {};

  var BASE_MON = '2026-12-21';
  var ctx = null;
  /* 月/年视图周期（跨模式切换保留），默认原型“今天”所在月 */
  var viewPeriod = { year: 2026, month: 11 };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function addDays(s, n) {
    var d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function md(s) { return s.slice(5).replace('-', '/'); }
  function num(v) { var n = parseFloat(v); return isNaN(n) ? 0 : n; }
  function fmt(n) { return (Math.round(n * 10) / 10).toString(); }

  function weekLabel(offset) {
    var ws = addDays(BASE_MON, offset * 7), we = addDays(ws, 6);
    var weekNo = offset === 0 ? '2026 第 52 周' : offset < 0 ? '历史周' : '未来周';
    return md(ws) + ' – ' + md(we) + ' · ' + weekNo;
  }

  function bannerHtml(ts) {
    if (ts.status === 'submitted') {
      return '<div class="ts-status-banner submitted"><span class="tsb-ico">' + UI.icon('send') + '</span>' +
        '<div class="grow"><strong>工时单已提交，等待 ' + UI.esc(DB.user(ts.approverId || 'u09').name) + '（' + UI.esc(DB.user(ts.approverId || 'u09').roleLabel) + '）审批</strong>' +
        '<div class="tiny" style="margin-top:3px;opacity:.85">提交时间 ' + UI.esc(ts.submittedAt || '2026-12-24 10:20') + ' · 审批结果将通过飞书通知</div></div>' +
        '<span class="tag tag-blue tag-dot">审批中</span></div>';
    }
    if (ts.status === 'approved') {
      return '<div class="ts-status-banner approved"><span class="tsb-ico">' + UI.icon('checkCircle') + '</span>' +
        '<div class="grow"><strong>本周工时已审批通过</strong><div class="tiny" style="margin-top:3px;opacity:.85">审批人 ' + UI.esc(DB.user(ts.approverId || 'u09').name) + ' · 2026-12-22 14:08 · 已同步成本核算</div></div>' +
        '<span class="tag tag-green tag-dot">已通过</span></div>';
    }
    return '<div class="ts-status-banner draft"><span class="tsb-ico">' + UI.icon('edit') + '</span>' +
      '<div class="grow"><strong>草稿状态 · 可继续编辑</strong><div class="tiny" style="margin-top:3px;opacity:.85">工时按 0.5 小时步进，单日合计不得超过 24 小时；提交前可反复保存</div></div>' +
      '<span class="tag tag-amber tag-dot">草稿</span></div>';
  }

  function gridHtml(ts) {
    var days = [0, 1, 2, 3, 4, 5, 6].map(function (i) {
      var d = addDays(ts.weekStart, i);
      var wd = ['一', '二', '三', '四', '五', '六', '日'][i];
      var hol = DB.holidayAt(d);
      var adjusted = DB.adjustedWorkdays && DB.adjustedWorkdays[d];
      return { d: d, label: wd, weekend: i >= 5, holiday: hol, adjusted: adjusted, nonWork: !!hol || (i >= 5 && !adjusted) };
    });
    var editable = ts.status === 'draft' || ts.status === 'empty';
    return '<div class="card flush ts-grid-card reveal">' +
      '<div class="card-head"><div class="card-title">' + UI.icon('clock') + '我的工时单<span class="card-sub mono">' + UI.esc(ts.id) + ' · ' + weekLabel(ctx.offset) + '</span></div>' +
        '<div class="card-extra"><span class="tag tag-outline">单位：小时</span><span class="tag tag-amber">法定节假日不计标准工时</span></div></div>' +
      '<div class="table-wrap"><table class="data-table timesheet-table"><thead><tr>' +
        '<th class="ts-task-cell">任务 / 活动类型</th>' +
        days.map(function (d) {
          return '<th class="' + (d.nonWork ? 'muted ts-holiday-th' : '') + '">' + d.label +
            (d.holiday ? '<em class="ts-day-badge hol" title="' + UI.esc(d.holiday.name) + '">休·' + UI.esc(d.holiday.name.slice(0, 2)) + '</em>'
                      : d.adjusted ? '<em class="ts-day-badge adj">班</em>' : '') +
            '<div class="tiny mono" style="font-weight:500">' + md(d.d) + '</div></th>';
        }).join('') +
        '<th style="width:74px">行合计</th>' +
      '</tr></thead><tbody id="ts-rows">' +
        ts.entries.map(function (e) {
          var t = DB.task(e.taskId);
          return '<tr data-eid="' + e.id + '"><td class="ts-task-cell"><div class="ts-task-title">' + UI.esc(t ? t.title : e.taskId) + '</div>' +
            '<div class="ts-task-sub">' + UI.esc(e.projectId) + (t ? ' · ' + UI.esc(t.wbs || t.code) : '') + ' · ' + UI.esc(e.activityType || '项目交付') + '</div></td>' +
            e.hoursByDay.map(function (h, di) {
              return '<td><input class="ts-input" type="number" min="0" max="24" step="0.5" value="' + (h || 0) + '" data-eid="' + e.id + '" data-day="' + di + '"' + (editable ? '' : ' disabled') + ' aria-label="周' + days[di].label + '工时"></td>';
            }).join('') +
            '<td class="ts-row-total" data-row-total="' + e.id + '">0</td></tr>';
        }).join('') +
      '</tbody><tfoot><tr class="ts-total-row">' +
        '<td>每日合计</td>' +
        days.map(function (d, i) { return '<td class="ts-day-total" data-day-total="' + i + '">0</td>'; }).join('') +
        '<td class="ts-row-total" id="ts-grand">0</td>' +
      '</tr></tfoot></table></div>' +
      '<div class="card-body spread" style="border-top:1px solid var(--line);flex-wrap:wrap;gap:10px">' +
        '<div class="tiny muted" id="ts-hint">' + (editable ? '共 ' + ts.entries.length + ' 个任务条目 · 编辑后请保存草稿或提交审批' : '共 ' + ts.entries.length + ' 个任务条目 · 当前工时单为只读状态') + '</div>' +
        '<div style="display:flex;gap:9px;align-items:center">' +
          (editable
            ? '<button class="btn" id="ts-save">' + UI.icon('save') + '保存草稿</button>' +
              '<button class="btn btn-primary" id="ts-submit">' + UI.icon('send') + '提交审批</button>'
            : ts.status === 'submitted'
              ? '<span class="tag tag-blue tag-dot">审批中 · 提交后锁定</span>' +
                '<button class="btn btn-primary" disabled aria-disabled="true">' + UI.icon('clock') + '等待 ' + UI.esc(DB.user(ts.approverId || 'u09').name) + ' 审批</button>'
              : '<span class="tag tag-green tag-dot">已审批通过 · 只读</span>' +
                '<button class="btn" disabled aria-disabled="true">' + UI.icon('checkCircle') + '已归档</button>') +
        '</div>' +
      '</div></div>';
  }

  function recalc(root) {
    var ts = ctx.ts;
    var dayTotals = [0, 0, 0, 0, 0, 0, 0];
    var grand = 0;
    ts.entries.forEach(function (e) {
      var rt = 0;
      e.hoursByDay.forEach(function (h, i) { var v = num(h); rt += v; dayTotals[i] += v; });
      var cell = root.querySelector('[data-row-total="' + e.id + '"]');
      if (cell) { cell.textContent = fmt(rt); }
      grand += rt;
    });
    dayTotals.forEach(function (v, i) {
      var c = root.querySelector('[data-day-total="' + i + '"]');
      if (c) {
        c.textContent = fmt(v);
        c.style.color = v > 24 ? 'var(--red-700)' : '';
      }
    });
    var g = root.querySelector('#ts-grand');
    if (g) { g.textContent = fmt(grand); }
    return { dayTotals: dayTotals, grand: grand };
  }

  function collectEntries(root) {
    var entries = ctx.ts.entries;
    root.querySelectorAll('.ts-input').forEach(function (inp) {
      var eid = inp.getAttribute('data-eid');
      var di = Number(inp.getAttribute('data-day'));
      var e = entries.filter(function (x) { return x.id === eid; })[0];
      if (e) { e.hoursByDay[di] = num(inp.value); }
    });
    return entries;
  }

  function validateGrid(root, totals, requirePositive) {
    var bad = false;
    root.querySelectorAll('.ts-input').forEach(function (inp) {
      var v = num(inp.value);
      if (inp.value !== '' && (v < 0 || v > 24)) { inp.classList.add('invalid'); bad = true; }
      else { inp.classList.remove('invalid'); }
    });
    totals.dayTotals.forEach(function (v, i) {
      if (v > 24) {
        bad = true;
        root.querySelectorAll('[data-day="' + i + '"]').forEach(function (inp) { inp.classList.add('invalid'); });
      }
    });
    if (requirePositive && totals.grand <= 0) {
      UI.toast('工时合计为 0，无法提交；请先填写工时', 'error', '校验未通过');
      bad = true;
    }
    if (bad) { UI.toast('存在单日超过 24 小时或非法数值，请检查标红输入框', 'error', '工时校验未通过'); }
    return !bad;
  }

  async function paintApprovals() {
    var box = ctx.root.querySelector('#ts-approvals');
    if (!box) { return; }
    var list = await API.listTimesheetApprovals();
    var uid = Auth.uid();
    var pending = list.filter(function (a) { return a.status === 'pending' && a.approverId === uid; });
    var handled = list.filter(function (a) { return !(a.status === 'pending' && a.approverId === uid); });
    var renderRow = function (a) {
      return '<div class="approval-row-card" style="margin-bottom:10px;padding:13px 14px">' +
        '<span class="ap-type-ico ico-tone-green" style="width:38px;height:38px">' + UI.icon('clock') + '</span>' +
        '<div class="ap-main" data-open-approval="' + a.id + '"><div class="ap-title">' + UI.esc(a.title) + '</div>' +
          '<div class="ap-summary">' + UI.esc(a.summary) + '</div>' +
          '<div class="ap-meta"><span class="am-item">' + UI.avatar(a.applicantId, 22) + UI.esc(DB.user(a.applicantId).name) + '</span>' +
          (a.hours ? '<span class="am-item ap-amount">' + a.hours + ' h</span>' : '') +
          '<span class="sla-pill sla-' + a.slaLevel + '">' + UI.esc(a.sla) + '</span></div></div>' +
        (a.status === 'pending' ? '<div class="ap-side"><div class="ap-actions">' +
          '<button class="btn btn-sm btn-primary" data-ts-approve="' + a.id + '">同意</button>' +
          '<button class="btn btn-sm" data-open-approval="' + a.id + '">详情</button></div></div>'
          : '<div class="ap-side">' + (a.status === 'approved' ? '<span class="tag tag-green">已同意</span>' : '<span class="tag tag-red">已驳回</span>') + '</div>') +
      '</div>';
    };
    box.innerHTML =
      '<div class="card-head" style="padding:14px 16px"><div class="card-title" style="font-size:15px">' + UI.icon('check-check') + '工时审批<span class="card-sub">' + pending.length + ' 条待我处理</span></div>' +
      '<a class="btn btn-xs btn-subtle" data-hash="#/approvals">全部审批</a></div>' +
      '<div class="card-body" style="padding:12px 14px;max-height:520px;overflow-y:auto">' +
        (pending.length ? pending.map(renderRow).join('') : UI.empty('checkCircle', '工时审批已全部处理', '新的工时单提交后会出现在这里')) +
        (handled.length ? '<div class="tiny muted" style="margin:12px 2px 8px;font-weight:700">最近处理</div>' + handled.slice(0, 3).map(renderRow).join('') : '') +
      '</div>';
    UI.fillIcons(box);

    box.querySelectorAll('[data-open-approval]').forEach(function (el) {
      el.addEventListener('click', function () {
        if (PM_VIEWS.approvals && PM_VIEWS.approvals.openApproval) {
          PM_VIEWS.approvals.openApproval(el.getAttribute('data-open-approval'), function () { paintApprovals(); if (global.PM_APP) { PM_APP.refreshBadges(); } });
        } else { location.hash = '#/approvals'; }
      });
    });
    box.querySelectorAll('[data-ts-approve]').forEach(function (b) {
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var id = b.getAttribute('data-ts-approve');
        UI.withLoading(b, async function () {
          await API.actApproval(id, 'approve', '工时核对无误，同意。');
          UI.toast('已同意该工时单，审批结果已通知申请人');
          if (global.PM_APP) { PM_APP.refreshBadges(); }
          paintApprovals();
        });
      });
    });
  }

  function bindGrid(root) {
    var ts = ctx.ts;
    root.querySelectorAll('.ts-input').forEach(function (inp) {
      inp.addEventListener('input', function () {
        inp.classList.remove('invalid');
        /* 先把当前输入同步进模型，recalc 才能反映正在编辑的值 */
        var eid = inp.getAttribute('data-eid');
        var day = Number(inp.getAttribute('data-day'));
        var entry = ts.entries.filter(function (x) { return x.id === eid; })[0];
        if (entry) { entry.hoursByDay[day] = num(inp.value); }
        var totals = recalc(root);
        if (totals.dayTotals[day] > 24) { inp.classList.add('invalid'); }
      });
    });
    recalc(root);

    var saveBtn = root.querySelector('#ts-save');
    if (saveBtn) {
      saveBtn.addEventListener('click', function (ev) {
        var btn = ev.currentTarget;
        var entries = collectEntries(root);
        var totals = recalc(root);
        if (!validateGrid(root, totals, false)) { return; }
        UI.withLoading(btn, async function () {
          var saved = await API.saveTimesheet(ts.id, entries, false, ts.weekStart);
          ctx.ts = saved;
          var slot = root.querySelector('#ts-banner-slot');
          if (slot) { slot.innerHTML = bannerHtml(saved); UI.fillIcons(slot); }
          UI.toast('工时草稿已保存（' + fmt(totals.grand) + ' 小时）', 'success', '保存成功');
        });
      });
    }

    var submitBtn = root.querySelector('#ts-submit');
    if (submitBtn) {
      submitBtn.addEventListener('click', function () {
      var entries = collectEntries(root);
      var totals = recalc(root);
      if (!validateGrid(root, totals, true)) { return; }
      var approver = DB.user(ts.approverId || 'u09') || DB.user('u09');
      UI.confirm({
        title: '提交周工时审批', icon: 'send',
        message: '本周合计 <b class="mono">' + fmt(totals.grand) + ' 小时</b>，提交后将发送给 <b>' + UI.esc(approver.name) + '（' + UI.esc(approver.roleLabel) + '）</b> 审批，并通过飞书推送提醒。提交后在审批完成前不可编辑。',
        confirmText: '确认提交'
      }).then(function (ok) {
        if (!ok) { return; }
        var btn = root.querySelector('#ts-submit');
        UI.withLoading(btn, async function () {
          var saved = await API.saveTimesheet(ts.id, entries, true, ts.weekStart);
          ctx.ts = saved;
          UI.toast('工时单已提交，审批人：' + approver.name + '；通过后同步财务复核');
          render(root, { offset: ctx.offset, keepScroll: true });
          if (global.PM_APP) { PM_APP.refreshBadges(); }
        });
      });
      });
    }
  }

  async function render(root, params) {
    params = params || {};
    var offset = params.offset != null ? params.offset : 0;
    var mode = params.mode || 'week';
    ctx = { root: root, offset: offset, mode: mode, ts: null, period: viewPeriod };
    var me = Auth.user() || {};
    root.innerHTML =
      UI.pageHead({
        icon: 'clock', title: '工时管理',
        sub: '当前账号 ' + UI.esc(me.name) + ' · 周填报 / 月度汇总 / 年度统计；法定节假日自动从工作时间口径中剔除',
        actions: '<button class="btn" id="ts-policy">' + UI.icon('info') + '填报规范</button>' +
          '<button class="btn btn-primary" data-hash="#/approvals">' + UI.icon('check-check') + '前往审批中心</button>'
      }) +
      '<div class="filter-bar ts-view-bar">' +
        '<div class="segmented" id="ts-mode-seg">' +
          '<button type="button" data-ts-mode="week"' + (mode === 'week' ? ' class="active"' : '') + '>' + UI.icon('clock') + '周视图</button>' +
          '<button type="button" data-ts-mode="month"' + (mode === 'month' ? ' class="active"' : '') + '>' + UI.icon('calendarDays') + '月度视图</button>' +
          '<button type="button" data-ts-mode="year"' + (mode === 'year' ? ' class="active"' : '') + '>' + UI.icon('chart') + '年度视图</button>' +
        '</div>' +
        '<div class="ts-week-nav" id="ts-week-nav" style="' + (mode === 'week' ? '' : 'display:none') + '">' +
          '<button class="btn btn-sm" id="ts-prev">' + UI.icon('chevronLeft') + '上一周</button>' +
          '<div class="ts-week-label" id="ts-week-label">' + weekLabel(offset) + '</div>' +
          '<button class="btn btn-sm" id="ts-next">下一周' + UI.icon('chevronRight') + '</button>' +
          '<button class="btn btn-sm btn-subtle" id="ts-current">' + UI.icon('calendarCheck') + '回到本周</button>' +
        '</div>' +
        '<div class="ts-period-nav" id="ts-period-nav" style="' + (mode === 'week' ? 'display:none' : '') + '"></div>' +
      '</div>' +
      '<div id="ts-period-slot" style="' + (mode === 'week' ? 'display:none' : '') + '"></div>' +
      '<div class="dash-grid" id="ts-dash-grid" style="' + (mode === 'week' ? '' : 'display:none') + '"><div class="dash-left" id="ts-left"><div class="card card-pad">' + UI.viewLoading('正在读取工时单…') + '</div></div>' +
      '<div class="dash-right"><div class="card flush" id="ts-approvals"></div>' +
        '<div class="card card-pad"><div class="card-title" style="font-size:15px;margin-bottom:10px">' + UI.icon('shield') + '填报与审批规则</div>' +
          '<div class="small muted" style="line-height:2">' +
          '<div>· 工时按 <b class="mono">0.5h</b> 步进，单日合计 ≤ 24h；</div>' +
          '<div>· 标准周工时 40h，超出自动标记加班；</div>' +
          '<div>· 法定节假日、调休按国务院办公厅口径自动识别，节假日不计标准工时；</div>' +
          '<div>· 每周一 12:00 前提交上一自然周工时；</div>' +
          '<div>· 审批通过后写入项目实际成本与成员负载；</div>' +
          '<div>· 驳回后可按审批意见修改并重新提交。</div></div></div>' +
      '</div></div>';
    UI.fillIcons(root);

    root.querySelectorAll('#ts-mode-seg [data-ts-mode]').forEach(function (b) {
      b.addEventListener('click', function () {
        var m = b.getAttribute('data-ts-mode');
        if (m === ctx.mode) { return; }
        render(root, { mode: m });
      });
    });
    root.querySelector('#ts-prev').addEventListener('click', function () { render(root, { offset: ctx.offset - 1 }); });
    root.querySelector('#ts-next').addEventListener('click', function () { render(root, { offset: ctx.offset + 1 }); });
    root.querySelector('#ts-current').addEventListener('click', function () { render(root, { offset: 0 }); });
    root.querySelector('#ts-policy').addEventListener('click', function () {
      UI.openModal({
        title: '工时填报规范 V3.2', icon: 'fileText', width: 'narrow',
        body: '<div class="small" style="line-height:2;color:var(--ink-700)">' +
          '<p>1. 工时必须关联到具体 WBS 任务，禁止填报无归属工时；</p>' +
          '<p>2. 会议、评审、沟通等活动选择对应活动类型并计入任务；</p>' +
          '<p>3. 加班工时需在工时说明中注明原因，随单由 PM 审批；</p>' +
          '<p>4. 跨项目借调由项目集经理 ' + UI.esc(DB.user('u09').name) + '（PMO）统一审批；</p>' +
          '<p>5. 每月 5 日截止上月工时调整，逾期需走补提交流程。</p></div>',
        footer: '<button class="btn btn-primary" data-close>我知道了</button>'
      });
    });

    if (mode !== 'week') {
      paintPeriod(root);
      return;
    }

    var ws = addDays(BASE_MON, offset * 7);
    var ts = await API.getMyTimesheet(Auth.uid(), ws);
    ctx.ts = ts;
    var left = root.querySelector('#ts-left');
    if (ts.status === 'empty' || !ts.entries.length) {
      /* round20：本周（W52）空单多为当前身份无负责/参与任务（如 PMO/客户成功），
         不能套用“该周不在演示数据范围 + 返回 W52”的历史周文案；本周给出生成试填
         网格与切换身份入口，其他周才提供返回本周/复制本周结构。 */
      var isCurrentEmptyWeek = offset === 0;
      var emptyDesc = isCurrentEmptyWeek
        ? '当前身份在本周（W52 · 12/21 – 12/27）没有负责或参与的任务，未自动生成填报行。可切换到项目经理 / 成员身份体验完整填报，或用当前可见任务生成一份清零试填网格（仅当前会话有效）。'
        : '该周没有内置演示工时单。可返回本周 W52 填报，也可把本周的任务结构复制到该周并清零试填（仅当前会话有效）。';
      var emptyActions = isCurrentEmptyWeek
        ? '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">' +
            '<button class="btn btn-primary" id="ts-trial-grid">' + UI.icon('layers') + '生成试填网格</button>' +
            '<button class="btn" id="ts-switch-account">' + UI.icon('users') + '切换演示身份</button></div>'
        : '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">' +
            '<button class="btn btn-primary" id="ts-back-w52">' + UI.icon('calendarCheck') + '返回本周 W52</button>' +
            '<button class="btn" id="ts-copy-w52">' + UI.icon('layers') + '复制本周结构到该周</button></div>';
      left.innerHTML = '<div id="ts-banner-slot"></div><div class="card">' +
        UI.empty('clock', weekLabel(offset) + ' 暂无工时单', emptyDesc, emptyActions) +
        '</div>';
      var backBtn = left.querySelector('#ts-back-w52');
      if (backBtn) { backBtn.addEventListener('click', function () { render(root, { offset: 0 }); }); }
      var copyBtn = left.querySelector('#ts-copy-w52');
      if (copyBtn) {
        copyBtn.addEventListener('click', function (ev) {
          startTrialGrid(root, ev.currentTarget, ws, offset, '本周 W52 任务结构');
        });
      }
      var trialBtn = left.querySelector('#ts-trial-grid');
      if (trialBtn) {
        trialBtn.addEventListener('click', function (ev) {
          startTrialGrid(root, ev.currentTarget, ws, offset, '当前可见任务');
        });
      }
      var switchBtn = left.querySelector('#ts-switch-account');
      if (switchBtn) {
        switchBtn.addEventListener('click', function () {
          if (global.PM_APP && typeof global.PM_APP.showLogin === 'function') { global.PM_APP.showLogin(); }
        });
      }
    } else {
      paintLeft(root);
    }
    paintApprovals();
  }

  function paintLeft(root) {
    var left = root.querySelector('#ts-left');
    left.innerHTML = '<div id="ts-banner-slot">' + bannerHtml(ctx.ts) + '</div>' + gridHtml(ctx.ts);
    UI.fillIcons(left);
    bindGrid(root);
  }

  /* round20：构造空周试填草稿。优先复用本人本周 W52 工时单的任务结构；
     若当前身份（如 PMO/客户成功）本周没有负责任务行，则用其可见任务兜底，
     避免复制出“0 个任务条目”的空网格。仅当前会话内存有效，刷新即还原。 */
  async function buildTrialTimesheet(ws, offset) {
    var base = await API.getMyTimesheet(Auth.uid(), BASE_MON);
    var entries = [];
    var sourceLabel = '当前可见任务';
    if (base && base.entries && base.entries.length) {
      sourceLabel = '本周 W52 任务结构';
      entries = base.entries.map(function (e, i) {
        return {
          id: 'trial-' + offset + '-' + i,
          taskId: e.taskId, projectId: e.projectId,
          activityType: e.activityType || '项目交付',
          hoursByDay: [0, 0, 0, 0, 0, 0, 0]
        };
      });
    } else {
      entries = Auth.scopeTasks(DB.tasks).slice(0, 7).map(function (t, i) {
        return {
          id: 'trial-' + offset + '-' + i,
          taskId: t.id, projectId: t.projectId,
          activityType: t.type || t.category || '项目交付',
          hoursByDay: [0, 0, 0, 0, 0, 0, 0]
        };
      });
    }
    return {
      id: 'TS-TRIAL-' + ws, userId: Auth.uid(),
      weekStart: ws, weekEnd: addDays(ws, 6),
      status: 'draft', submittedAt: null, generated: true, trial: true,
      sourceLabel: sourceLabel,
      approverId: Auth.uid() === 'u09' ? 'u01' : 'u09',
      entries: entries
    };
  }

  function startTrialGrid(root, btn, ws, offset, fallbackLabel) {
    UI.withLoading(btn, async function () {
      var copy = await buildTrialTimesheet(ws, offset);
      if (!copy.entries.length) {
        UI.toast('当前身份暂无可引用的任务结构，请切换到项目经理 / 成员身份试填', 'error', '无法生成试填网格');
        return;
      }
      ctx.ts = copy;
      paintLeft(root);
      UI.toast('已按' + (copy.sourceLabel || fallbackLabel) + '生成 ' + copy.entries.length + ' 个清零任务条目（仅当前会话有效）');
    });
  }

  /* =====================================================================
   * 月度 / 年度视窗
   * 演示聚合口径：任务 estimateHours 按区间工作日均摊为“在排工时”，
   * 当前账号已存在的工时单汇总为“已填报工时”；节假日不计工作日。
   * ===================================================================== */
  function dim(y, m) { return new Date(y, m + 1, 0).getDate(); }
  function dsOf(y, m, d) { return y + '-' + pad(m + 1) + '-' + pad(d); }

  function periodTasks() {
    var all = Auth.scopeTasks(DB.tasks);
    if (Auth.isPMO()) { return all; }
    var uid = Auth.uid();
    return all.filter(function (t) {
      return t.ownerId === uid || (t.assigneeIds || []).indexOf(uid) >= 0;
    });
  }

  function buildLedger() {
    var days = {}, projects = {};
    function day(ds) { return days[ds] || (days[ds] = { plan: 0, logged: 0 }); }
    function proj(pid) { return projects[pid] || (projects[pid] = { pid: pid, plan: 0, logged: 0, tasks: 0 }); }

    periodTasks().forEach(function (t) {
      var pe = proj(t.projectId);
      pe.tasks++;
      var est = num(t.estimateHours);
      if (est > 0 && t.start && t.due) {
        var s = new Date(t.start + 'T00:00:00'), e = new Date(t.due + 'T00:00:00');
        if (!isNaN(s) && !isNaN(e) && e >= s) {
          var wd = DB.workdaysBetween(t.start, t.due);
          if (wd > 0) {
            var per = est / wd, cur = new Date(s);
            while (cur <= e) {
              if (DB.isWorkday(cur)) {
                var ds = cur.getFullYear() + '-' + pad(cur.getMonth() + 1) + '-' + pad(cur.getDate());
                var v = per;
                day(ds).plan += v;
                pe.plan += v;
              }
              cur.setDate(cur.getDate() + 1);
            }
          }
        }
      }
    });

    DB.timesheets.filter(function (x) { return x.userId === Auth.uid(); }).forEach(function (ts) {
      (ts.entries || []).forEach(function (en) {
        var pe = proj(en.projectId);
        (en.hoursByDay || []).forEach(function (h, i) {
          var v = num(h);
          if (!v) { return; }
          day(addDays(ts.weekStart, i)).logged += v;
          pe.logged += v;
        });
      });
    });

    return { days: days, projects: Object.keys(projects).map(function (k) { return projects[k]; }) };
  }

  function monthAgg(ledger, y, m) {
    var n = dim(y, m), list = [];
    var sumPlan = 0, sumLogged = 0, work = 0, holDays = 0;
    var holList = [];
    for (var d = 1; d <= n; d++) {
      var ds = dsOf(y, m, d);
      var cell = ledger.days[ds] || { plan: 0, logged: 0 };
      var dow = new Date(y, m, d).getDay();
      var hol = DB.holidayAt(ds);
      var adj = DB.adjustedWorkdays && DB.adjustedWorkdays[ds];
      var wd = DB.isWorkday(ds);
      if (wd) { work++; }
      if (hol) { holDays++; holList.push({ ds: ds, name: hol.name }); }
      sumPlan += cell.plan;
      sumLogged += cell.logged;
      list.push({ ds: ds, d: d, dow: dow, plan: cell.plan, logged: cell.logged, hol: hol, adj: adj, workday: wd });
    }
    return { list: list, plan: sumPlan, logged: sumLogged, workdays: work, holidays: holDays, holidayList: holList };
  }

  function periodKpi(tone, icon, label, value, unit, foot) {
    return '<div class="card kpi-card"><div class="kpi-top"><span class="kpi-label">' + label + '</span>' +
      '<span class="kpi-ico ico-tone-' + tone + '">' + UI.icon(icon) + '</span></div>' +
      '<div class="kpi-value num">' + value + (unit ? '<span class="unit">' + unit + '</span>' : '') + '</div>' +
      '<div class="kpi-foot"><span class="ellipsis">' + foot + '</span></div></div>';
  }

  function dailyChartHtml(agg) {
    var maxV = Math.max.apply(null, agg.list.map(function (x) { return Math.max(x.plan, x.logged); }).concat([1]));
    return '<div class="tp-dchart">' + agg.list.map(function (x) {
      var hp = Math.round(x.plan / maxV * 100);
      var hl = Math.round(x.logged / maxV * 100);
      var cls = 'tp-dcol' + (x.hol ? ' is-hol' : '') + ((x.dow === 0 || x.dow === 6) && !x.adj ? ' is-weekend' : '') + (x.adj ? ' is-adj' : '');
      var tip = x.ds + ' · 在排 ' + fmt(x.plan) + 'h' + (x.logged ? ' · 已填 ' + fmt(x.logged) + 'h' : '') +
        (x.hol ? ' · ' + x.hol.name : (x.adj ? ' · 调休上班' : ''));
      return '<div class="' + cls + '" title="' + UI.esc(tip) + '">' +
        '<div class="tp-dbars"><span class="tp-bar plan" style="height:' + hp + '%"></span>' +
        '<span class="tp-bar logged" style="height:' + hl + '%"></span></div>' +
        '<span class="tp-dnum">' + x.d + '</span>' +
        (x.hol ? '<em class="tp-dflag hol">休</em>' : x.adj ? '<em class="tp-dflag adj">班</em>' : '<em class="tp-dflag"></em>') +
        '</div>';
    }).join('') + '</div>' +
      '<div class="tp-legend"><span><i class="tp-lg plan"></i>在排工时（预估均摊）</span>' +
      '<span><i class="tp-lg logged"></i>已填报工时</span>' +
      '<span><i class="tp-lg hol"></i>法定节假日</span>' +
      '<span><i class="tp-lg adj"></i>调休上班</span></div>';
  }

  function projectTableHtml(projects) {
    var rows = projects.filter(function (r) { return r.plan > 0 || r.logged > 0; })
      .sort(function (a, b) { return b.plan - a.plan; }).slice(0, 8);
    if (!rows.length) {
      return '<div style="padding:8px 2px 14px">' + UI.empty('folder', '暂无项目工时数据', '当前身份在该周期内没有可聚合的任务或工时单') + '</div>';
    }
    var max = Math.max.apply(null, rows.map(function (r) { return r.plan; }).concat([1]));
    return '<div class="table-wrap"><table class="data-table tp-proj-table"><thead><tr>' +
      '<th>项目</th><th class="num">任务数</th><th class="num">在排工时</th><th class="num">已填报</th><th style="width:190px">在排占比</th>' +
      '</tr></thead><tbody>' + rows.map(function (r) {
        var p = DB.project(r.pid);
        var pct = Math.max(r.plan > 0 ? 3 : 0, Math.round(r.plan / max * 100));
        return '<tr><td><div class="tp-pj-name">' + UI.esc(p ? p.name : r.pid) + '</div>' +
          '<div class="tiny muted mono">' + r.pid + '</div></td>' +
          '<td class="num">' + r.tasks + '</td>' +
          '<td class="num"><b class="mono">' + fmt(r.plan) + '</b> h</td>' +
          '<td class="num">' + (r.logged > 0 ? '<span class="mono tp-logged">' + fmt(r.logged) + '</span> h' : '<span class="tiny muted">—</span>') + '</td>' +
          '<td><div class="tp-bar-track"><i style="width:' + pct + '%"></i></div></td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function holidayListHtml(agg) {
    if (!agg.holidayList.length) {
      return '<div class="tiny muted" style="padding:4px 2px;line-height:1.8">本月无法定节假日；周六、周日正常休息（调休上班日会在日期格标注「班」）。</div>';
    }
    return agg.holidayList.map(function (h) {
      return '<div class="tp-hol-item"><span class="tp-hol-date mono">' + h.ds.slice(5).replace('-', '/') + '</span>' +
        '<span class="tp-hol-name">' + UI.esc(h.name) + '</span>' +
        '<span class="tag tag-red tag-dot">休</span></div>';
    }).join('');
  }

  function scopeNoteHtml() {
    var text = Auth.isPMO()
      ? '当前为 <b>PMO 管理视角</b>：聚合我可见的全部项目任务，用于月度/年度资源盘点；个人工时填报仍以周视图为准。'
      : '当前为 <b>个人视角</b>：仅统计我负责或参与的任务，以及我本人的工时单；项目集/项目的完整工时请由 PMO 在管理视角查看。';
    return '<div class="card card-pad tp-note"><div class="card-title" style="font-size:14px;margin-bottom:8px">' + UI.icon('shield') + '统计口径与权限范围</div>' +
      '<div class="small muted" style="line-height:1.9">' + text +
      '<br>· 法定节假日不计标准工时，调休周末计入工作日；<br>· 在排工时 = 任务预估工时 ÷ 周期内工作日，按日均摊（演示口径）；<br>· 已填报工时来自本人已保存/提交的周工时单。</div></div>';
  }

  function monthViewHtml() {
    var y = viewPeriod.year, m = viewPeriod.month;
    var ledger = buildLedger();
    var agg = monthAgg(ledger, y, m);
    var avg = agg.workdays ? agg.plan / agg.workdays : 0;
    return '<div class="tp-kpis grid grid-4">' +
      periodKpi('blue', 'timer', '本月在排工时', fmt(agg.plan), 'h', '任务预估按工作日均摊') +
      periodKpi('green', 'checkCircle', '本月已填报', fmt(agg.logged), 'h', '当前账号周工时单汇总') +
      periodKpi('amber', 'calendarCheck', '计薪工作日', agg.workdays, '天', '已剔除 ' + agg.holidays + ' 天法定节假日') +
      periodKpi('violet', 'trendUp', '工作日均在排', fmt(avg), 'h/天', '节假日与普通周末不计') +
      '</div>' +
      '<div class="tp-grid"><div class="tp-main">' +
        '<div class="card flush"><div class="card-head"><div class="card-title">' + UI.icon('chart') + '每日工时排布<span class="card-sub">' + y + ' 年 ' + (m + 1) + ' 月</span></div></div>' +
          '<div class="card-body">' + dailyChartHtml(agg) + '</div></div>' +
        '<div class="card flush"><div class="card-head"><div class="card-title">' + UI.icon('briefcase') + '按项目聚合<span class="card-sub">在排 / 已填报</span></div></div>' +
          projectTableHtml(ledger.projects) + '</div>' +
      '</div>' +
      '<div class="tp-side">' +
        '<div class="card flush"><div class="card-head"><div class="card-title">' + UI.icon('calendarDays') + '法定节假日<span class="card-sub">' + agg.holidays + ' 天</span></div></div>' +
          '<div class="card-body tp-hol-body">' + holidayListHtml(agg) + '</div></div>' +
        scopeNoteHtml() +
      '</div></div>';
  }

  function yearViewHtml() {
    var y = viewPeriod.year;
    var ledger = buildLedger();
    var months = [];
    var yPlan = 0, yLogged = 0, yWork = 0, yHol = 0;
    for (var m = 0; m < 12; m++) {
      var a = monthAgg(ledger, y, m);
      months.push(a);
      yPlan += a.plan; yLogged += a.logged; yWork += a.workdays; yHol += a.holidays;
    }
    var max = Math.max.apply(null, months.map(function (a) { return a.plan; }).concat([1]));
    var avgMonth = yPlan / 12;
    var chart = '<div class="tp-ychart">' + months.map(function (a, i) {
      var h = Math.round(a.plan / max * 100);
      return '<button type="button" class="tp-ycol' + (a.holidays ? ' has-hol' : '') + '" data-tp-month="' + i + '" ' +
        'title="' + y + '年' + (i + 1) + '月 · 在排 ' + fmt(a.plan) + 'h · 已填 ' + fmt(a.logged) + 'h · 工作日 ' + a.workdays + ' 天 · 节假日 ' + a.holidays + ' 天">' +
        '<span class="tp-yval">' + (a.plan >= 20 ? Math.round(a.plan) : '') + '</span>' +
        '<span class="tp-ybar-wrap"><span class="tp-ybar plan" style="height:' + Math.max(h, a.plan > 0 ? 3 : 0) + '%"></span>' +
        (a.logged > 0 ? '<span class="tp-ybar logged" style="height:' + Math.max(Math.round(a.logged / max * 100), 3) + '%"></span>' : '') +
        '</span>' +
        '<span class="tp-ymlabel">' + (i + 1) + '月</span>' +
        (a.holidays ? '<em class="tp-yhol">' + a.holidays + '假</em>' : '<em class="tp-yhol"></em>') +
        '</button>';
    }).join('') + '</div>' +
      '<div class="tp-legend"><span><i class="tp-lg plan"></i>在排工时（预估均摊）</span>' +
      '<span><i class="tp-lg logged"></i>已填报工时</span>' +
      '<span class="tiny muted">点击任意月份可下钻到月度视图</span></div>';

    return '<div class="tp-kpis grid grid-4">' +
      periodKpi('blue', 'chart', y + ' 年度在排', fmt(yPlan), 'h', '12 个月任务预估聚合') +
      periodKpi('green', 'checkCircle', '年度已填报', fmt(yLogged), 'h', '当前账号工时单汇总') +
      periodKpi('violet', 'trendUp', '月均在排', fmt(avgMonth), 'h/月', '全年 ' + yWork + ' 个计薪工作日') +
      periodKpi('amber', 'calendarDays', '法定节假日', yHol, '天', '不计标准工时；调休另计') +
      '</div>' +
      '<div class="card flush"><div class="card-head"><div class="card-title">' + UI.icon('calendarRange') + '年度工时走势<span class="card-sub">' + y + ' 年 · 点击月份下钻</span></div></div>' +
        '<div class="card-body">' + chart + '</div></div>' +
      '<div class="tp-grid" style="margin-top:14px"><div class="tp-main">' +
        '<div class="card flush"><div class="card-head"><div class="card-title">' + UI.icon('briefcase') + '年度项目工时汇总<span class="card-sub">Top 8</span></div></div>' +
          projectTableHtml(ledger.projects) + '</div>' +
      '</div><div class="tp-side">' + scopeNoteHtml() + '</div></div>';
  }

  function shiftPeriod(delta) {
    if (ctx.mode === 'month') {
      var m = viewPeriod.month + delta;
      if (m < 0) { m = 11; viewPeriod.year--; }
      if (m > 11) { m = 0; viewPeriod.year++; }
      viewPeriod.month = m;
    } else {
      viewPeriod.year += delta;
    }
    paintPeriod(ctx.root);
  }

  function renderPeriodNav(root) {
    var nav = root.querySelector('#ts-period-nav');
    if (!nav) { return; }
    nav.style.display = '';
    if (ctx.mode === 'month') {
      nav.innerHTML =
        '<button class="btn btn-sm" id="ts-pv-prev">' + UI.icon('chevronLeft') + '上一月</button>' +
        '<div class="ts-week-label">' + viewPeriod.year + ' 年 ' + (viewPeriod.month + 1) + ' 月</div>' +
        '<button class="btn btn-sm" id="ts-pv-next">下一月' + UI.icon('chevronRight') + '</button>' +
        '<button class="btn btn-sm btn-subtle" id="ts-pv-today">' + UI.icon('calendarCheck') + '回到本月</button>';
    } else {
      nav.innerHTML =
        '<button class="btn btn-sm" id="ts-pv-prev">' + UI.icon('chevronLeft') + '上一年</button>' +
        '<div class="ts-week-label">' + viewPeriod.year + ' 年度</div>' +
        '<button class="btn btn-sm" id="ts-pv-next">下一年' + UI.icon('chevronRight') + '</button>' +
        '<button class="btn btn-sm btn-subtle" id="ts-pv-today">' + UI.icon('calendarCheck') + '回到今年</button>';
    }
    UI.fillIcons(nav);
    root.querySelector('#ts-pv-prev').addEventListener('click', function () { shiftPeriod(-1); });
    root.querySelector('#ts-pv-next').addEventListener('click', function () { shiftPeriod(1); });
    root.querySelector('#ts-pv-today').addEventListener('click', function () {
      viewPeriod.year = 2026; viewPeriod.month = 11;
      paintPeriod(root);
    });
  }

  function paintPeriod(root) {
    renderPeriodNav(root);
    var slot = root.querySelector('#ts-period-slot');
    if (!slot) { return; }
    slot.style.display = '';
    slot.innerHTML = ctx.mode === 'month' ? monthViewHtml() : yearViewHtml();
    UI.fillIcons(slot);
    slot.querySelectorAll('[data-tp-month]').forEach(function (b) {
      b.addEventListener('click', function () {
        viewPeriod.month = Number(b.getAttribute('data-tp-month'));
        render(root, { mode: 'month' });
      });
    });
  }

  global.PM_VIEWS.timesheet = { title: '工时', render: render };
})(window);
