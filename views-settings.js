/* =====================================================================
 * views-settings.js — #/settings 系统管理（PRD §8.1/§8.2/§8.10/§11.2）
 * Round23 共 9 个 Tab：
 *   用户与角色(AUTH-001/002) / 部门与用户组(ORG-001/002) /
 *   角色权限与安全(AUTH-004/005) / 费率管理 / 自定义字段(TASK-004) /
 *   项目模板(PROJ-003) / 通知规则(OWNER-006/TIME-005/RPT-007) /
 *   审计日志(AUTH-006) / 备份与关于(§11.2)
 * 纯原生 JS + 既有 PM_UI / PM_API / PM_DB，禁止新增依赖。
 * ===================================================================== */
(function (global) {
  'use strict';
  var UI = global.PM_UI, API = global.PM_API, DB = global.PM_DB, Auth = global.PM_AUTH;
  global.PM_VIEWS = global.PM_VIEWS || {};

  var ctx = null;

  var ROLE_OPTIONS = [
    ['pm', '项目经理'], ['pmo', '项目集经理'], ['dev', '研发工程师'], ['qa', '测试工程师'],
    ['arch', '系统架构师'], ['design', 'UI/UX 设计师'], ['finance', '成本会计 / 财务'],
    ['admin', '飞书 / 系统管理员'], ['cs', '客户成功经理'], ['member', '项目成员']
  ];
  var ROLE_TAG = {
    pm: 'tag-green', pmo: 'tag-violet', dev: 'tag-blue', qa: 'tag-pink', arch: 'tag-amber',
    design: 'tag-cyan', finance: 'tag-red', admin: 'tag-slate', cs: 'tag-outline', member: 'tag-outline'
  };
  var ROLE_LABEL_TO_CODE = {
    '项目经理': 'pm', '项目集经理': 'pmo', '研发工程师': 'dev', '前端工程师': 'dev', '后端工程师': 'dev',
    '测试工程师': 'qa', '系统架构师': 'arch', 'UI/UX 设计师': 'design', '设计师': 'design',
    '成本会计 / 财务': 'finance', '成本会计': 'finance', '财务': 'finance',
    '飞书 / 系统管理员': 'admin', '系统管理员': 'admin', '管理员': 'admin',
    '客户成功经理': 'cs', '项目成员': 'member'
  };
  var DEPARTMENTS = ['项目管理部', '研发中心', '质量保障部', '架构组', '设计中心', '财务部', '信息技术部', '客户成功部'];

  var FIELD_TYPES = [
    ['text', '文本'], ['number', '数字'], ['date', '日期'], ['select', '单选'],
    ['multiSelect', '多选'], ['user', '人员'], ['url', '链接']
  ];
  var FIELD_TYPE_LABEL = {};
  FIELD_TYPES.forEach(function (t) { FIELD_TYPE_LABEL[t[0]] = t[1]; });
  var APPLIES_TO = [['task', '任务'], ['project', '项目'], ['milestone', '里程碑'], ['expense', '费用']];
  var APPLIES_LABEL = {};
  APPLIES_TO.forEach(function (t) { APPLIES_LABEL[t[0]] = t[1]; });

  /* AUTH-004 RBAC 矩阵列（角色）与模块口径（与本原型实际门控一致） */
  var ROLE_COLUMNS = [
    ['admin', '管理员'], ['pmo', 'PMO'], ['pm', '项目经理'], ['dev', '研发'], ['qa', '测试'],
    ['arch', '架构'], ['design', '设计'], ['finance', '财务'], ['cs', '客户成功']
  ];
  var MATRIX_ROWS = [
    { m: '工作台 / 仪表盘', c: ['full', 'full', 'read', 'read', 'read', 'read', 'read', 'read', 'read'] },
    { m: '项目集与项目', c: ['full', 'full', 'write', 'read', 'read', 'read', 'read', 'read', 'read'] },
    { m: 'WBS / 任务 / 看板', c: ['full', 'full', 'write', 'write', 'write', 'write', 'write', 'read', 'none'] },
    { m: '日历 / 甘特 / 工时', c: ['full', 'approve', 'approve', 'write', 'write', 'write', 'write', 'read', 'none'] },
    { m: '成本 / 费率', c: ['full', 'full', 'read', 'none', 'none', 'read', 'none', 'full', 'none'] },
    { m: '审批中心', c: ['full', 'approve', 'approve', 'write', 'write', 'write', 'write', 'write', 'write'] },
    { m: '报表中心', c: ['full', 'full', 'write', 'read', 'read', 'read', 'read', 'write', 'read'] },
    { m: '飞书集成', c: ['full', 'read', 'none', 'none', 'none', 'read', 'none', 'none', 'none'] },
    { m: '系统管理 / 审计 / 备份', c: ['full', 'full', 'none', 'none', 'none', 'none', 'none', 'none', 'none'] }
  ];

  /* ---------------- 通用辅助 ---------------- */
  function esc(v) { return UI.esc(v == null ? '' : String(v)); }
  function sw(checked, attrs) {
    return '<label class="switch st-switch"><input type="checkbox"' + (checked ? ' checked' : '') +
      (attrs ? ' ' + attrs : '') + '><span class="switch-track"></span></label>';
  }
  function csvCell(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }
  function downloadCsv(filename, header, rows) {
    var lines = [header.map(csvCell).join(',')].concat(rows.map(function (r) { return r.map(csvCell).join(','); }));
    var blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 600);
  }
  /* 支持引号包裹、引号转义、CRLF、BOM 的轻量 CSV 解析 */
  function parseCsv(text) {
    text = String(text || '').replace(/^﻿/, '');
    var rows = [], row = [], cur = '', inQ = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (inQ) {
        if (c === '"') {
          if (text[i + 1] === '"') { cur += '"'; i++; } else { inQ = false; }
        } else { cur += c; }
      } else if (c === '"') { inQ = true; }
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (c !== '\r') { cur += c; }
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return String(x).trim() !== ''; }); });
  }
  function deptById(id) {
    return DB.departments.filter(function (d) { return d.id === id; })[0] || null;
  }
  var EXTRA_DEPT_MEMBERS = { d21: ['u02'], d22: ['u03', 'u11'] };
  function deptMembers(d) {
    if (!d) { return []; }
    if (d.isRoot) { return DB.users.slice(); }
    var ids = {};
    DB.users.forEach(function (u) { if (u.department === d.name) { ids[u.id] = 1; } });
    (EXTRA_DEPT_MEMBERS[d.id] || []).forEach(function (id) { ids[id] = 1; });
    DB.departments.forEach(function (c) {
      if (c.parentId === d.id) { deptMembers(c).forEach(function (u) { ids[u.id] = 1; }); }
    });
    return DB.users.filter(function (u) { return ids[u.id]; });
  }
  function deptOptionsHtml(selectedId) {
    function walk(parentId, depth) {
      return DB.departments.filter(function (d) { return d.parentId === parentId; }).map(function (d) {
        var pad = new Array(depth + 1).join('　');
        var html = '<option value="' + d.id + '"' + (d.id === selectedId ? ' selected' : '') + '>' + pad + esc(d.name) + '</option>';
        return html + walk(d.id, depth + 1);
      }).join('');
    }
    var root = DB.departments.filter(function (d) { return !d.parentId; })[0];
    return '<option value="' + root.id + '"' + (root.id === selectedId ? ' selected' : '') + '>' + esc(root.name) + '（根）</option>' + walk(root.id, 1);
  }

  /* ================================================================
   * 1. 用户与角色（AUTH-001 手工 + CSV 批量；AUTH-002 禁用/启用）
   * ================================================================ */
  function usersPanelHtml(users, q, canAdmin, currentUid) {
    q = (q || '').trim().toLowerCase();
    var list = users.filter(function (u) {
      if (!q) { return true; }
      return [u.name, u.email, u.phone, u.department, u.roleLabel, u.title].join(' ').toLowerCase().indexOf(q) >= 0;
    });
    var bound = users.filter(function (u) { return u.feishuBound; }).length;
    var disabled = users.filter(function (u) { return u.status === 'disabled'; }).length;
    return (canAdmin ? '' :
      '<div class="st-readonly-note">' + UI.icon('lock') +
      '<span>当前角色为只读名录：新增、CSV 批量导入与账号停用/启用仅对 <b>PMO / 系统管理员</b> 开放（AUTH-001 / AUTH-002）。</span></div>') +
      '<div class="card flush reveal"><div class="card-head"><div class="card-title">' + UI.icon('users') + '用户与角色' +
        '<span class="card-sub" id="st-user-count">' + users.length + ' 名成员 · ' + bound + ' 人已绑定飞书' +
        (disabled ? ' · <b style="color:var(--ink-500)">' + disabled + ' 人已停用</b>' : '') + '</span></div>' +
      '<div class="card-extra"><div style="position:relative">' +
        '<span data-icon="search" style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--ink-400);display:inline-flex"></span>' +
        '<input class="input input-sm" id="st-user-q" style="padding-left:32px;width:210px" placeholder="姓名 / 邮箱 / 手机 / 部门" value="' + esc(q || '') + '"></div>' +
        (canAdmin ? '<button class="btn btn-sm" id="st-user-import">' + UI.icon('upload') + '批量导入</button>' +
          '<button class="btn btn-primary btn-sm" id="st-user-new">' + UI.icon('userPlus') + '新增用户</button>' : '') +
      '</div></div>' +
      '<div class="table-wrap"><table class="data-table st-users-table"><thead><tr>' +
        '<th>成员</th><th>部门</th><th>系统角色</th><th>手机号</th><th>飞书账号</th><th>最近登录</th><th>状态</th><th class="right">操作</th>' +
      '</tr></thead><tbody id="st-user-tbody">' + userRows(list, canAdmin, currentUid) + '</tbody></table></div></div>';
  }

  function userRows(list, canAdmin, currentUid) {
    if (!list.length) {
      return '<tr><td colspan="8"><div style="padding:10px 0">' + UI.empty('users', '没有匹配的成员', '换个关键词试试，或新增 / 导入团队成员') + '</div></td></tr>';
    }
    return list.map(function (u) {
      var off = u.status === 'disabled';
      var statusTag = off
        ? '<span class="tag st-tag-off">已停用</span>'
        : '<span class="tag tag-green tag-dot">在职</span>';
      var action;
      if (!canAdmin) {
        action = '<span class="tiny muted">仅管理员可操作</span>';
      } else if (u.id === currentUid) {
        action = '<span class="tiny muted">当前登录账号</span>';
      } else if (off) {
        action = '<button class="btn btn-sm st-row-btn" data-user-status="active" data-id="' + u.id + '">' + UI.icon('checkCircle') + '启用</button>';
      } else {
        action = '<button class="btn btn-sm st-row-btn st-row-danger" data-user-status="disabled" data-id="' + u.id + '">' + UI.icon('lock') + '停用</button>';
      }
      return '<tr class="' + (off ? 'st-user-row-off' : '') + '"><td><div class="row-flex" style="gap:11px">' + UI.avatar(u.id, 36) +
          '<div><div class="cell-primary">' + esc(u.name) + (u.id === 'u01' ? '<span class="tag tag-green" style="height:19px;font-size:10.5px;margin-left:6px">演示管理员</span>' : '') + '</div>' +
          '<div class="cell-sub mono">' + esc(u.email) + '</div></div></div></td>' +
        '<td><span class="tag tag-outline">' + esc(u.department) + '</span></td>' +
        '<td><span class="tag ' + (ROLE_TAG[u.role] || 'tag-outline') + '">' + esc(u.roleLabel) + '</span></td>' +
        '<td class="mono small muted">' + esc(u.phone || '—') + '</td>' +
        '<td>' + (u.feishuBound
          ? '<span class="tag tag-green tag-dot">已绑定</span><div class="cell-sub mono" style="margin-top:3px">' + esc(u.feishuOpenId) + '</div>'
          : '<span class="tag tag-amber tag-dot">未绑定</span><div class="cell-sub" style="margin-top:3px">登录飞书后自动关联</div>') + '</td>' +
        '<td class="mono small muted">' + esc(u.lastLoginAt || '—') + '</td>' +
        '<td>' + statusTag + '</td>' +
        '<td class="right"><div class="st-row-actions">' + action + '</div></td></tr>';
    }).join('');
  }

  function openUserModal() {
    UI.openModal({
      title: '新增用户', icon: 'userPlus', width: 'wide',
      subtitle: '创建后成员可通过飞书扫码或企业邮箱登录，默认加入项目成员池',
      body: '<form id="st-user-form" novalidate><div class="form-grid">' +
        UI.field('姓名', '<input class="input" name="name" maxlength="20" placeholder="例如：陆则明" />', { required: true }) +
        UI.field('企业邮箱', '<input class="input" name="email" placeholder="name@qiming-tech.cn" />', { required: true }) +
        UI.field('手机号', '<input class="input" name="phone" maxlength="20" placeholder="例如：13800001111" />') +
        UI.field('所属部门', '<select class="select" name="department">' + DEPARTMENTS.map(function (d, i) { return '<option' + (i === 1 ? ' selected' : '') + '>' + d + '</option>'; }).join('') + '</select>', { required: true }) +
        UI.field('系统角色', '<select class="select" name="role">' + ROLE_OPTIONS.map(function (r) { return '<option value="' + r[0] + '"' + (r[0] === 'dev' ? ' selected' : '') + '>' + r[1] + '</option>'; }).join('') + '</select>', { required: true }) +
        UI.field('职位 / 职级', '<input class="input" name="title" maxlength="30" placeholder="例如：高级后端工程师" />', { cls: 'span-2' }) +
        '</div></form>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="st-user-submit">' + UI.icon('check') + '创建用户</button>',
      onMount: function (el, api) {
        el.querySelector('#st-user-submit').addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          var form = el.querySelector('#st-user-form');
          var data = UI.validate(form, {
            name: [{ required: true, msg: '请输入姓名' }, { minLen: 2, msg: '姓名至少 2 个字符' }],
            email: [{ required: true, msg: '请输入企业邮箱' }, { pattern: /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/, msg: '邮箱格式不正确' }],
            department: [{ required: true, msg: '请选择部门' }],
            role: [{ required: true, msg: '请选择角色' }]
          });
          if (!data) { UI.toast('请修正标红的字段', 'error', '校验未通过'); return; }
          var roleSel = form.querySelector('[name=role]');
          data.roleLabel = roleSel.options[roleSel.selectedIndex].textContent;
          UI.withLoading(btn, async function () {
            var u = await API.createUser(data);
            UI.toast('用户「' + u.name + '」已创建，邀请邮件与飞书通知已发送（模拟）');
            api.close();
            mountUsers(ctx.root.querySelector('#st-panel-users'));
          });
        });
      }
    });
  }

  /* AUTH-001：CSV 批量导入（模板下载 / 文件读取 / 重复报告） */
  function userCsvTemplate() {
    downloadCsv('用户批量导入模板.csv', ['姓名', '邮箱', '手机号', '部门', '角色'], []);
    UI.toast('CSV 模板已下载，请按表头填写后导入');
  }

  function openImportUsersModal() {
    UI.openModal({
      title: 'CSV 批量导入用户', icon: 'upload', width: 'wide',
      subtitle: '表头：姓名, 邮箱, 手机号, 部门, 角色；重复邮箱与格式错误行会被明确跳过（AUTH-001）',
      body:
        '<div class="st-imp-steps">' +
          '<div class="st-imp-step"><span class="st-imp-no">1</span>下载标准模板并填写</div>' +
          '<div class="st-imp-step"><span class="st-imp-no">2</span>选择 CSV 文件或直接粘贴内容</div>' +
          '<div class="st-imp-step"><span class="st-imp-no">3</span>预检并导入，查看重复 / 跳过报告</div>' +
        '</div>' +
        '<div class="st-imp-toolbar"><button class="btn btn-sm" id="st-imp-tpl" type="button">' + UI.icon('download') + '下载 CSV 模板</button>' +
          '<label class="btn btn-sm st-imp-file-btn">' + UI.icon('fileText') + '选择 CSV 文件<input type="file" id="st-imp-file" accept=".csv,text/csv" hidden></label>' +
          '<span class="tiny muted" id="st-imp-file-name">未选择文件（也可直接粘贴到下方文本框）</span></div>' +
        '<textarea class="input st-imp-textarea" id="st-imp-text" placeholder="姓名,邮箱,手机号,部门,角色&#10;张三,zhangsan@qiming-tech.cn,13800002222,研发中心,研发工程师"></textarea>' +
        '<div id="st-imp-result"></div>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="st-imp-run">' + UI.icon('upload') + '预检并导入</button>',
      onMount: function (el, api) {
        var textEl = el.querySelector('#st-imp-text');
        var fileInput = el.querySelector('#st-imp-file');
        var fileName = el.querySelector('#st-imp-file-name');
        el.querySelector('#st-imp-tpl').addEventListener('click', userCsvTemplate);
        fileInput.addEventListener('change', function () {
          var f = fileInput.files && fileInput.files[0];
          if (!f) { return; }
          fileName.textContent = f.name + '（' + Math.max(1, Math.round(f.size / 1024)) + ' KB）';
          var reader = new FileReader();
          reader.onload = function () { textEl.value = String(reader.result || ''); };
          reader.readAsText(f, 'UTF-8');
        });
        el.querySelector('#st-imp-run').addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          var parsed = parseCsv(textEl.value);
          if (parsed.length < 2) {
            UI.toast('未检测到有效数据行，请包含表头与至少 1 行用户数据', 'error', 'CSV 内容为空');
            return;
          }
          var header = parsed[0].map(function (h) { return h.trim(); });
          var idx = {
            name: header.indexOf('姓名'), email: header.indexOf('邮箱'), phone: header.indexOf('手机号'),
            department: header.indexOf('部门'), role: header.indexOf('角色')
          };
          if (idx.name < 0 || idx.email < 0) {
            UI.toast('表头必须包含「姓名」和「邮箱」两列', 'error', '表头不匹配');
            return;
          }
          var rows = parsed.slice(1).map(function (r) {
            var roleCn = idx.role >= 0 ? (r[idx.role] || '').trim() : '';
            return {
              name: idx.name >= 0 ? r[idx.name] : '',
              email: idx.email >= 0 ? r[idx.email] : '',
              phone: idx.phone >= 0 ? r[idx.phone] : '',
              department: idx.department >= 0 ? r[idx.department] : '项目管理部',
              roleLabel: roleCn,
              role: ROLE_LABEL_TO_CODE[roleCn] || 'member'
            };
          });
          UI.withLoading(btn, async function () {
            var res = await API.importUsers(rows);
            var box = el.querySelector('#st-imp-result');
            box.innerHTML = importResultHtml(res);
            btn.style.display = 'none';
            var foot = btn.parentNode;
            if (foot && !foot.querySelector('#st-imp-done')) {
              var done = document.createElement('button');
              done.className = 'btn btn-primary';
              done.id = 'st-imp-done';
              done.innerHTML = UI.icon('check') + '完成';
              done.addEventListener('click', function () {
                api.close();
                mountUsers(ctx.root.querySelector('#st-panel-users'));
              });
              foot.insertBefore(done, foot.firstChild);
            }
            UI.fillIcons(box);
            UI.toast('导入完成：成功 ' + res.created.length + ' 人，跳过 ' + res.skipped.length + ' 行', res.skipped.length ? 'info' : 'success');
          });
        });
      }
    });
  }

  function importResultHtml(res) {
    var createdRows = res.created.map(function (u) {
      return '<tr><td>' + UI.avatar(u.id, 24) + '</td><td class="small">' + esc(u.name) + '</td><td class="mono small muted">' + esc(u.email) + '</td><td><span class="tag tag-green">' + esc(u.roleLabel) + '</span></td></tr>';
    }).join('');
    var skipRows = res.skipped.map(function (s) {
      return '<tr><td class="mono small muted">第 ' + s.rowNo + ' 行</td><td class="small">' + esc(s.name) + '</td><td class="mono small muted">' + esc(s.email) + '</td><td class="small" style="color:var(--red-600)">' + esc(s.reason) + '</td></tr>';
    }).join('');
    return '<div class="st-imp-result">' +
      '<div class="st-imp-summary">' +
        '<span class="tag tag-green st-imp-pill">' + UI.icon('checkCircle') + '成功导入 ' + res.created.length + ' 人</span>' +
        '<span class="tag ' + (res.skipped.length ? 'tag-red' : 'tag-outline') + ' st-imp-pill">' + UI.icon('alertCircle') + '跳过 ' + res.skipped.length + ' 行</span></div>' +
      (res.created.length ? '<div class="table-wrap"><table class="data-table"><thead><tr><th></th><th>姓名</th><th>邮箱</th><th>角色</th></tr></thead><tbody>' + createdRows + '</tbody></table></div>' : '') +
      (res.skipped.length ? '<div class="st-imp-skip-title">跳过明细（重复账号 / 数据问题）</div><div class="table-wrap"><table class="data-table"><thead><tr><th>位置</th><th>姓名</th><th>邮箱</th><th>原因</th></tr></thead><tbody>' + skipRows + '</tbody></table></div>' : '') +
      '</div>';
  }

  function bindUsersPanel(host, users) {
    var q = host.querySelector('#st-user-q');
    var timer = null;
    q.addEventListener('input', function () {
      clearTimeout(timer);
      var v = q.value;
      ctx.userQuery = v;
      timer = setTimeout(function () {
        host.querySelector('#st-user-tbody').innerHTML = userRows(users.filter(function (u) {
          if (!v.trim()) { return true; }
          return [u.name, u.email, u.phone, u.department, u.roleLabel, u.title].join(' ').toLowerCase().indexOf(v.trim().toLowerCase()) >= 0;
        }), ctx.canAdmin, Auth.uid());
        UI.fillIcons(host);
      }, 160);
    });
    var btnNew = host.querySelector('#st-user-new');
    if (btnNew) { btnNew.addEventListener('click', openUserModal); }
    var btnImp = host.querySelector('#st-user-import');
    if (btnImp) { btnImp.addEventListener('click', openImportUsersModal); }
    host.querySelector('#st-user-tbody').addEventListener('click', async function (e) {
      var b = e.target.closest('[data-user-status]');
      if (!b) { return; }
      var id = b.getAttribute('data-id');
      var next = b.getAttribute('data-user-status');
      var u = DB.user(id);
      if (next === 'disabled') {
        var ok = await UI.confirm({
          title: '禁用账号「' + u.name + '」', danger: true, confirmText: '确认禁用',
          message: '禁用后该成员将<b>无法登录系统与接收飞书通知</b>，其名下任务不会被自动转交；历史操作与审计记录保留。可随时重新启用。'
        });
        if (!ok) { return; }
        await UI.withLoading(b, async function () { await API.setUserStatus(id, 'disabled'); });
        UI.toast('账号「' + u.name + '」已禁用');
      } else {
        await UI.withLoading(b, async function () { await API.setUserStatus(id, 'active'); });
        UI.toast('账号「' + u.name + '」已重新启用');
      }
      mountUsers(host);
    });
  }

  async function mountUsers(host) {
    if (!host) { return; }
    host.innerHTML = UI.tableSkeleton(8, 8);
    var users = await API.listUsers();
    if (!ctx || !document.body.contains(host)) { return; }
    host.innerHTML = usersPanelHtml(users, ctx.userQuery || '', ctx.canAdmin, Auth.uid());
    bindUsersPanel(host, users);
    UI.fillIcons(host);
  }

  /* ================================================================
   * 2. 部门与用户组（ORG-001 层级 / 授权；ORG-002 通讯录同步 / 离职转交）
   * ================================================================ */
  function orgHtml() {
    var depts = DB.departments;
    var selected = deptById(ctx.org.selectedId) || depts[0];
    function renderDeptTree(parentId, depth) {
      return depts.filter(function (d) { return (d.parentId || null) === parentId; }).map(function (d) {
        return treeNodeHtml(d, depth) + renderDeptTree(d.id, depth + 1);
      }).join('');
    }
    var rootDept = depts.filter(function (d) { return !d.parentId; })[0];
    var tree = treeNodeHtml(rootDept, 0) + renderDeptTree(rootDept.id, 1);
    var info = DB.contactSyncInfo;
    return '<div class="st-org-grid">' +
      '<div class="card st-org-tree-card"><div class="card-head"><div class="card-title" style="font-size:14.5px">' + UI.icon('building') + '部门架构<span class="card-sub">' + depts.length + ' 个节点</span></div>' +
        '<button class="btn btn-sm st-icon-btn" id="st-dept-add" title="新增部门">' + UI.icon('plus') + '</button></div>' +
        '<div class="st-sync-box"><div class="st-sync-top"><span class="st-sync-ico">' + UI.icon('refresh') + '</span><div class="grow"><div class="st-sync-title">飞书通讯录同步</div>' +
          '<div class="tiny muted">最近：' + esc(info.lastAt) + '（' + esc(info.lastType) + '）</div></div></div>' +
          '<div class="st-sync-meta"><span>部门 ' + (info.departments + info.subDepartments) + '</span><span>用户 ' + info.users + '</span><span>已绑定 ' + info.bound + '</span></div>' +
          '<button class="btn btn-sm st-sync-btn" id="st-contact-sync">' + UI.icon('refresh') + '立即同步通讯录</button>' +
          '<div class="tiny muted" style="margin-top:6px">定时同步：每日 02:00 · 下次 ' + esc(info.nextAt) + '</div></div>' +
        '<div class="st-tree" id="st-dept-tree">' + tree + '</div></div>' +
      '<div id="st-org-detail">' + orgDetailHtml(selected) + '</div></div>' +
      '<div class="card flush" style="margin-top:16px"><div class="card-head"><div class="card-title">' + UI.icon('users') + '用户组与授权范围<span class="card-sub">按部门 / 用户组授权项目可见范围与审批流（ORG-001）</span></div></div>' +
        '<div class="st-group-grid">' + DB.userGroups.map(groupCardHtml).join('') + '</div></div>';
  }

  function treeNodeHtml(d, depth) {
    var count = deptMembers(d).length;
    return '<button type="button" class="st-tree-node' + (ctx.org.selectedId === d.id ? ' active' : '') + '" data-dept="' + d.id + '" style="padding-left:' + (12 + depth * 18) + 'px">' +
      '<span class="st-tree-ico">' + UI.icon(d.isRoot ? 'building' : 'grid') + '</span>' +
      '<span class="grow st-tree-name">' + esc(d.name) + '</span>' +
      '<span class="st-tree-count">' + count + '</span></button>';
  }

  function orgDetailHtml(d) {
    var members = deptMembers(d);
    var leader = d.leaderId ? DB.user(d.leaderId) : null;
    var children = DB.departments.filter(function (c) { return c.parentId === d.id; });
    var chips = members.map(function (u) {
      return '<span class="st-member-chip" title="' + esc(u.roleLabel) + '">' + UI.avatar(u.id, 22) + '<span>' + esc(u.name) + '</span></span>';
    }).join('');
    return '<div class="card st-dept-detail"><div class="card-head"><div class="card-title">' + UI.icon('building') + esc(d.name) +
        (d.isRoot ? '<span class="tag tag-violet">集团根组织</span>' : '<span class="tag tag-outline">' + esc(d.feishuDeptId) + '</span>') + '</div>' +
      '<div class="card-extra">' +
        '<button class="btn btn-sm" id="st-transfer">' + UI.icon('send') + '离职任务转交</button>' +
        '<button class="btn btn-sm" id="st-dept-add-child">' + UI.icon('plus') + '新增子部门</button>' +
      '</div></div>' +
      '<div class="st-info-grid">' +
        '<div class="st-info-item"><label>部门负责人</label><div class="st-info-val">' + (leader ? UI.avatar(leader.id, 26) + '<span>' + esc(leader.name) + ' · ' + esc(leader.roleLabel) + '</span>' : '<span class="muted small">未设置</span>') + '</div></div>' +
        '<div class="st-info-item"><label>成员人数</label><div class="st-info-val"><b class="num">' + members.length + '</b> 人（含下级聚合）</div></div>' +
        '<div class="st-info-item"><label>下级部门</label><div class="st-info-val"><b class="num">' + children.length + '</b> 个' + (children.length ? '：' + children.map(function (c) { return esc(c.name); }).join(' / ') : '') + '</div></div>' +
        '<div class="st-info-item"><label>飞书部门 ID</label><div class="st-info-val mono small">' + esc(d.feishuDeptId) + '</div></div>' +
      '</div>' +
      '<div class="st-members-title">部门成员 <span class="tiny muted">（' + members.length + '）</span></div>' +
      '<div class="st-member-chips">' + (chips || '<span class="small muted">暂无直接成员，可在飞书通讯录同步后自动归集</span>') + '</div></div>';
  }

  function groupCardHtml(g) {
    var members = g.memberIds.map(function (id) { return DB.user(id); }).filter(Boolean);
    var avatars = members.map(function (u) { return UI.avatar(u.id, 26); }).join('');
    return '<div class="st-group-card"><div class="st-group-head"><div class="st-group-name">' + UI.icon('shield') + esc(g.name) + '</div>' +
      '<div class="st-group-avatars">' + avatars + '<span class="st-group-n">' + members.length + ' 人</span></div></div>' +
      '<div class="small muted st-group-desc">' + esc(g.desc) + '</div>' +
      '<div class="st-scope-line"><span>' + UI.icon('grid') + '项目授权</span><b>' + esc(g.scopeProjects) + '</b></div>' +
      '<div class="st-scope-line"><span>' + UI.icon('checkCircle') + '审批授权</span><b>' + esc(g.scopeFlows) + '</b></div></div>';
  }

  function openDeptModal(parentId) {
    UI.openModal({
      title: '新增部门', icon: 'building', width: 'narrow',
      subtitle: '部门将同步映射为飞书通讯录部门（原型仅生成本地映射 ID）',
      body: '<form id="st-dept-form" novalidate>' +
        UI.field('部门名称', '<input class="input" name="name" maxlength="20" placeholder="例如：平台工程组" />', { required: true }) +
        UI.field('上级部门', '<select class="select" name="parentId">' + deptOptionsHtml(parentId || 'd0') + '</select>', { required: true }) +
        UI.field('部门负责人', '<select class="select" name="leaderId"><option value="">暂不设置</option>' + DB.users.map(function (u) { return '<option value="' + u.id + '">' + esc(u.name) + ' · ' + esc(u.department) + '</option>'; }).join('') + '</select>') +
        '</form>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="st-dept-submit">' + UI.icon('check') + '保存部门</button>',
      onMount: function (el, api) {
        el.querySelector('#st-dept-submit').addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          var form = el.querySelector('#st-dept-form');
          var data = UI.validate(form, { name: [{ required: true, msg: '请输入部门名称' }, { minLen: 2, msg: '名称至少 2 个字符' }] });
          if (!data) { return; }
          UI.withLoading(btn, async function () {
            await API.createDepartment(data);
            UI.toast('部门「' + data.name + '」已创建并写入审计');
            api.close();
            mountOrg(ctx.root.querySelector('#st-panel-org'));
          });
        });
      }
    });
  }

  function openTransferModal() {
    UI.openModal({
      title: '离职人员任务批量转交', icon: 'send', width: 'wide',
      subtitle: 'ORG-002：将离职成员名下的负责人任务与协助人任务批量转交给接收人，操作写入审计',
      body: '<form id="st-transfer-form" novalidate><div class="form-grid">' +
        UI.field('离职 / 待转交成员', '<select class="select" name="fromId">' + DB.users.map(function (u) { return '<option value="' + u.id + '">' + esc(u.name) + ' · ' + esc(u.department) + ' · ' + esc(u.roleLabel) + '</option>'; }).join('') + '</select>', { required: true }) +
        UI.field('任务接收人', '<select class="select" name="toId">' + DB.users.map(function (u) { return '<option value="' + u.id + '"' + (u.id === 'u01' ? ' selected' : '') + '>' + esc(u.name) + ' · ' + esc(u.department) + '</option>'; }).join('') + '</select>', { required: true }) +
        '</div><div class="st-transfer-hint">' + UI.icon('info') + '转交范围：该成员作为 <b>负责人（ownerId）</b> 的全部任务，以及作为 <b>协助人（assigneeIds）</b> 的任务；已完成 / 已取消任务保留历史负责人记录。</div></form>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="st-transfer-submit">' + UI.icon('send') + '执行批量转交</button>',
      onMount: function (el, api) {
        var form = el.querySelector('#st-transfer-form');
        form.querySelector('[name=fromId]').value = 'u11';
        el.querySelector('#st-transfer-submit').addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          var fromId = form.querySelector('[name=fromId]').value;
          var toId = form.querySelector('[name=toId]').value;
          if (fromId === toId) { UI.toast('转出人与接收人不能为同一人', 'error', '请重新选择'); return; }
          UI.withLoading(btn, async function () {
            var res = await API.transferUserTasks(fromId, toId);
            var from = DB.user(fromId), to = DB.user(toId);
            api.close();
            UI.toast('已转交「' + from.name + '」的任务：负责人 ' + res.ownerCount + ' 个、协助 ' + res.memberCount + ' 个 → ' + to.name);
          });
        });
      }
    });
  }

  function bindOrg(host) {
    host.querySelector('#st-dept-tree').addEventListener('click', function (e) {
      var node = e.target.closest('[data-dept]');
      if (!node) { return; }
      ctx.org.selectedId = node.getAttribute('data-dept');
      paintOrg(host);
    });
    var syncBtn = host.querySelector('#st-contact-sync');
    syncBtn.addEventListener('click', function () {
      UI.withLoading(syncBtn, async function () {
        var res = await API.syncContactNow();
        UI.toast('通讯录同步完成：部门 ' + res.info.departments + ' / 用户 ' + res.info.users + '，绑定 ' + res.info.bound + ' 人');
        paintOrg(host);
      });
    });
    host.querySelector('#st-dept-add').addEventListener('click', function () { openDeptModal('d0'); });
    host.querySelector('#st-dept-add-child').addEventListener('click', function () { openDeptModal(ctx.org.selectedId); });
    host.querySelector('#st-transfer').addEventListener('click', openTransferModal);
  }

  function paintOrg(host) {
    host.innerHTML = orgHtml();
    bindOrg(host);
    UI.fillIcons(host);
  }

  async function mountOrg(host) {
    if (!host) { return; }
    host.innerHTML = UI.tableSkeleton(6, 4);
    await Promise.all([API.listDepartments(), API.listUserGroups()]);
    if (!ctx || !document.body.contains(host)) { return; }
    if (!ctx.org) { ctx.org = { selectedId: 'd0' }; }
    paintOrg(host);
  }

  /* ================================================================
   * 3. 角色权限与安全（AUTH-004 矩阵 / AUTH-002 策略 / AUTH-005 登录日志）
   * ================================================================ */
  function securityHtml(policy, logs, filter) {
    var rows = logs.filter(function (l) { return filter === 'all' || l.result === filter; });
    return '<div class="st-sec-grid">' +
      '<div class="card"><div class="card-head"><div class="card-title">' + UI.icon('lock') + '密码、锁定与会话策略</div></div>' +
        '<form id="st-sec-form" class="st-sec-form">' +
          '<div class="st-form-row"><label>密码最小长度</label><input class="input input-sm st-w120" type="number" name="passwordMinLength" min="8" max="32" value="' + policy.passwordMinLength + '"><span class="tiny muted">位（当前 ≥ ' + policy.passwordMinLength + '）</span></div>' +
          '<div class="st-form-row"><label>密码复杂度</label><span class="small">' + esc(policy.passwordComplexity) + '</span></div>' +
          '<div class="st-form-row"><label>密码过期周期</label><input class="input input-sm st-w120" type="number" name="passwordExpireDays" min="0" max="365" value="' + policy.passwordExpireDays + '"><span class="tiny muted">天（0 = 永不过期）</span></div>' +
          '<div class="st-form-row"><label>连续失败锁定</label><input class="input input-sm st-w120" type="number" name="failLockThreshold" min="3" max="20" value="' + policy.failLockThreshold + '"><span class="tiny muted">次后锁定 ' + policy.failLockMinutes + ' 分钟</span></div>' +
          '<div class="st-form-row"><label>锁定时长</label><input class="input input-sm st-w120" type="number" name="failLockMinutes" min="5" max="1440" value="' + policy.failLockMinutes + '"><span class="tiny muted">分钟</span></div>' +
          '<div class="st-form-row"><label>会话有效期</label><input class="input input-sm st-w120" type="number" name="sessionHours" min="1" max="168" value="' + policy.sessionHours + '"><span class="tiny muted">小时（超时需重新登录）</span></div>' +
          '<div class="st-form-actions"><button type="button" class="btn btn-primary btn-sm" id="st-sec-save">' + UI.icon('save') + '保存密码与会话策略</button></div>' +
        '</form></div>' +
      '<div class="card"><div class="card-head"><div class="card-title">' + UI.icon('key') + '认证与访问控制（AUTH-005）</div></div>' +
        '<div class="st-switch-rows">' +
          switchRowHtml('mfaAdmin', '管理员 / PMO 强制 MFA', '管理员、PMO 与财务角色登录必须完成飞书 / 验证器二次校验', policy.mfaAdmin) +
          switchRowHtml('mfaAll', '全员强制 MFA', '开启后所有成员登录均需二次验证（建议分批灰度）', policy.mfaAll) +
          switchRowHtml('ssoEnabled', '企业 SSO 单点登录', '预集成 ' + policy.ssoProvider, policy.ssoEnabled) +
          switchRowHtml('ipAllowlistEnabled', '后台 IP 白名单', '仅允许办公网 / VPN 网段访问系统管理接口', policy.ipAllowlistEnabled) +
        '</div>' +
        '<div class="st-cidr-box' + (policy.ipAllowlistEnabled ? ' is-on' : '') + '">' + UI.icon('shield') + '<span class="mono small">' + esc(policy.ipAllowlist) + '</span><span class="tag ' + (policy.ipAllowlistEnabled ? 'tag-green' : 'tag-outline') + '">' + (policy.ipAllowlistEnabled ? '白名单生效中' : '白名单未启用') + '</span></div>' +
      '</div></div>' +
      '<div class="card flush" style="margin-top:16px"><div class="card-head"><div class="card-title">' + UI.icon('shield') + '角色权限矩阵（RBAC / AUTH-004）<span class="card-sub">口径与原型内路由、按钮、成本费率门控一致</span></div>' +
        '<div class="st-mx-legend"><span class="st-mx st-mx-full">全部</span><span class="st-mx st-mx-appr">审批</span><span class="st-mx st-mx-write">编辑</span><span class="st-mx st-mx-read">查看</span><span class="st-mx st-mx-none">—</span></div></div>' +
        '<div class="table-wrap"><table class="data-table st-mx-table"><thead><tr><th>功能模块</th>' +
          ROLE_COLUMNS.map(function (r) { return '<th class="center">' + r[1] + '</th>'; }).join('') +
        '</tr></thead><tbody>' + MATRIX_ROWS.map(function (row) {
          return '<tr><td class="small strong">' + esc(row.m) + '</td>' + row.c.map(mxCell).join('') + '</tr>';
        }).join('') + '</tbody></table></div></div>' +
      '<div class="card flush" style="margin-top:16px"><div class="card-head"><div class="card-title">' + UI.icon('history') + '登录日志<span class="card-sub">AUTH-005：成功 / 失败 / MFA 登录全记录，保留 180 天</span></div>' +
        '<select class="select input-sm" id="st-login-filter" style="height:32px"><option value="all">全部结果</option><option value="success">仅成功</option><option value="fail">仅失败</option></select></div>' +
        '<div class="table-wrap"><table class="data-table"><thead><tr><th style="width:160px">时间</th><th style="width:140px">用户</th><th style="width:90px">结果</th><th style="width:130px">来源 IP</th><th style="width:120px">地点</th><th>设备 / 客户端</th><th style="width:90px">MFA</th></tr></thead><tbody>' +
        rows.map(loginRowHtml).join('') + '</tbody></table></div></div>';
  }

  function switchRowHtml(key, title, desc, checked) {
    return '<div class="st-switch-row"><div class="grow"><div class="st-switch-title">' + esc(title) + '</div><div class="tiny muted">' + esc(desc) + '</div></div>' +
      sw(checked, 'data-policy-switch="' + key + '"') + '</div>';
  }
  function mxCell(v) {
    var map = { full: ['st-mx-full', '全部'], approve: ['st-mx-appr', '审批'], write: ['st-mx-write', '编辑'], read: ['st-mx-read', '查看'], none: ['st-mx-none', '—'] };
    var c = map[v] || map.none;
    return '<td class="center"><span class="st-mx ' + c[0] + '">' + c[1] + '</span></td>';
  }
  function loginRowHtml(l) {
    var u = DB.user(l.userId);
    var fail = l.result === 'fail';
    return '<tr class="' + (fail ? 'st-login-fail' : '') + '"><td class="mono small">' + esc(l.time) + '</td>' +
      '<td><div class="row-flex">' + UI.avatar(l.userId, 26) + '<span class="small">' + esc(u.name) + '</span></div></td>' +
      '<td>' + (fail ? '<span class="tag tag-red tag-dot">失败</span><div class="tiny" style="color:var(--red-600);margin-top:2px">' + esc(l.reason || '') + '</div>' : '<span class="tag tag-green tag-dot">成功</span>') + '</td>' +
      '<td class="mono small muted">' + esc(l.ip) + '</td><td class="small muted">' + esc(l.location || '—') + '</td>' +
      '<td class="small muted">' + esc(l.device) + '</td>' +
      '<td>' + (l.mfa ? '<span class="tag tag-violet">MFA</span>' : '<span class="tiny muted">—</span>') + '</td></tr>';
  }

  function bindSecurity(host, policy, logs) {
    host.querySelectorAll('[data-policy-switch]').forEach(function (input) {
      input.addEventListener('change', function () {
        var key = input.getAttribute('data-policy-switch');
        var patch = {}; patch[key] = input.checked;
        API.updateSecurityPolicy(patch).then(function () {
          UI.toast('「' + key + '」已' + (input.checked ? '开启' : '关闭') + '，并写入审计');
          var box = host.querySelector('.st-cidr-box');
          if (box && key === 'ipAllowlistEnabled') {
            box.classList.toggle('is-on', input.checked);
            var tag = box.querySelector('.tag');
            if (tag) { tag.className = 'tag ' + (input.checked ? 'tag-green' : 'tag-outline'); tag.textContent = input.checked ? '白名单生效中' : '白名单未启用'; }
          }
        });
      });
    });
    host.querySelector('#st-sec-save').addEventListener('click', function (ev) {
      var btn = ev.currentTarget;
      var form = host.querySelector('#st-sec-form');
      var data = UI.validate(form, {
        passwordMinLength: [{ required: true }, { test: function (v) { return Number(v) >= 8 && Number(v) <= 32; }, msg: '长度需在 8–32 之间' }],
        passwordExpireDays: [{ required: true }, { test: function (v) { return Number(v) >= 0 && Number(v) <= 365; }, msg: '周期需在 0–365 天' }],
        failLockThreshold: [{ required: true }, { test: function (v) { return Number(v) >= 3 && Number(v) <= 20; }, msg: '阈值需在 3–20 次' }],
        failLockMinutes: [{ required: true }, { test: function (v) { return Number(v) >= 5 && Number(v) <= 1440; }, msg: '时长需在 5–1440 分钟' }],
        sessionHours: [{ required: true }, { test: function (v) { return Number(v) >= 1 && Number(v) <= 168; }, msg: '会话需在 1–168 小时' }]
      });
      if (!data) { return; }
      Object.keys(data).forEach(function (k) { data[k] = Number(data[k]); });
      UI.withLoading(btn, async function () {
        await API.updateSecurityPolicy(data);
        UI.toast('密码与锁定策略已保存，新策略对后续登录生效');
      });
    });
    var filter = host.querySelector('#st-login-filter');
    filter.value = ctx.secFilter || 'all';
    filter.addEventListener('change', function () {
      ctx.secFilter = filter.value;
      host.innerHTML = securityHtml(policy, logs, ctx.secFilter);
      bindSecurity(host, policy, logs);
      UI.fillIcons(host);
    });
  }

  async function mountSecurity(host) {
    if (!host) { return; }
    host.innerHTML = UI.tableSkeleton(10, 5);
    var res = await Promise.all([API.getSecurityPolicy(), API.listLoginLogs()]);
    if (!ctx || !document.body.contains(host)) { return; }
    host.innerHTML = securityHtml(res[0], res[1], ctx.secFilter || 'all');
    bindSecurity(host, res[0], res[1]);
    UI.fillIcons(host);
  }

  /* ================================================================
   * 4. 费率管理（保留 Round19 既有能力）
   * ================================================================ */
  function ratesPanelHtml(rates) {
    var avg = Math.round(rates.reduce(function (s, r) { return s + r.hourlyRate; }, 0) / rates.length);
    var max = Math.max.apply(null, rates.map(function (r) { return r.hourlyRate; }));
    var roleCount = rates.filter(function (r) { return r.targetType === 'role'; }).length;
    return '<div class="grid grid-4" style="margin-bottom:16px">' +
      [{ l: '费率条目', v: rates.length, u: '条', i: 'receipt', t: 'green' },
       { l: '平均小时费率', v: '¥' + avg, u: '/h', i: 'coin', t: 'blue' },
       { l: '最高费率', v: '¥' + max, u: '/h', i: 'trendUp', t: 'amber' },
       { l: '角色级费率', v: roleCount, u: '条', i: 'shield', t: 'violet' }]
        .map(function (k) {
          return '<div class="card kpi-card" style="cursor:default"><div class="kpi-top"><span class="kpi-label">' + k.l + '</span><span class="kpi-ico ico-tone-' + k.t + '">' + UI.icon(k.i) + '</span></div>' +
            '<div class="kpi-value num" style="font-size:27px">' + k.v + '<span class="unit">' + k.u + '</span></div></div>';
        }).join('') + '</div>' +
      '<div class="card flush reveal"><div class="card-head"><div class="card-title">' + UI.icon('coin') + '人工成本费率表<span class="card-sub">用于工时成本归集与项目预算偏差分析，币种 CNY（含税）</span></div>' +
        '<button class="btn btn-primary btn-sm" id="st-rate-new">' + UI.icon('plus') + '新增费率</button></div>' +
        '<div class="table-wrap"><table class="data-table"><thead><tr>' +
          '<th>计价对象</th><th>类型</th><th>角色 / 部门</th><th class="right">小时费率</th><th>生效区间</th><th>状态</th>' +
        '</tr></thead><tbody>' + rates.map(rateRow).join('') + '</tbody></table></div></div>';
  }

  function rateRow(r) {
    var isUser = r.targetType === 'user';
    var active = DB.meta.today >= r.effectiveFrom && DB.meta.today <= r.effectiveTo;
    return '<tr><td><div class="row-flex" style="gap:10px">' +
        (isUser ? UI.avatar(r.targetId, 32) : '<span class="avatar avatar-32" data-av="role" style="background:#334155;color:#fff">' + UI.icon('shield') + '</span>') +
        '<div class="cell-primary">' + esc(r.name) + '</div></div></td>' +
      '<td>' + (isUser ? '<span class="tag tag-blue">个人费率</span>' : '<span class="tag tag-violet">角色费率</span>') + '</td>' +
      '<td class="small muted">' + esc(r.roleName) + '</td>' +
      '<td class="right"><span class="mono strong" style="font-size:15px;color:var(--pine-700)">¥' + r.hourlyRate + '</span><span class="tiny muted"> /h</span></td>' +
      '<td class="mono small">' + esc(r.effectiveFrom) + ' ~ ' + esc(r.effectiveTo) + '</td>' +
      '<td>' + (active ? '<span class="tag tag-green tag-dot">生效中</span>' : '<span class="tag tag-outline">未生效 / 已失效</span>') + '</td></tr>';
  }

  function openRateModal() {
    UI.openModal({
      title: '新增费率', icon: 'coin', width: 'wide',
      subtitle: '支持针对具体成员或角色设置阶段性小时费率，新费率仅影响生效区间内的成本核算',
      body: '<form id="st-rate-form" novalidate><div class="form-grid">' +
        UI.field('费率类型', '<select class="select" name="targetType" id="st-rate-type"><option value="user">按成员（个人费率）</option><option value="role">按角色（统一费率）</option></select>', { required: true }) +
        UI.field('计价对象', '<select class="select" name="targetId" id="st-rate-target">' + UI.userOptions('u02') + '</select>', { required: true }) +
        UI.field('小时费率（CNY/h）', '<input class="input" type="number" name="hourlyRate" min="1" max="2000" step="5" value="200" />', { required: true }) +
        UI.field('角色 / 部门名称', '<input class="input" name="roleName" value="研发工程师" placeholder="例如：高级前端工程师" />', { required: true }) +
        UI.field('生效日期', '<input class="input" type="date" name="effectiveFrom" value="2027-01-01" />', { required: true }) +
        UI.field('失效日期', '<input class="input" type="date" name="effectiveTo" value="2027-12-31" />', { required: true }) +
        '</div></form>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="st-rate-submit">' + UI.icon('check') + '保存费率</button>',
      onMount: function (el, api) {
        var typeSel = el.querySelector('#st-rate-type');
        var targetSel = el.querySelector('#st-rate-target');
        var roleName = el.querySelector('[name=roleName]');
        typeSel.addEventListener('change', function () {
          if (typeSel.value === 'role') {
            targetSel.innerHTML = ['研发工程师', '测试工程师', '项目经理', 'UI/UX 设计师', '成本会计'].map(function (r, i) {
              return '<option value="role-' + i + '">' + r + '</option>';
            }).join('');
            roleName.value = '研发工程师';
          } else {
            targetSel.innerHTML = UI.userOptions('u02');
            roleName.value = DB.user('u02').roleLabel;
          }
        });
        targetSel.addEventListener('change', function () {
          if (typeSel.value === 'user') { var u = DB.user(targetSel.value); if (u) { roleName.value = u.roleLabel; } }
          else { roleName.value = targetSel.options[targetSel.selectedIndex].textContent; }
        });
        el.querySelector('#st-rate-submit').addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          var form = el.querySelector('#st-rate-form');
          var data = UI.validate(form, {
            targetType: [{ required: true }],
            targetId: [{ required: true, msg: '请选择计价对象' }],
            hourlyRate: [{ required: true, msg: '请填写费率' }, { test: function (v) { return Number(v) > 0 && Number(v) <= 2000; }, msg: '费率需在 1–2000 之间' }],
            roleName: [{ required: true, msg: '请填写角色 / 部门名称' }],
            effectiveFrom: [{ required: true, msg: '请选择生效日期' }],
            effectiveTo: [{ required: true, msg: '请选择失效日期' }, { test: function (v, d) { return !d.effectiveFrom || v > d.effectiveFrom; }, msg: '失效日期必须晚于生效日期' }]
          });
          if (!data) { UI.toast('请修正标红的字段', 'error', '校验未通过'); return; }
          UI.withLoading(btn, async function () {
            if (data.targetType === 'role') { data.name = data.roleName + '（角色费率）'; }
            else { var u = DB.user(data.targetId); data.name = u ? u.name : data.targetId; }
            var r = await API.createRate(data);
            UI.toast('费率 ¥' + r.hourlyRate + '/h 已保存，将在 ' + r.effectiveFrom + ' 起生效');
            api.close();
            mountRates(ctx.root.querySelector('#st-panel-rates'));
          });
        });
      }
    });
  }

  function bindRatesPanel(host) {
    host.querySelector('#st-rate-new').addEventListener('click', openRateModal);
  }

  async function mountRates(host) {
    if (!host) { return; }
    host.innerHTML = UI.tableSkeleton(6, 5);
    var rates = await API.listRates();
    if (!ctx || !document.body.contains(host)) { return; }
    host.innerHTML = ratesPanelHtml(rates);
    bindRatesPanel(host);
    UI.fillIcons(host);
  }

  /* ================================================================
   * 5. 自定义字段（TASK-004：7 类字段 / 必填 / 显隐 / 停用 / 删除）
   * ================================================================ */
  function fieldsPanelHtml(fields) {
    return '<div class="card flush reveal"><div class="card-head"><div class="card-title">' + UI.icon('sliders') + '自定义字段<span class="card-sub">扩展任务、项目、里程碑与费用对象；控制必填、表单显示与启用状态（TASK-004）</span></div>' +
      '<button class="btn btn-primary btn-sm" id="st-cf-new">' + UI.icon('plus') + '新增字段</button></div>' +
      '<div class="table-wrap"><table class="data-table st-cf-table"><thead><tr>' +
        '<th>字段名称 / 编码</th><th>类型</th><th>适用对象</th><th>规则与选项</th><th class="center">必填</th><th class="center">表单显示</th><th class="center">启用</th><th>更新信息</th><th class="right">操作</th>' +
      '</tr></thead><tbody>' + fields.map(fieldRowHtml).join('') + '</tbody></table></div></div>';
  }

  function fieldRowHtml(f) {
    var opts = (f.options || []).slice(0, 4).map(function (o) { return '<span class="tag tag-outline st-cf-opt">' + esc(o) + '</span>'; }).join('');
    if ((f.options || []).length > 4) { opts += '<span class="tiny muted"> +' + (f.options.length - 4) + '</span>'; }
    var rule = f.type === 'select' || f.type === 'multiSelect'
      ? '<div class="st-cf-opts">' + (opts || '<span class="tiny muted">未配置选项</span>') + '</div>'
      : '<span class="tiny muted">—</span>';
    var updater = DB.user(f.updatedBy);
    return '<tr class="' + (f.enabled ? '' : 'st-user-row-off') + '"><td><div class="cell-primary">' + esc(f.name) + '</div><div class="cell-sub mono">' + esc(f.code) + '</div></td>' +
      '<td><span class="tag tag-blue">' + FIELD_TYPE_LABEL[f.type] + '</span></td>' +
      '<td><span class="tag tag-outline">' + APPLIES_LABEL[f.appliesTo] + '</span></td>' +
      '<td>' + rule + '</td>' +
      '<td class="center">' + (f.required ? '<span class="tag tag-red">必填</span>' : '<span class="tiny muted">选填</span>') + '</td>' +
      '<td class="center">' + sw(f.visibleInForm, 'data-cf-patch="visibleInForm" data-id="' + f.id + '"') + '</td>' +
      '<td class="center">' + sw(f.enabled, 'data-cf-patch="enabled" data-id="' + f.id + '"') + '</td>' +
      '<td class="small muted"><div class="mono">' + esc(f.updatedAt) + '</div><div>' + esc(updater ? updater.name : f.updatedBy) + '</div></td>' +
      '<td class="right"><div class="st-row-actions"><button class="btn btn-sm st-row-btn" data-cf-edit="' + f.id + '">' + UI.icon('edit') + '编辑</button>' +
        '<button class="btn btn-sm st-row-btn st-row-danger" data-cf-del="' + f.id + '">' + UI.icon('trash') + '</button></div></td></tr>';
  }

  function openFieldModal(existing) {
    var f = existing || { name: '', code: '', type: 'text', appliesTo: 'task', options: [], required: false, visibleInForm: true };
    var isOptionType = f.type === 'select' || f.type === 'multiSelect';
    UI.openModal({
      title: existing ? '编辑自定义字段' : '新增自定义字段', icon: 'sliders', width: 'wide',
      subtitle: '字段编码创建后不可修改；单选 / 多选支持逗号或换行分隔的选项',
      body: '<form id="st-cf-form" novalidate><div class="form-grid">' +
        UI.field('字段名称', '<input class="input" name="name" maxlength="20" value="' + esc(f.name) + '" placeholder="例如：客户等级" />', { required: true }) +
        UI.field('字段编码（英文）', '<input class="input mono" name="code" maxlength="40" value="' + esc(f.code) + '" placeholder="customer_level"' + (existing ? ' disabled' : '') + ' />') +
        UI.field('字段类型', '<select class="select" name="type" id="st-cf-type">' + FIELD_TYPES.map(function (t) { return '<option value="' + t[0] + '"' + (t[0] === f.type ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select>', { required: true }) +
        UI.field('适用对象', '<select class="select" name="appliesTo">' + APPLIES_TO.map(function (t) { return '<option value="' + t[0] + '"' + (t[0] === f.appliesTo ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select>', { required: true }) +
        UI.field('选项（仅单选 / 多选）', '<textarea class="input" name="options" id="st-cf-options" rows="2" placeholder="战略客户, 重点客户, 普通客户"' + (isOptionType ? '' : ' disabled') + '>' + esc((f.options || []).join(', ')) + '</textarea>', { cls: 'span-2' }) +
        '<div class="st-check-field span-2"><label class="st-check-line">' + sw(f.required, 'id="st-cf-required"') + '<span>该字段必填（表单提交时校验）</span></label>' +
        '<label class="st-check-line">' + sw(f.visibleInForm, 'id="st-cf-visible"') + '<span>在新建 / 编辑表单中显示</span></label></div>' +
        '</div></form>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="st-cf-submit">' + UI.icon('check') + (existing ? '保存修改' : '创建字段') + '</button>',
      onMount: function (el, api) {
        var typeSel = el.querySelector('#st-cf-type');
        var optArea = el.querySelector('#st-cf-options');
        typeSel.addEventListener('change', function () {
          var opt = typeSel.value === 'select' || typeSel.value === 'multiSelect';
          optArea.disabled = !opt;
        });
        el.querySelector('#st-cf-submit').addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          var form = el.querySelector('#st-cf-form');
          var data = UI.validate(form, {
            name: [{ required: true, msg: '请输入字段名称' }, { minLen: 2, msg: '名称至少 2 个字符' }],
            code: existing ? [] : [{ test: function (v) { return !v || /^[a-z][a-z0-9_]*$/.test(v); }, msg: '编码需为小写字母开头的字母 / 数字 / 下划线' }]
          });
          if (!data) { return; }
          var type = form.querySelector('[name=type]').value;
          var options = (form.querySelector('[name=options]').value || '').split(/[,，\n]/).map(function (s) { return s.trim(); }).filter(Boolean);
          if ((type === 'select' || type === 'multiSelect') && !options.length) {
            UI.toast('单选 / 多选字段至少配置 1 个选项', 'error', '选项缺失');
            return;
          }
          var payload = {
            name: data.name, type: type, appliesTo: form.querySelector('[name=appliesTo]').value,
            options: options, required: el.querySelector('#st-cf-required').checked,
            visibleInForm: el.querySelector('#st-cf-visible').checked
          };
          UI.withLoading(btn, async function () {
            if (existing) { await API.updateCustomField(existing.id, payload); UI.toast('字段「' + payload.name + '」已更新'); }
            else { await API.createCustomField(Object.assign({ code: data.code }, payload)); UI.toast('字段「' + payload.name + '」已创建'); }
            api.close();
            mountFields(ctx.root.querySelector('#st-panel-fields'));
          });
        });
      }
    });
  }

  function bindFields(host, fields) {
    host.querySelector('#st-cf-new').addEventListener('click', function () { openFieldModal(null); });
    host.querySelector('tbody').addEventListener('click', async function (e) {
      var editBtn = e.target.closest('[data-cf-edit]');
      var delBtn = e.target.closest('[data-cf-del]');
      if (editBtn) {
        var f = fields.filter(function (x) { return x.id === editBtn.getAttribute('data-cf-edit'); })[0];
        openFieldModal(f);
      } else if (delBtn) {
        var id = delBtn.getAttribute('data-cf-del');
        var target = fields.filter(function (x) { return x.id === id; })[0];
        var ok = await UI.confirm({ title: '删除自定义字段', danger: true, confirmText: '确认删除', message: '确定删除字段「<b>' + esc(target.name) + '</b>」吗？历史数据中的该字段值将不再展示，此操作写入审计。' });
        if (!ok) { return; }
        await API.deleteCustomField(id);
        UI.toast('字段「' + target.name + '」已删除');
        mountFields(host);
      }
    });
    host.querySelectorAll('[data-cf-patch]').forEach(function (input) {
      input.addEventListener('change', function () {
        var id = input.getAttribute('data-id');
        var key = input.getAttribute('data-cf-patch');
        var patch = {}; patch[key] = input.checked;
        API.updateCustomField(id, patch).then(function () {
          UI.toast('字段已' + (key === 'enabled' ? (input.checked ? '启用' : '停用') : (input.checked ? '设置为表单显示' : '从表单隐藏')));
          mountFields(host);
        });
      });
    });
  }

  async function mountFields(host) {
    if (!host) { return; }
    host.innerHTML = UI.tableSkeleton(8, 9);
    var fields = await API.listCustomFields();
    if (!ctx || !document.body.contains(host)) { return; }
    host.innerHTML = fieldsPanelHtml(fields);
    bindFields(host, fields);
    UI.fillIcons(host);
  }

  /* ================================================================
   * 6. 项目模板（PROJ-003：模板库 / 详情抽屉 / 从模板建项目）
   * ================================================================ */
  var TPL_TONES = ['st-tpl-tone-pine', 'st-tpl-tone-violet', 'st-tpl-tone-amber', 'st-tpl-tone-blue', 'st-tpl-tone-slate'];
  function templatesPanelHtml(list) {
    return '<div class="st-tpl-grid">' + list.map(function (t, i) {
      var m = t.metrics;
      return '<div class="card st-tpl-card' + (t.enabled ? '' : ' is-off') + '">' +
        '<div class="st-tpl-top"><span class="st-tpl-ico ' + TPL_TONES[i % TPL_TONES.length] + '">' + UI.icon('layers') + '</span>' +
          '<span class="tag tag-outline mono">' + esc(t.code) + '</span>' +
          '<span class="grow"></span>' + sw(t.enabled, 'data-tpl-switch="' + t.id + '"') + '</div>' +
        '<h3 class="st-tpl-name">' + esc(t.name) + '</h3>' +
        '<p class="st-tpl-desc">' + esc(t.desc) + '</p>' +
        '<div class="st-tpl-tags">' + t.tags.map(function (x) { return '<span class="tag tag-blue">' + esc(x) + '</span>'; }).join('') + '</div>' +
        '<div class="st-tpl-metrics">' +
          '<div><b>' + m.wbs + '</b><span>WBS 任务</span></div><div><b>' + m.milestones + '</b><span>里程碑</span></div>' +
          '<div><b>' + m.roles + '</b><span>角色</span></div><div><b>' + m.approvals + '</b><span>审批流</span></div>' +
          '<div><b>' + m.reports + '</b><span>报表</span></div></div>' +
        '<div class="st-tpl-foot"><span class="tiny muted">被使用 ' + t.uses + ' 次 · 更新 ' + esc(t.updatedAt) + '</span>' +
          '<span class="st-tpl-btns"><button class="btn btn-sm" data-tpl-detail="' + t.id + '">' + UI.icon('fileText') + '详情</button>' +
          '<button class="btn btn-primary btn-sm" data-tpl-new="' + t.id + '"' + (t.enabled ? '' : ' disabled') + '>' + UI.icon('plus') + '用此模板</button></span></div></div>';
    }).join('') + '</div>';
  }

  function openTemplateDetail(t) {
    var body =
      '<div class="st-tpl-detail-head"><p class="st-tpl-desc">' + esc(t.desc) + '</p><div class="st-tpl-tags">' + t.tags.map(function (x) { return '<span class="tag tag-blue">' + esc(x) + '</span>'; }).join('') + '</div></div>' +
      '<div class="st-tpl-metrics st-tpl-metrics-lg">' +
        [['WBS 任务', t.metrics.wbs], ['关键里程碑', t.metrics.milestones], ['预置角色', t.metrics.roles], ['审批节点', t.metrics.approvals], ['报表模板', t.metrics.reports]].map(function (k) {
          return '<div><b>' + k[1] + '</b><span>' + k[0] + '</span></div>';
        }).join('') + '</div>' +
      '<div class="st-detail-sec-title">' + UI.icon('grid') + '阶段划分与里程碑</div>' +
      '<div class="st-steps">' + t.stages.map(function (s, i) {
        return '<div class="st-step"><div class="st-step-dot">' + (i + 1) + '</div><div class="st-step-body"><div class="st-step-name">' + esc(s.name) + '<span class="tag tag-outline">' + s.tasks + ' 个 WBS 任务</span></div>' +
          '<div class="st-step-ms">' + UI.icon('checkCircle') + '<span>里程碑：' + esc(s.milestone) + '</span></div></div></div>';
      }).join('') + '</div>' +
      '<div class="st-detail-cols"><div><div class="st-detail-sec-title">' + UI.icon('users') + '预置项目角色</div><div class="st-member-chips">' + t.roles.map(function (r) { return '<span class="st-member-chip st-member-chip-static">' + esc(r) + '</span>'; }).join('') + '</div></div>' +
      '<div><div class="st-detail-sec-title">' + UI.icon('shield') + '审批流</div><ol class="st-flow-list">' + t.approvalFlow.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ol></div></div>' +
      '<div class="st-detail-sec-title">' + UI.icon('fileText') + '内置报表</div><div class="st-member-chips">' + t.reports.map(function (r) { return '<span class="tag tag-outline st-cf-opt">' + esc(r) + '</span>'; }).join('') + '</div>';
    var drawer = UI.openDrawer({
      title: t.name, icon: 'layers', subtitle: t.code + ' · 最近更新 ' + t.updatedAt + ' · 已被使用 ' + t.uses + ' 次',
      body: body,
      footer: '<button class="btn" data-close>关闭</button><button class="btn" id="st-tpl-toggle">' + (t.enabled ? UI.icon('lock') + '停用模板' : UI.icon('checkCircle') + '启用模板') + '</button><button class="btn btn-primary" id="st-tpl-create"' + (t.enabled ? '' : ' disabled') + '>' + UI.icon('plus') + '从模板新建项目</button>',
      onMount: function (el, api) {
        el.querySelector('#st-tpl-toggle').addEventListener('click', function () {
          API.toggleTemplate(t.id).then(function (updated) {
            UI.toast('模板「' + updated.name + '」已' + (updated.enabled ? '启用' : '停用'));
            api.close();
            mountTemplates(ctx.root.querySelector('#st-panel-templates'));
          });
        });
        var createBtn = el.querySelector('#st-tpl-create');
        if (createBtn) {
          createBtn.addEventListener('click', function () {
            api.close();
            setTimeout(function () { openTemplateCreateModal(t); }, 220);
          });
        }
      }
    });
    drawer.el.classList.add('st-drawer-wide');
    return drawer;
  }

  function openTemplateCreateModal(t) {
    UI.openModal({
      title: '从模板新建项目', icon: 'layers', width: 'wide',
      subtitle: '将基于「' + t.name + '」生成 WBS 骨架、里程碑、角色、审批流与报表目录（原型模拟生成）',
      body: '<form id="st-tpl-new-form" novalidate><div class="form-grid">' +
        UI.field('项目名称', '<input class="input" name="name" maxlength="40" value="' + esc(t.name.replace(/模板$/, '')) + ' · 新项目" />', { required: true }) +
        UI.field('项目编号', '<input class="input mono" name="code" placeholder="留空自动生成（PRJ-XX）" />') +
        UI.field('项目经理', '<select class="select" name="ownerId">' + DB.users.filter(function (u) { return ['pm', 'pmo', 'admin'].indexOf(u.role) >= 0; }).map(function (u) { return '<option value="' + u.id + '"' + (u.id === 'u01' ? ' selected' : '') + '>' + esc(u.name) + ' · ' + esc(u.roleLabel) + '</option>'; }).join('') + '</select>', { required: true }) +
        UI.field('计划启动日期', '<input class="input" type="date" name="startDate" value="2027-01-04" />', { required: true }) +
        UI.field('计划上线日期', '<input class="input" type="date" name="dueDate" value="2027-03-31" />', { required: true }) +
        '<div class="st-tpl-preview span-2">' + UI.icon('layers') + '将生成：<b>' + t.metrics.wbs + '</b> 个 WBS 任务骨架、<b>' + t.metrics.milestones + '</b> 个里程碑、<b>' + t.metrics.roles + '</b> 个角色占位、<b>' + t.metrics.approvals + '</b> 条审批流、<b>' + t.metrics.reports + '</b> 张报表目录。</div>' +
        '</div></form>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="st-tpl-new-submit">' + UI.icon('check') + '创建项目</button>',
      onMount: function (el, api) {
        el.querySelector('#st-tpl-new-submit').addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          var form = el.querySelector('#st-tpl-new-form');
          var data = UI.validate(form, { name: [{ required: true, msg: '请输入项目名称' }, { minLen: 4, msg: '名称至少 4 个字符' }], startDate: [{ required: true }], dueDate: [{ required: true }, { test: function (v, d) { return !d.startDate || v > d.startDate; }, msg: '上线日期必须晚于启动日期' }] });
          if (!data) { return; }
          data.ownerName = form.querySelector('[name=ownerId] option:checked').textContent;
          UI.withLoading(btn, async function () {
            var res = await API.createProjectFromTemplate(t.id, data);
            api.close();
            UI.toast('项目「' + data.name + '」已创建（' + res.code + '），WBS 与审批流已按模板初始化');
            mountTemplates(ctx.root.querySelector('#st-panel-templates'));
          });
        });
      }
    });
  }

  function bindTemplates(host, list) {
    host.addEventListener('click', function (e) {
      var dBtn = e.target.closest('[data-tpl-detail]');
      var nBtn = e.target.closest('[data-tpl-new]');
      if (dBtn) {
        var t = list.filter(function (x) { return x.id === dBtn.getAttribute('data-tpl-detail'); })[0];
        if (t) { openTemplateDetail(t); }
      } else if (nBtn && !nBtn.disabled) {
        var t2 = list.filter(function (x) { return x.id === nBtn.getAttribute('data-tpl-new'); })[0];
        if (t2) { openTemplateCreateModal(t2); }
      }
    });
    host.querySelectorAll('[data-tpl-switch]').forEach(function (input) {
      input.addEventListener('change', function () {
        var id = input.getAttribute('data-tpl-switch');
        API.toggleTemplate(id).then(function (t) {
          UI.toast('模板「' + t.name + '」已' + (t.enabled ? '启用' : '停用'));
          mountTemplates(host);
        });
      });
    });
  }

  async function mountTemplates(host) {
    if (!host) { return; }
    host.innerHTML = UI.tableSkeleton(4, 4);
    var list = await API.listProjectTemplates();
    if (!ctx || !document.body.contains(host)) { return; }
    host.innerHTML = templatesPanelHtml(list);
    bindTemplates(host, list);
    UI.fillIcons(host);
  }

  /* ================================================================
   * 7. 通知规则（OWNER-006 矩阵 / TIME-005 催填 / RPT-007 定时报告）
   * ================================================================ */
  function notifyPanelHtml(rules, reports, reminder, missingCount) {
    var groups = [];
    rules.forEach(function (r) { if (groups.indexOf(r.group) < 0) { groups.push(r.group); } });
    var matrixRows = groups.map(function (g) {
      return '<tr class="st-nof-group-row"><td colspan="5">' + esc(g) + '</td></tr>' +
        rules.filter(function (r) { return r.group === g; }).map(function (r) {
          return '<tr><td><div class="cell-primary">' + esc(r.name) + '</div><div class="cell-sub">' + esc(r.desc) + '</div></td>' +
            '<td class="center">' + sw(r.channels.inapp, 'data-nof-ch="inapp" data-id="' + r.id + '"') + '</td>' +
            '<td class="center">' + sw(r.channels.feishu, 'data-nof-ch="feishu" data-id="' + r.id + '"') + '</td>' +
            '<td class="center">' + sw(r.channels.email, 'data-nof-ch="email" data-id="' + r.id + '"') + '</td>' +
            '<td class="center">' + sw(r.enabled, 'data-nof-enabled="' + r.id + '"') + '</td></tr>';
        }).join('');
    }).join('');
    return '<div class="card flush reveal"><div class="card-head"><div class="card-title">' + UI.icon('bell') + '事件通知矩阵<span class="card-sub">按事件配置站内信 / 飞书应用消息 / 邮件渠道，偏好变更实时生效（OWNER-006）</span></div></div>' +
      '<div class="table-wrap"><table class="data-table st-nof-table"><thead><tr><th>通知事件</th><th class="center" style="width:80px">站内</th><th class="center" style="width:80px">飞书</th><th class="center" style="width:80px">邮件</th><th class="center" style="width:80px">启用</th></tr></thead><tbody>' + matrixRows + '</tbody></table></div></div>' +
      '<div class="st-nof-grid" style="margin-top:16px">' +
        '<div class="card"><div class="card-head"><div class="card-title">' + UI.icon('timer') + '工时周提醒与一键催填<span class="card-sub">TIME-005</span></div></div>' +
          '<div class="st-rm-rows">' +
            '<div class="st-form-row"><label>自动提醒</label><span class="small">每周 <b>' + esc(reminder.weekday) + ' ' + esc(reminder.remindTime) + '</b> 提醒填报</span></div>' +
            '<div class="st-form-row"><label>提醒范围</label><span class="small">' + esc(reminder.scope) + '</span></div>' +
            '<div class="st-form-row"><label>抄送 PM</label><span class="small">' + (reminder.ccPm ? '是，逾期未填自动抄送直属 PM' : '否') + '</span></div>' +
            '<div class="st-form-row"><label>上次催填</label><span class="small mono">' + esc(reminder.lastRemindAt) + '（' + reminder.lastRemindCount + ' 人）</span></div>' +
          '</div>' +
          '<div class="st-rm-actions"><button class="btn btn-primary btn-sm" id="st-rm-run">' + UI.icon('send') + '催填本周未填成员（' + missingCount + '）</button>' +
          '<button class="btn btn-sm" id="st-rm-edit">' + UI.icon('sliders') + '提醒策略</button></div></div>' +
        '<div class="card"><div class="card-head"><div class="card-title">' + UI.icon('zap') + '通知渠道与机器人</div></div>' +
          '<div class="st-ch-list">' +
            '<div class="st-ch-item"><span class="st-ch-ico">' + UI.icon('bell') + '</span><div class="grow"><div class="small strong">站内通知中心</div><div class="tiny muted">实时落库，铃铛未读计数</div></div><span class="tag tag-green">已接入</span></div>' +
            '<div class="st-ch-item"><span class="st-ch-ico st-ch-feishu">' + UI.icon('send') + '</span><div class="grow"><div class="small strong">飞书应用消息 / 卡片</div><div class="tiny muted">通过「启明项目助手」推送交互卡片</div></div><span class="tag tag-green">已接入</span></div>' +
            '<div class="st-ch-item"><span class="st-ch-ico st-ch-mail">' + UI.icon('mail') + '</span><div class="grow"><div class="small strong">邮件（SMTP / 群机器人）</div><div class="tiny muted">周报月报与外部客户通知</div></div><span class="tag tag-amber">模拟通道</span></div>' +
            '<a class="btn btn-sm st-ch-link" href="#/feishu">' + UI.icon('external') + '前往飞书集成配置事件订阅与机器人</a>' +
          '</div></div></div>' +
      '<div class="card flush" style="margin-top:16px"><div class="card-head"><div class="card-title">' + UI.icon('fileText') + '定时报告推送（RPT-007）<span class="card-sub">周报 / 月报 / 日报按计划发送至邮件列表或飞书群机器人</span></div></div>' +
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>报告</th><th style="width:70px">频率</th><th>计划时间</th><th>推送渠道</th><th class="center">接收人</th><th>上次发送</th><th>下次计划</th><th class="center">启用</th></tr></thead><tbody>' +
        reports.map(reportRowHtml).join('') + '</tbody></table></div></div>';
  }

  function reportRowHtml(r) {
    return '<tr class="' + (r.enabled ? '' : 'st-user-row-off') + '"><td class="small strong">' + esc(r.name) + '</td>' +
      '<td><span class="tag tag-violet">' + esc(r.freq) + '</span></td>' +
      '<td class="small">' + esc(r.schedule) + '</td>' +
      '<td class="small muted">' + esc(r.channel) + '</td>' +
      '<td class="center num small">' + r.recipients + '</td>' +
      '<td class="mono small muted">' + esc(r.lastSent) + '</td>' +
      '<td class="small muted">' + esc(r.nextRun) + '</td>' +
      '<td class="center">' + sw(r.enabled, 'data-sr-switch="' + r.id + '"') + '</td></tr>';
  }

  function openReminderModal() {
    UI.openModal({
      title: '一键催填本周工时', icon: 'timer', width: 'wide',
      subtitle: '统计周期：' + DB.meta.weekStart + ' ~ ' + DB.meta.weekEnd + '，以下成员尚未提交工时单（TIME-005）',
      body: '<div id="st-rm-box"><div class="st-loading-inline">' + UI.tableSkeleton(5, 3) + '</div></div>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="st-rm-send" disabled>' + UI.icon('send') + '发送催办</button>',
      onMount: function (el, api) {
        var sendBtn = el.querySelector('#st-rm-send');
        API.listMissingTimesheetUsers().then(function (users) {
          var box = el.querySelector('#st-rm-box');
          if (!users.length) {
            box.innerHTML = UI.empty('checkCircle', '本周工时已全部填报', '无需催办');
            sendBtn.disabled = true;
            return;
          }
          box.innerHTML = '<div class="st-rm-all"><label class="st-check-line"><input type="checkbox" id="st-rm-all" checked><span>全选（' + users.length + ' 人）</span></label></div>' +
            '<div class="st-rm-user-list">' + users.map(function (u) {
              return '<label class="st-rm-user"><input type="checkbox" class="st-rm-check" value="' + u.id + '" checked>' + UI.avatar(u.id, 28) +
                '<span class="grow"><span class="small strong">' + esc(u.name) + '</span><span class="cell-sub">' + esc(u.department) + ' · ' + esc(u.roleLabel) + '</span></span>' +
                '<span class="tag tag-outline">' + esc(u.lastLoginAt.slice(5, 16)) + ' 登录</span></label>';
            }).join('') + '</div>';
          sendBtn.disabled = false;
          var all = box.querySelector('#st-rm-all');
          var checks = box.querySelectorAll('.st-rm-check');
          all.addEventListener('change', function () { checks.forEach(function (c) { c.checked = all.checked; }); });
          checks.forEach(function (c) {
            c.addEventListener('change', function () { all.checked = Array.prototype.every.call(checks, function (x) { return x.checked; }); });
          });
          UI.fillIcons(box);
        });
        sendBtn.addEventListener('click', function () {
          var ids = Array.prototype.map.call(el.querySelectorAll('.st-rm-check:checked'), function (c) { return c.value; });
          if (!ids.length) { UI.toast('请至少选择 1 名催办对象', 'error'); return; }
          UI.withLoading(sendBtn, async function () {
            var res = await API.runTimesheetReminder(ids);
            api.close();
            UI.toast('已通过飞书 + 站内信向 ' + res.sent + ' 名成员发送工时催办');
            mountNotify(ctx.root.querySelector('#st-panel-notify'));
          });
        });
      }
    });
  }

  function openReminderConfigModal(reminder) {
    UI.openModal({
      title: '工时提醒策略', icon: 'sliders', width: 'narrow',
      body: '<form id="st-rm-cfg-form" class="st-sec-form">' +
        UI.field('提醒日', '<select class="select" name="weekday">' + ['周一', '周二', '周三', '周四', '周五', '周六', '周日'].map(function (d) { return '<option' + (d === reminder.weekday ? ' selected' : '') + '>' + d + '</option>'; }).join('') + '</select>') +
        UI.field('提醒时间', '<input class="input" type="time" name="remindTime" value="' + esc(reminder.remindTime) + '">') +
        '<div class="st-check-field"><label class="st-check-line">' + sw(reminder.ccPm, 'id="st-rm-cc"') + '<span>逾期未填时抄送直属 PM / 部门负责人</span></label></div>' +
        '</form>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="st-rm-cfg-save">' + UI.icon('check') + '保存策略</button>',
      onMount: function (el, api) {
        el.querySelector('#st-rm-cfg-save').addEventListener('click', function (ev) {
          var btn = ev.currentTarget;
          var form = el.querySelector('#st-rm-cfg-form');
          var patch = {
            weekday: form.querySelector('[name=weekday]').value,
            remindTime: form.querySelector('[name=remindTime]').value,
            ccPm: el.querySelector('#st-rm-cc').checked
          };
          UI.withLoading(btn, async function () {
            await API.updateReminderConfig(patch);
            UI.toast('工时提醒策略已更新');
            api.close();
            mountNotify(ctx.root.querySelector('#st-panel-notify'));
          });
        });
      }
    });
  }

  function bindNotify(host, rules, reports, reminder) {
    host.querySelectorAll('[data-nof-ch]').forEach(function (input) {
      input.addEventListener('change', function () {
        var id = input.getAttribute('data-id');
        var ch = input.getAttribute('data-nof-ch');
        var patch = { channels: {} }; patch.channels[ch] = input.checked;
        API.updateNotificationRule(id, patch).then(function () { UI.toast('通知渠道已更新并写入审计'); });
      });
    });
    host.querySelectorAll('[data-nof-enabled]').forEach(function (input) {
      input.addEventListener('change', function () {
        API.updateNotificationRule(input.getAttribute('data-nof-enabled'), { enabled: input.checked }).then(function () {
          UI.toast('规则已' + (input.checked ? '启用' : '停用'));
        });
      });
    });
    host.querySelectorAll('[data-sr-switch]').forEach(function (input) {
      input.addEventListener('change', function () {
        API.toggleScheduledReport(input.getAttribute('data-sr-switch')).then(function (r) {
          UI.toast('定时报告「' + r.name + '」已' + (r.enabled ? '启用' : '停用'));
          mountNotify(host);
        });
      });
    });
    host.querySelector('#st-rm-run').addEventListener('click', openReminderModal);
    host.querySelector('#st-rm-edit').addEventListener('click', function () { openReminderConfigModal(reminder); });
  }

  async function mountNotify(host) {
    if (!host) { return; }
    host.innerHTML = UI.tableSkeleton(8, 5);
    var res = await Promise.all([API.listNotificationRules(), API.listScheduledReports(), API.getReminderConfig(), API.listMissingTimesheetUsers()]);
    if (!ctx || !document.body.contains(host)) { return; }
    host.innerHTML = notifyPanelHtml(res[0], res[1], res[2], res[3].length);
    bindNotify(host, res[0], res[1], res[2]);
    UI.fillIcons(host);
  }

  /* ================================================================
   * 8. 备份与关于（§11.2 RPO/RTO、备份记录、恢复演练、版本信息）
   * ================================================================ */
  function backupPanelHtml(data) {
    var rec = data.records[0] || {};
    var s = data.storage;
    var usedPct = Math.round(s.usedGb / s.totalGb * 100);
    var backupPct = Math.round(s.backupGb / s.totalGb * 100);
    return '<div class="grid grid-4" style="margin-bottom:16px">' +
      [{ l: 'RPO 数据丢失目标', v: '≤ 24h', u: '', i: 'database', t: 'green', sub: '每日全量 + WAL 连续归档，演练实测 ≤ 15 分钟' },
       { l: 'RTO 恢复时间目标', v: '≤ 4h', u: '', i: 'timer', t: 'blue', sub: '最近一次恢复演练 2 小时 14 分，达标' },
       { l: '最近备份', v: esc(rec.time || '—').slice(5, 16), u: '', i: 'archive', t: 'violet', sub: esc(rec.type) + ' · ' + esc(rec.size) + ' · ' + esc(rec.status === 'verified' ? '已恢复校验' : '成功') },
       { l: '备份存储占用', v: s.backupGb, u: 'GB', i: 'coin', t: 'amber', sub: '总容量 ' + s.totalGb + ' GB · 保留策略' }]
        .map(function (k) {
          return '<div class="card kpi-card st-bk-kpi" style="cursor:default"><div class="kpi-top"><span class="kpi-label">' + k.l + '</span><span class="kpi-ico ico-tone-' + k.t + '">' + UI.icon(k.i) + '</span></div>' +
            '<div class="kpi-value num" style="font-size:25px">' + k.v + '<span class="unit">' + k.u + '</span></div><div class="tiny muted st-kpi-sub">' + k.sub + '</div></div>';
        }).join('') + '</div>' +
      '<div class="card flush reveal"><div class="card-head"><div class="card-title">' + UI.icon('database') + '备份记录<span class="card-sub">' + esc(s.retention) + '</span></div>' +
        '<div class="card-extra"><button class="btn btn-sm" id="st-drill-run">' + UI.icon('refresh') + '发起恢复演练</button>' +
        '<button class="btn btn-primary btn-sm" id="st-bk-run">' + UI.icon('archive') + '立即备份</button></div></div>' +
        '<div class="st-storage"><div class="st-storage-bar"><span class="st-storage-used" style="width:' + usedPct + '%"></span><span class="st-storage-backup" style="width:' + backupPct + '%"></span></div>' +
          '<div class="st-storage-legend"><span><i class="st-dot st-dot-used"></i>业务数据 ' + s.usedGb + ' GB（' + usedPct + '%）</span><span><i class="st-dot st-dot-backup"></i>备份归档 ' + s.backupGb + ' GB + WAL ' + s.walGb + ' GB</span><span class="grow"></span><span class="tiny muted">总配额 ' + s.totalGb + ' GB</span></div></div>' +
        '<div class="table-wrap"><table class="data-table"><thead><tr><th style="width:160px">备份时间</th><th>类型</th><th>大小</th><th>状态</th><th>耗时</th><th>操作人</th><th>存储位置</th></tr></thead><tbody>' +
        data.records.map(backupRowHtml).join('') + '</tbody></table></div></div>' +
      '<div class="card flush" style="margin-top:16px"><div class="card-head"><div class="card-title">' + UI.icon('checkCircle') + '恢复演练记录<span class="card-sub">上线前必须完成恢复演练并留存证据（§11.2）</span></div></div>' +
        '<div class="table-wrap"><table class="data-table"><thead><tr><th style="width:160px">演练时间</th><th>环境</th><th>数据来源</th><th>RTO</th><th>RPO</th><th>结果</th><th>校验人</th><th>演练结论</th></tr></thead><tbody>' +
        data.drills.map(drillRowHtml).join('') + '</tbody></table></div></div>' +
      aboutHtml();
  }

  function backupRowHtml(r) {
    var status = r.status === 'verified'
      ? '<span class="tag tag-violet tag-dot">已恢复校验</span>'
      : '<span class="tag tag-green tag-dot">成功</span>';
    return '<tr><td class="mono small">' + esc(r.time) + '</td><td><span class="tag tag-outline">' + esc(r.type) + '</span></td>' +
      '<td class="num small strong">' + esc(r.size) + '</td><td>' + status + '</td><td class="small muted">' + esc(r.duration) + '</td>' +
      '<td class="small">' + esc(r.operator) + '</td><td class="mono tiny muted ellipsis" style="max-width:280px">' + esc(r.location) + '</td></tr>';
  }
  function drillRowHtml(d) {
    var checker = DB.user(d.checker);
    return '<tr><td class="mono small">' + esc(d.time) + '</td><td class="small">' + esc(d.env) + '</td><td class="small muted">' + esc(d.source) + '</td>' +
      '<td class="small strong" style="color:var(--pine-700)">' + esc(d.rto) + '</td><td class="small">' + esc(d.rpo) + '</td>' +
      '<td><span class="tag tag-green tag-dot">通过</span></td><td>' + UI.avatar(d.checker, 24) + '<span class="small" style="margin-left:6px">' + esc(checker ? checker.name : d.checker) + '</span></td>' +
      '<td class="small muted st-drill-note">' + esc(d.note) + '</td></tr>';
  }

  function aboutHtml() {
    return '<div class="card st-about" style="margin-top:16px"><div class="st-about-grid">' +
      '<div class="st-about-main"><div class="st-about-logo">' + UI.icon('layers') + '</div>' +
        '<div><h3>启明项目可视化管理平台 <span class="tag tag-violet">' + esc(DB.meta.version) + '</span></h3>' +
        '<p class="small muted">面向项目集 / 多项目交付团队的一体化原型：项目集与 WBS、工时与审批、成本、报表、飞书集成与系统管理。</p></div></div>' +
      '<div class="st-about-meta">' +
        '<div class="st-info-item"><label>技术形态</label><div class="small">纯 HTML + CSS + 原生 JavaScript（ES5 风格 + async/await），无构建、无 npm / CDN 依赖，支持 file:// 直接打开</div></div>' +
        '<div class="st-info-item"><label>数据存储</label><div class="small">原型数据由 mock.js 内存种子提供，刷新页面即恢复；登录会话保存在 localStorage（pm.session.v1）</div></div>' +
        '<div class="st-info-item"><label>需求覆盖</label><div class="small">PRD v0.9：AUTH-001/002/004/005/006、ORG-001/002、TASK-004、PROJ-003、OWNER-006、TIME-005、RPT-007 及 §11.2 备份恢复</div></div>' +
        '<div class="st-info-item"><label>合规与审计</label><div class="small">全部关键写操作经 PM_API 写入审计日志（操作人 / 时间 / IP / 前后值摘要），审计导出为带 BOM 的 UTF-8 CSV</div></div>' +
      '</div></div>' +
      '<div class="st-about-foot"><span class="tiny muted">© 2026 启明数字科技 · 本页面为高保真交互原型，不连接真实生产环境</span>' +
        '<button class="btn btn-sm" id="st-about-reset">' + UI.icon('refresh') + '重新载入并恢复演示种子数据</button></div></div>';
  }

  function bindBackup(host) {
    host.querySelector('#st-bk-run').addEventListener('click', function (ev) {
      var btn = ev.currentTarget;
      UI.withLoading(btn, async function () {
        var rec = await API.createBackup();
        UI.toast('手动备份完成：' + rec.size + '，已写入备份记录与审计');
        mountBackup(host);
      });
    });
    host.querySelector('#st-drill-run').addEventListener('click', function (ev) {
      var btn = ev.currentTarget;
      UI.withLoading(btn, async function () {
        var d = await API.runRestoreDrill();
        UI.toast('恢复演练通过：RTO ' + d.rto + '，RPO ' + d.rpo);
        mountBackup(host);
      });
    });
    host.querySelector('#st-about-reset').addEventListener('click', async function () {
      var ok = await UI.confirm({ title: '重新载入演示数据', confirmText: '重新载入', message: '将刷新整个页面，所有在原型中新增 / 修改的数据恢复为 mock.js 种子状态（不影响代码文件）。' });
      if (ok) { global.location.reload(); }
    });
  }

  async function mountBackup(host) {
    if (!host) { return; }
    host.innerHTML = UI.tableSkeleton(8, 6);
    var data = await API.listBackupCenter();
    if (!ctx || !document.body.contains(host)) { return; }
    host.innerHTML = backupPanelHtml(data);
    bindBackup(host);
    UI.fillIcons(host);
  }

  /* ================================================================
   * 9. 审计日志（AUTH-006：模块 / 关键词筛选、详情前后值、真实 CSV 导出）
   * ================================================================ */
  function auditPanelHtml(logs, moduleFilter, kw) {
    var modules = [];
    logs.forEach(function (l) { if (modules.indexOf(l.module) < 0) { modules.push(l.module); } });
    kw = (kw || '').trim().toLowerCase();
    var list = logs.filter(function (l) {
      if (moduleFilter && moduleFilter !== 'all' && l.module !== moduleFilter) { return false; }
      if (kw) {
        var u = DB.user(l.userId);
        var hay = [l.time, u.name, l.userId, l.module, l.action, l.target, l.ip, l.before || '', l.after || ''].join(' ').toLowerCase();
        if (hay.indexOf(kw) < 0) { return false; }
      }
      return true;
    });
    return '<div class="card flush reveal"><div class="card-head"><div class="card-title">' + UI.icon('history') + '审计日志<span class="card-sub">关键写操作与配置变更全留痕 · 保留 180 天 · 当前 ' + list.length + ' 条</span></div>' +
      '<div class="card-extra">' +
        '<div style="position:relative"><span data-icon="search" style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--ink-400);display:inline-flex"></span>' +
        '<input class="input input-sm" id="st-audit-q" style="padding-left:32px;width:200px" placeholder="搜索动作 / 对象 / IP / 操作人" value="' + esc(kw || '') + '"></div>' +
        '<select class="select input-sm" id="st-audit-module" style="height:32px">' +
          '<option value="all">全部模块</option>' + modules.map(function (m) { return '<option value="' + esc(m) + '"' + (moduleFilter === m ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') +
        '</select><button class="btn btn-sm" id="st-audit-export">' + UI.icon('download') + '导出 CSV</button></div></div>' +
      '<div class="table-wrap"><table class="data-table st-audit-table"><thead><tr>' +
        '<th style="width:158px">时间</th><th style="width:132px">操作人</th><th style="width:104px">模块</th><th>动作</th><th style="width:200px">对象</th><th style="width:112px">来源 IP</th><th style="width:92px">变更摘要</th><th style="width:56px"></th>' +
      '</tr></thead><tbody>' + list.map(auditRowHtml).join('') + '</tbody></table></div></div>';
  }

  function auditRowHtml(l) {
    var u = DB.user(l.userId);
    var hasDiff = !!(l.before || l.after);
    return '<tr class="st-audit-row" data-audit-id="' + l.id + '"><td class="mono small">' + esc(l.time) + '</td>' +
      '<td><div class="row-flex">' + UI.avatar(l.userId, 26) + '<span class="small">' + esc(u ? u.name : l.userId) + '</span></div></td>' +
      '<td><span class="tag tag-outline">' + esc(l.module) + '</span></td>' +
      '<td class="small">' + esc(l.action) + '</td>' +
      '<td class="mono small muted ellipsis" style="max-width:200px">' + esc(l.target) + '</td>' +
      '<td class="mono small muted">' + esc(l.ip) + '</td>' +
      '<td>' + (hasDiff ? '<span class="tag tag-amber tag-dot">前后值</span>' : '<span class="tiny muted">—</span>') + '</td>' +
      '<td class="center"><span class="st-row-more">' + UI.icon('chevronRight') + '</span></td></tr>';
  }

  function openAuditDetail(l) {
    var u = DB.user(l.userId);
    var body = '<div class="st-audit-detail">' +
      '<div class="st-info-grid">' +
        '<div class="st-info-item"><label>时间</label><div class="mono small">' + esc(l.time) + '</div></div>' +
        '<div class="st-info-item"><label>操作人</label><div class="st-info-val">' + UI.avatar(l.userId, 26) + '<span>' + esc(u.name) + '（' + esc(u.roleLabel) + '）</span></div></div>' +
        '<div class="st-info-item"><label>模块</label><div><span class="tag tag-outline">' + esc(l.module) + '</span></div></div>' +
        '<div class="st-info-item"><label>来源 IP</label><div class="mono small">' + esc(l.ip) + '</div></div>' +
      '</div>' +
      '<div class="st-audit-action"><label>动作</label><div>' + esc(l.action) + '</div></div>' +
      '<div class="st-audit-action"><label>操作对象</label><div class="mono small">' + esc(l.target) + '</div></div>' +
      ((l.before || l.after) ? '<div class="st-diff">' +
        '<div class="st-diff-col st-diff-before"><div class="st-diff-head">' + UI.icon('undo') + '变更前</div><pre>' + esc(l.before || '（无记录）') + '</pre></div>' +
        '<div class="st-diff-arrow">' + UI.icon('chevronRight') + '</div>' +
        '<div class="st-diff-col st-diff-after"><div class="st-diff-head">' + UI.icon('checkCircle') + '变更后</div><pre>' + esc(l.after || '（无记录）') + '</pre></div></div>'
        : '<div class="st-readonly-note">' + UI.icon('info') + '<span>该条历史日志未记录字段级前后值；Round23 起新增的配置变更（安全策略、字段、账号、备份等）均自动附带前后值摘要。</span></div>') +
      '</div>';
    UI.openDrawer({ title: '审计日志详情', icon: 'history', subtitle: l.id + ' · 审计记录不可修改或删除', body: body });
  }

  function bindAuditPanel(host, logs) {
    var moduleSel = host.querySelector('#st-audit-module');
    var qEl = host.querySelector('#st-audit-q');
    moduleSel.value = ctx.auditModule || 'all';
    function repaint() {
      host.innerHTML = auditPanelHtml(logs, ctx.auditModule || 'all', ctx.auditKw || '');
      bindAuditPanel(host, logs);
      UI.fillIcons(host);
    }
    moduleSel.addEventListener('change', function () { ctx.auditModule = moduleSel.value; repaint(); });
    var timer = null;
    qEl.addEventListener('input', function () {
      clearTimeout(timer);
      var v = qEl.value;
      timer = setTimeout(function () { ctx.auditKw = v; repaint(); var nq = host.querySelector('#st-audit-q'); if (nq) { nq.focus(); nq.setSelectionRange(v.length, v.length); } }, 180);
    });
    host.querySelector('tbody').addEventListener('click', function (e) {
      var tr = e.target.closest('[data-audit-id]');
      if (!tr) { return; }
      var l = logs.filter(function (x) { return x.id === tr.getAttribute('data-audit-id'); })[0];
      if (l) { openAuditDetail(l); }
    });
    host.querySelector('#st-audit-export').addEventListener('click', function (ev) {
      var btn = ev.currentTarget;
      UI.withLoading(btn, async function () {
        var moduleFilter = ctx.auditModule || 'all';
        var kw = (ctx.auditKw || '').trim().toLowerCase();
        var rows = logs.filter(function (l) {
          if (moduleFilter !== 'all' && l.module !== moduleFilter) { return false; }
          if (kw) {
            var u = DB.user(l.userId);
            return [l.time, u.name, l.userId, l.module, l.action, l.target, l.ip, l.before || '', l.after || ''].join(' ').toLowerCase().indexOf(kw) >= 0;
          }
          return true;
        }).map(function (l) {
          var u = DB.user(l.userId);
          return [l.time, l.userId, u.name, l.module, l.action, l.target, l.ip, l.before || '', l.after || ''];
        });
        await new Promise(function (r) { setTimeout(r, 300); });
        downloadCsv('audit-logs-' + DB.meta.today + '.csv',
          ['时间', '操作人ID', '操作人', '模块', '动作', '对象', '来源IP', '变更前摘要', '变更后摘要'], rows);
        UI.toast('已导出 ' + rows.length + ' 条审计日志（UTF-8 BOM CSV，可直接用 Excel 打开）');
      });
    });
  }

  async function mountAudit(host) {
    if (!host) { return; }
    host.innerHTML = UI.tableSkeleton(10, 7);
    var logs = await API.listAuditLogs();
    if (!ctx || !document.body.contains(host)) { return; }
    host.innerHTML = auditPanelHtml(logs, ctx.auditModule || 'all', ctx.auditKw || '');
    bindAuditPanel(host, logs);
    UI.fillIcons(host);
  }

  /* ================================================================
   * 主渲染与 Tab 路由（懒加载 + 权限门控）
   * ================================================================ */
  var TABS = [
    { key: 'users', icon: 'users', label: '用户与角色', badge: function () { return DB.users.length; } },
    { key: 'org', icon: 'building', label: '部门与用户组', admin: true, badge: function () { return DB.departments.length; } },
    { key: 'security', icon: 'key', label: '角色与安全', admin: true },
    { key: 'rates', icon: 'coin', label: '费率管理', rates: true, badge: function () { return DB.rates.length; } },
    { key: 'fields', icon: 'sliders', label: '自定义字段', admin: true, badge: function () { return DB.customFields.length; } },
    { key: 'templates', icon: 'layers', label: '项目模板', admin: true, badge: function () { return DB.projectTemplates.length; } },
    { key: 'notify', icon: 'bell', label: '通知规则', admin: true, badge: function () { return DB.notificationRules.filter(function (r) { return r.enabled; }).length; } },
    { key: 'audit', icon: 'history', label: '审计日志', badge: function () { return DB.auditLogs.length; } },
    { key: 'backup', icon: 'database', label: '备份与关于', admin: true }
  ];
  var LOADERS = {
    users: mountUsers, org: mountOrg, security: mountSecurity, rates: mountRates,
    fields: mountFields, templates: mountTemplates, notify: mountNotify, audit: mountAudit, backup: mountBackup
  };
  var SKELETON_COLS = { users: 8, org: 4, security: 5, rates: 5, fields: 9, templates: 3, notify: 5, audit: 7, backup: 6 };

  global.PM_VIEWS.settings = {
    title: '系统管理',
    render: async function (root) {
      var canAdmin = !!(Auth && Auth.isPMO && Auth.isPMO());
      var canRates = !!(Auth && Auth.canManageRates && Auth.canManageRates());
      ctx = { root: root, tab: 'users', canAdmin: canAdmin, canRates: canRates, loaded: {}, org: { selectedId: 'd0' }, secFilter: 'all', auditModule: 'all', auditKw: '', userQuery: '' };

      var tabs = TABS.filter(function (t) {
        if (t.admin && !canAdmin) { return false; }
        if (t.rates && !canRates) { return false; }
        return true;
      });

      var navHtml = tabs.map(function (t) {
        var badge = '';
        try {
          var b = t.badge ? t.badge() : null;
          if (b !== null && b !== undefined && b !== '') {
            badge = '<span class="tag tag-outline st-tab-badge" style="margin-left:auto;height:19px;font-size:10.5px">' + b + '</span>';
          }
        } catch (e) { badge = ''; }
        return '<button class="settings-tab' + (t.key === 'users' ? ' active' : '') + '" data-stab="' + t.key + '">' +
          UI.icon(t.icon) + '<span class="st-tab-label">' + t.label + '</span>' + badge + '</button>';
      }).join('');

      var panelsHtml = tabs.map(function (t) {
        var display = t.key === 'users' ? '' : ' style="display:none"';
        return '<div data-spanel="' + t.key + '" id="st-panel-' + t.key + '"' + display + '>' +
          UI.tableSkeleton(6, SKELETON_COLS[t.key] || 5) + '</div>';
      }).join('');

      root.innerHTML =
        UI.pageHead({
          icon: 'settings', title: '系统管理',
          sub: '组织与权限、安全策略、字段与模板、通知规则、审计合规、备份恢复——配置变更均写入审计日志',
          actions: '<span class="tag tag-outline">' + UI.icon('shield') + '企业版 · 等保三级</span>'
        }) +
        '<div class="settings-layout"><aside class="settings-side" id="st-nav">' + navHtml +
          '<div class="small muted st-side-foot">' + UI.icon('lock') + '<span>敏感操作二次确认，审计日志不可删除或篡改。</span></div>' +
        '</aside><section class="settings-panel">' + panelsHtml + '</section></div>';
      UI.fillIcons(root);

      /* 首屏挂载用户 Tab，其余 Tab 懒加载 */
      ctx.loaded.users = true;
      mountUsers(root.querySelector('#st-panel-users'));

      root.querySelectorAll('#st-nav [data-stab]').forEach(function (b) {
        b.addEventListener('click', function () {
          var tab = b.getAttribute('data-stab');
          if (!LOADERS[tab]) { return; }
          ctx.tab = tab;
          root.querySelectorAll('#st-nav [data-stab]').forEach(function (x) { x.classList.toggle('active', x === b); });
          root.querySelectorAll('[data-spanel]').forEach(function (p) {
            p.style.display = p.getAttribute('data-spanel') === tab ? '' : 'none';
          });
          if (!ctx.loaded[tab]) {
            ctx.loaded[tab] = true;
            LOADERS[tab](root.querySelector('#st-panel-' + tab));
          }
        });
      });
    }
  };
})(window);