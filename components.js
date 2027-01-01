/* =====================================================================
 * components.js — PM_UI 共享组件库
 * 内联 SVG 图标 / Toast / Modal / Drawer / 任务抽屉 / 命令面板 /
 * 通知下拉 / 表单校验 / 骨架与空状态。依赖 PM_DB、PM_API。
 * 普通脚本全局命名空间 PM_UI。
 * ===================================================================== */
(function (global) {
  'use strict';

  var DB = global.PM_DB;
  var API = global.PM_API;

  /* ---------------- 内联 SVG 图标库（stroke 风格，无外部资源） ---------------- */
  var ICONS = {
    dashboard: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/>',
    folders: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
    projects: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7"/><path d="M3 12.5h18"/>',
    wbs: '<rect x="3" y="4" width="7" height="6" rx="1.5"/><rect x="14" y="14" width="7" height="6" rx="1.5"/><path d="M6.5 10v4a2 2 0 0 0 2 2H14"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 3v4M16 3v4"/>',
    gantt: '<path d="M3 5v14M3 19h18"/><rect x="7" y="8" width="6" height="3" rx="1"/><rect x="11" y="13" width="8" height="3" rx="1"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    'check-check': '<path d="M2 12.5 6.5 17 15 8"/><path d="m9 16.5 1.5 1.5L22 7"/>',
    chart: '<path d="M3 3v18h18"/><rect x="7" y="11" width="3" height="6" rx="1"/><rect x="12" y="7" width="3" height="10" rx="1"/><rect x="17" y="13" width="3" height="4" rx="1"/>',
    feishu: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4Z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4"/><path d="M12 17h.01"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    chevronRight: '<path d="m9 6 6 6-6 6"/>',
    chevronLeft: '<path d="m15 6-6 6 6 6"/>',
    chevronsLeft: '<path d="m11 17-5-5 5-5M18 17l-5-5 5-5"/>',
    chevronsRight: '<path d="m13 17 5-5-5-5M6 17l5-5-5-5"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4-2v-4Z"/>',
    download: '<path d="M12 3v12m0 0 4-4m-4 4-4-4M4 21h16"/>',
    upload: '<path d="M12 15V3m0 0L8 7m4-4 4 4M4 21h16"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12.2 2.3 2.3 4.7-5"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
    alertCircle: '<circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash: '<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.4 3.3-5.2 6.5-5.2s5.9 1.8 6.5 5.2"/><path d="M16 4.7a3.5 3.5 0 0 1 0 6.6M18.5 14.9c2 .8 3 2.5 3 5.1"/>',
    userPlus: '<circle cx="10" cy="8" r="4"/><path d="M2.5 20c.6-3.4 3.3-5.2 7.5-5.2 1.1 0 2.1.1 3 .4"/><path d="M18 8v6M15 11h6"/>',
    comment: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z"/>',
    flag: '<path d="M5 21V4m0 1h13l-2.5 4L18 13H5"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.1.1l2.8-2.8a5 5 0 0 0-7.1-7.1L11 5"/><path d="M14 11a5 5 0 0 0-7.1-.1l-2.8 2.8a5 5 0 0 0 7.1 7.1L13 19"/>',
    paperclip: '<path d="m21 11.5-8.5 8.5a5.5 5.5 0 0 1-7.8-7.8l8-8a3.7 3.7 0 0 1 5.2 5.2l-8 8a1.8 1.8 0 0 1-2.6-2.6l7.3-7.3"/>',
    grip: '<circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/>',
    play: '<path d="m7 4 13 8-13 8Z"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3 7 9 6 9-6"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    calendarPlus: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5"/>',
    shield: '<path d="M12 3 5 6v6c0 4.5 3 7.4 7 9 4-1.6 7-4.5 7-9V6Z"/><path d="m9 12 2 2 4-4"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M15 8l2 2"/>',
    webhook: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
    zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7Z"/>',
    fileText: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
    trendUp: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    trendDown: '<path d="m3 7 6 6 4-4 8 8"/><path d="M15 17h6v-6"/>',
    minus: '<path d="M5 12h14"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    arrowLeft: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
    logOut: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
    calendarDays: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/>',
    arrowUpRight: '<path d="M7 17 17 7M8 7h9v9"/>',
    cornerDownRight: '<path d="m15 10 5 5-5 5"/><path d="M4 4v7a4 4 0 0 0 4 4h12"/>',
    save: '<path d="M5 3h12l4 4v14H5Z"/><path d="M8 3v6h7V3M8 21v-8h8v8"/>',
    send: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4Z"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
    kanban: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16M15 4v16"/>',
    zoomIn: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M11 8v6M8 11h6"/>',
    zoomOut: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M8 11h6"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4"/>',
    xCircle: '<circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
    folderPlus: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M12 11v5M9.5 13.5h5"/>',
    calendarCheck: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 3v4M16 3v4m-5 9 2 2 4-4"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5Z"/><path d="m3 13 9 5 9-5"/>',
    gitBranch: '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="8" r="2.5"/><path d="M6 8.5v7M18 10.5c0 4-6 2.5-6 6.5"/>',
    building: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h2M14 7h2M8 11h2M14 11h2M8 15h2M14 15h2M10 21v-3h4v3"/>',
    idcard: '<rect x="2" y="5" width="20" height="14" rx="2.5"/><circle cx="8" cy="11" r="2"/><path d="M5 16c.5-1.5 1.6-2 3-2s2.5.5 3 2M14 10h5M14 13h5"/>',
    coin: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .9-3 2.2 0 2.8 6 1.3 6 4.1 0 1.3-1.3 2.2-3 2.2-1.4 0-2.5-.5-3-1.5"/>',
    receipt: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2Z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    timer: '<path d="M10 2h4M12 14v-4"/><circle cx="12" cy="14" r="8"/>',
    sparkles: '<path d="M12 3l1.8 4.7L18.5 9.5 13.8 11.3 12 16l-1.8-4.7L5.5 9.5l4.7-1.8Z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8Z"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 8v4l3 2"/>',
    login: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5M15 12H3"/>',
    sliders: '<path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    inbox: '<path d="M3 13l3-9h12l3 9v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/>',
    diamond: '<path d="M12 3 21 12 12 21 3 12Z"/>',
    calendarRange: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 3v4M16 3v4M8 14h3v3H8Z"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7"/><path d="M3 12.5h18"/>',
    dashboard2: '<path d="M12 13l4-4"/><path d="M4 18a8 8 0 1 1 16 0"/>',
    /* round21 审批治理补充图标 */
    route: '<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h6.5"/>',
    archive: '<rect x="3" y="4" width="18" height="4" rx="1.5"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8"/><path d="M10 12h4"/>',
    circle: '<circle cx="12" cy="12" r="8.5"/>',
    /* round22 审批闭环补充图标 */
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 5 5v5"/>'
  };

  function icon(name, cls) {
    var body = ICONS[name] || ICONS.info;
    return '<svg class="svg-ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  }

  function fillIcons(root) {
    (root || document).querySelectorAll('[data-icon]').forEach(function (el) {
      if (el.dataset.iconFilled) { return; }
      el.innerHTML = icon(el.getAttribute('data-icon'));
      el.dataset.iconFilled = '1';
    });
  }

  /* ---------------- 格式化 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) {
    n = Number(n) || 0;
    return '¥' + n.toLocaleString('zh-CN', { maximumFractionDigits: 2 });
  }
  function money0(n) { return '¥' + Math.round(Number(n) || 0).toLocaleString('zh-CN'); }
  function wan(n) { return ((Number(n) || 0) / 10000).toFixed(1) + ' 万'; }

  /* round19（COST-007）成本字段级遮罩：
   * 传入 projectId 时按项目级权限判定；传 null/空 时按组合汇总口径（仅 PMO/财务/管理员可见）。 */
  function costMaskHtml(short) {
    return '<span class="cost-mask"' + (short ? ' title="无成本字段查看权限"' : ' title="按 COST-007 字段级权限隐藏"') + '>¥&nbsp;····</span>';
  }
  function canSeeCostField(projectId) {
    var A = global.PM_AUTH;
    if (!A || typeof A.canSeeProjectCost !== 'function') { return true; }
    if (!projectId) { return typeof A.canManageCost === 'function' && A.canManageCost(); }
    return A.canSeeProjectCost(projectId);
  }
  function money0Cost(projectId, n) { return canSeeCostField(projectId) ? money0(n) : costMaskHtml(); }
  function moneyCost(projectId, n) { return canSeeCostField(projectId) ? money(n) : costMaskHtml(); }
  function wanCost(projectId, n) {
    return canSeeCostField(projectId) ? wan(n) : '<span class="cost-mask">···· 万</span>';
  }
  function dateShort(s) { return s ? s.slice(5).replace('-', '/') : '—'; }
  function dateCN(s) {
    if (!s) { return '—'; }
    var p = s.split('-');
    return parseInt(p[1], 10) + '月' + parseInt(p[2], 10) + '日';
  }
  var WEEK_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  function weekday(s) { return WEEK_CN[new Date(s + 'T00:00:00').getDay()]; }

  /* ---------------- 头像 ---------------- */
  function avatar(userId, size) {
    var u = DB.user(userId);
    var sz = size || 28;
    return '<span class="avatar avatar-' + sz + ' av-' + u.id + '" data-av="' + u.id + '" title="' + esc(u.name) + ' · ' + esc(u.roleLabel) + '">' + esc(u.name.charAt(0)) + '</span>';
  }
  function avatarGroup(ids, max) {
    var list = (ids || []).slice(0, max || 4);
    var more = (ids || []).length - list.length;
    return '<span class="avatar-group">' + list.map(function (id) { return avatar(id, 24); }).join('') +
      (more > 0 ? '<span class="avatar avatar-24" style="background:#CBD5E1;color:#334155">+' + more + '</span>' : '') + '</span>';
  }

  /* ---------------- 状态映射 ---------------- */
  var TASK_STATUS = {
    not_started: { label: '待开始', tag: 'tag-neutral', dot: 'gray' },
    in_progress: { label: '进行中', tag: 'tag-blue', dot: 'green' },
    in_review: { label: '待验收', tag: 'tag-amber', dot: 'amber' },
    done: { label: '已完成', tag: 'tag-green', dot: 'green' },
    paused: { label: '已暂停', tag: 'tag-violet', dot: 'gray' },
    cancelled: { label: '已取消', tag: 'tag-neutral', dot: 'gray' }
  };
  var STATUS_ORDER = ['not_started', 'in_progress', 'in_review', 'done', 'paused', 'cancelled'];
  var PRIORITY = {
    low: { label: '低', tag: 'tag-neutral' },
    medium: { label: '中', tag: 'tag-blue' },
    high: { label: '高', tag: 'tag-amber' },
    urgent: { label: '紧急', tag: 'tag-red' }
  };
  var HEALTH = {
    green: { label: '健康', cls: 'h-green' },
    amber: { label: '关注', cls: 'h-amber' },
    red: { label: '风险', cls: 'h-red' }
  };
  var TYPE_META = {
    phase: { label: '阶段', icon: 'layers', cls: 'type-phase' },
    task: { label: '任务', icon: 'checkCircle', cls: 'type-task' },
    subtask: { label: '子任务', icon: 'cornerDownRight', cls: 'type-subtask' },
    milestone: { label: '里程碑', icon: 'diamond', cls: 'type-milestone' }
  };
  function statusTag(s) { var m = TASK_STATUS[s] || TASK_STATUS.not_started; return '<span class="tag ' + m.tag + ' tag-dot">' + m.label + '</span>'; }
  function priorityTag(p) { var m = PRIORITY[p] || PRIORITY.medium; return '<span class="tag ' + m.tag + '">' + icon('flag') + m.label + '</span>'; }
  function healthTag(h) { var m = HEALTH[h] || HEALTH.green; return '<span class="health-pill ' + m.cls + '"><span class="status-dot"></span>' + m.label + '</span>'; }
  function typeIcon(t) { var m = TYPE_META[t] || TYPE_META.task; return '<span class="type-ico ' + m.cls + '" title="' + m.label + '">' + icon(m.icon) + '</span>'; }
  function progressBar(p, tone) {
    p = Math.max(0, Math.min(100, Number(p) || 0));
    var t = tone ? ' tone-' + tone : (p >= 100 ? '' : p < 35 ? ' tone-amber' : '');
    return '<div class="progress"><div class="progress-fill' + t + '" style="width:' + p + '%"></div></div>';
  }
  function statusOptions(cur) {
    return STATUS_ORDER.map(function (s) { return '<option value="' + s + '"' + (s === cur ? ' selected' : '') + '>' + TASK_STATUS[s].label + '</option>'; }).join('');
  }
  function priorityOptions(cur) {
    return Object.keys(PRIORITY).map(function (p) { return '<option value="' + p + '"' + (p === cur ? ' selected' : '') + '>' + PRIORITY[p].label + '</option>'; }).join('');
  }
  function userOptions(cur, includeAll) {
    var html = includeAll ? '<option value="all">全部负责人</option>' : '';
    return html + DB.users.map(function (u) { return '<option value="' + u.id + '"' + (u.id === cur ? ' selected' : '') + '>' + esc(u.name) + ' · ' + esc(u.department) + '</option>'; }).join('');
  }
  function projectOptions(cur, includeAll) {
    var Auth = global.PM_AUTH;
    var list = DB.projects;
    if (Auth && Auth.visibleProjectIds) {
      var ids = Auth.visibleProjectIds();
      list = list.filter(function (p) { return ids.indexOf(p.id) >= 0; });
    }
    var html = includeAll ? '<option value="all">全部项目</option>' : '';
    return html + list.map(function (p) { return '<option value="' + p.id + '"' + (p.id === cur ? ' selected' : '') + '>' + esc(p.code) + ' · ' + esc(p.name) + '</option>'; }).join('');
  }

  /* ---------------- Toast ---------------- */
  function toast(message, type, title) {
    type = type || 'success';
    var root = document.getElementById('toast-root');
    var titles = { success: '操作成功', error: '操作失败', info: '提示' };
    var icons = { success: 'checkCircle', error: 'alertCircle', info: 'info' };
    var el = document.createElement('div');
    el.className = 'toast ' + type;
    el.setAttribute('role', 'status');
    el.innerHTML = '<span class="toast-ico">' + icon(icons[type]) + '</span>' +
      '<div class="grow"><div class="toast-title">' + esc(title || titles[type]) + '</div>' +
      (message ? '<div class="toast-msg">' + esc(message) + '</div>' : '') + '</div>' +
      '<button class="toast-close" aria-label="关闭">' + icon('x') + '</button>';
    root.appendChild(el);
    var timer = setTimeout(close, 3400);
    el.querySelector('.toast-close').addEventListener('click', close);
    function close() {
      clearTimeout(timer);
      el.classList.add('leaving');
      setTimeout(function () { el.remove(); }, 200);
    }
    return el;
  }

  /* ---------------- 弹层栈 / Modal / Drawer ---------------- */
  var layerStack = [];
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && layerStack.length) {
      var top = layerStack[layerStack.length - 1];
      if (top && top.close) { top.close(); }
    }
  });

  function registerLayer(api) { layerStack.push(api); return api; }
  function unregisterLayer(api) {
    var i = layerStack.indexOf(api);
    if (i >= 0) { layerStack.splice(i, 1); }
  }

  function openModal(opts) {
    var root = document.getElementById('modal-root');
    var overlay = document.createElement('div');
    overlay.className = 'overlay modal-overlay';
    var widthCls = opts.width === 'wide' ? ' wide' : opts.width === 'narrow' ? ' narrow' : '';
    overlay.innerHTML =
      '<div class="modal' + widthCls + '" role="dialog" aria-modal="true" aria-label="' + esc(opts.title || '对话框') + '">' +
        '<div class="modal-head">' +
          '<div class="grow"><div class="modal-title">' + (opts.icon ? '<span class="title-ico" style="width:32px;height:32px;border-radius:9px;background:var(--pine-50);color:var(--pine-700);display:inline-flex;align-items:center;justify-content:center">' + icon(opts.icon) + '</span>' : '') + '<span>' + esc(opts.title || '') + '</span></div>' +
          (opts.subtitle ? '<div class="modal-sub">' + opts.subtitle + '</div>' : '') +
        '</div>' +
        '<button class="modal-close" data-close aria-label="关闭对话框">' + icon('x') + '</button>' +
        '</div>' +
        '<div class="modal-body">' + (opts.body || '') + '</div>' +
        (opts.footer !== false ? '<div class="modal-foot">' + (opts.footer || '<button class="btn" data-close>取消</button><button class="btn btn-primary" data-confirm>' + icon('check') + '确认提交</button>') + '</div>' : '') +
      '</div>';
    root.appendChild(overlay);
    var api = {
      el: overlay,
      close: function () {
        overlay.style.animation = 'fadeIn .18s reverse forwards';
        var box = overlay.querySelector('.modal');
        if (box) { box.style.animation = 'popIn .18s reverse forwards'; }
        setTimeout(function () { overlay.remove(); unregisterLayer(api); }, 170);
      }
    };
    registerLayer(api);
    overlay.addEventListener('mousedown', function (e) { if (e.target === overlay && opts.dismissable !== false) { api.close(); } });
    overlay.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', api.close); });
    setTimeout(function () {
      var f = overlay.querySelector('input,select,textarea');
      if (f && opts.autofocus !== false) { try { f.focus(); } catch (e) {} }
    }, 60);
    if (opts.onMount) { opts.onMount(overlay, api); }
    fillIcons(overlay);
    return api;
  }

  function openDrawer(opts) {
    var root = document.getElementById('drawer-root');
    var ov = document.createElement('div');
    ov.className = 'drawer-overlay';
    var drawer = document.createElement('aside');
    drawer.className = 'drawer';
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-modal', 'true');
    drawer.setAttribute('aria-label', opts.title || '详情');
    drawer.innerHTML =
      '<div class="drawer-head">' +
        '<div class="spread"><div class="grow"><div class="modal-title" style="font-size:17px">' + esc(opts.title || '') + '</div>' +
        (opts.subtitle ? '<div class="modal-sub">' + opts.subtitle + '</div>' : '') + '</div>' +
        '<button class="modal-close" data-close aria-label="关闭抽屉">' + icon('x') + '</button></div>' +
      '</div>' +
      '<div class="drawer-body">' + (opts.body || '') + '</div>' +
      (opts.footer !== false ? '<div class="drawer-foot">' + (opts.footer || '<button class="btn" data-close>关闭</button>') + '</div>' : '');
    root.appendChild(ov);
    root.appendChild(drawer);
    var api = {
      el: drawer, overlay: ov,
      close: function () {
        drawer.style.animation = 'slideInRight .2s reverse forwards';
        ov.style.animation = 'fadeIn .18s reverse forwards';
        setTimeout(function () { drawer.remove(); ov.remove(); unregisterLayer(api); }, 190);
      }
    };
    registerLayer(api);
    ov.addEventListener('click', api.close);
    drawer.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', api.close); });
    if (opts.onMount) { opts.onMount(drawer, api); }
    fillIcons(drawer);
    return api;
  }

  function confirmDialog(opts) {
    return new Promise(function (resolve) {
      var done = false;
      var modal = openModal({
        title: opts.title || '请确认',
        icon: opts.danger ? 'alertCircle' : 'help',
        width: 'narrow',
        body: '<div style="display:flex;gap:13px;align-items:flex-start">' +
          '<span class="empty-ico" style="width:44px;height:44px;border-radius:13px;margin:0;flex:none;' + (opts.danger ? 'background:var(--red-50);border-color:#FBD5D5;color:var(--red-600)' : '') + '">' + icon(opts.danger ? 'alert' : 'info') + '</span>' +
          '<div class="small" style="line-height:1.8;color:var(--ink-700);padding-top:2px">' + (opts.message || '') + '</div></div>',
        footer: '<button class="btn" data-close>取消</button>' +
          '<button class="btn ' + (opts.danger ? 'btn-danger' : 'btn-primary') + '" data-ok>' + esc(opts.confirmText || '确认') + '</button>',
        onMount: function (el, api) {
          el.querySelector('[data-ok]').addEventListener('click', function () {
            done = true; api.close(); resolve(true);
          });
          var oldClose = api.close;
          api.close = function () { if (!done) { resolve(false); } oldClose(); };
        }
      });
    });
  }

  /* ---------------- 表单工具 ---------------- */
  function field(label, inner, opts) {
    opts = opts || {};
    return '<div class="field' + (opts.cls ? ' ' + opts.cls : '') + '"' + (opts.name ? ' data-field="' + opts.name + '"' : '') + '>' +
      '<label class="field-label">' + (opts.icon ? icon(opts.icon) : '') + esc(label) + (opts.required ? '<span class="req">*</span>' : '') + '</label>' +
      inner +
      (opts.hint ? '<div class="field-hint">' + opts.hint + '</div>' : '') +
      '<div class="field-error"></div></div>';
  }

  function setFieldError(form, name, msg) {
    var el = form.querySelector('[name="' + name + '"]');
    if (!el) { return; }
    var f = el.closest('.field');
    if (!f) { return; }
    f.classList.add('invalid');
    var e = f.querySelector('.field-error');
    if (e) { e.innerHTML = icon('alertCircle') + '<span>' + esc(msg) + '</span>'; }
  }
  function clearErrors(form) {
    form.querySelectorAll('.field.invalid').forEach(function (f) { f.classList.remove('invalid'); });
  }

  // rules: { name: [{required:true,msg:'...'},{test:fn(v,data),msg}] }
  function validate(form, rules) {
    clearErrors(form);
    var data = {};
    var firstBad = null;
    Array.prototype.forEach.call(form.querySelectorAll('[name]'), function (el) {
      var name = el.getAttribute('name');
      var val = el.type === 'checkbox' ? el.checked : String(el.value || '').trim();
      data[name] = val;
    });
    Object.keys(rules || {}).forEach(function (name) {
      var el = form.querySelector('[name="' + name + '"]');
      if (!el) { return; }
      var v = data[name];
      var rs = rules[name] || [];
      for (var i = 0; i < rs.length; i++) {
        var r = rs[i];
        var bad = false;
        if (r.required && (v === '' || v == null)) { bad = true; }
        else if (r.minLen && String(v).length < r.minLen) { bad = true; }
        else if (r.pattern && !r.pattern.test(String(v))) { bad = true; }
        else if (typeof r.test === 'function' && !r.test(v, data)) { bad = true; }
        if (bad) {
          setFieldError(form, name, r.msg || '输入不合法');
          if (!firstBad) { firstBad = el; }
          break;
        }
      }
    });
    if (firstBad) { try { firstBad.focus(); } catch (e) {} return null; }
    return data;
  }

  async function withLoading(btn, fn) {
    if (!btn) { return fn(); }
    if (btn.dataset.loading === '1') { return; }
    btn.dataset.loading = '1';
    var original = btn.innerHTML;
    btn.disabled = true;
    btn.classList.add('is-loading');
    btn.innerHTML = '<span class="spinner"></span><span>处理中…</span>';
    try {
      return await fn();
    } finally {
      btn.disabled = false;
      btn.classList.remove('is-loading');
      btn.innerHTML = original;
      delete btn.dataset.loading;
    }
  }

  /* ---------------- 骨架 / 空状态 / 页头 ---------------- */
  function viewLoading(text) {
    return '<div class="loading-state"><span class="spinner spinner-lg"></span><span>' + esc(text || '正在加载数据…') + '</span></div>';
  }
  function tableSkeleton(rows, cols) {
    var html = '<div class="skeleton">';
    for (var r = 0; r < (rows || 7); r++) {
      html += '<div class="sk-row">' + '<span class="sk-avatar"></span>' +
        '<div class="grow">' + '<div class="sk-block" style="height:13px;width:' + (55 + ((r * 17) % 35)) + '%"></div>' +
        '<div class="sk-block" style="height:10px;width:' + (30 + ((r * 11) % 30)) + '%;margin-top:7px"></div></div>' +
        '<div class="sk-block" style="height:22px;width:64px;border-radius:99px"></div></div>';
    }
    return html + '</div>';
  }
  function cardSkeletonGrid(n) {
    var html = '<div class="grid grid-3">';
    for (var i = 0; i < (n || 6); i++) {
      html += '<div class="card card-pad"><div class="sk-block" style="height:16px;width:55%"></div>' +
        '<div class="sk-block" style="height:30px;width:38%;margin:14px 0 10px"></div>' +
        '<div class="sk-line w90"></div><div class="sk-line w70"></div><div class="sk-line w50"></div></div>';
    }
    return html + '</div>';
  }
  function empty(iconName, title, desc, actionHtml) {
    return '<div class="empty-state"><div class="empty-ico">' + icon(iconName || 'inbox') + '</div>' +
      '<div class="empty-title">' + esc(title || '暂无数据') + '</div>' +
      (desc ? '<div class="empty-desc">' + esc(desc) + '</div>' : '') +
      (actionHtml || '') + '</div>';
  }
  function pageHead(o) {
    return '<div class="page-head reveal">' +
      '<div class="grow"><div class="breadcrumb">' + (o.breadcrumb || '<span>项目可视化管理平台</span>') + '</div>' +
      '<div class="page-title">' + (o.icon ? '<span class="title-ico">' + icon(o.icon) + '</span>' : '') + '<span>' + esc(o.title) + '</span></div>' +
      (o.sub ? '<div class="page-sub">' + o.sub + '</div>' : '') + '</div>' +
      '<div class="page-head-actions">' + (o.actions || '') + '</div></div>';
  }

  function bindTabs(container, onChange) {
    if (!container) { return function () {}; }
    var btns = container.querySelectorAll('[data-tab]');
    var panels = container.querySelectorAll('[data-panel]');
    function activate(key) {
      btns.forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-tab') === key); });
      panels.forEach(function (p) { p.classList.toggle('active', p.getAttribute('data-panel') === key); });
      if (onChange) { onChange(key); }
    }
    btns.forEach(function (b) {
      b.addEventListener('click', function () { activate(b.getAttribute('data-tab')); });
    });
    var active = container.querySelector('[data-tab].active');
    return { activate: activate, current: active ? active.getAttribute('data-tab') : (btns[0] && btns[0].getAttribute('data-tab')) };
  }

  /* ---------------- 通知下拉 ---------------- */
  var NOTIF_ICONS = {
    approval: { ico: 'check-check', cls: 'ico-tone-green' },
    task: { ico: 'checkCircle', cls: 'ico-tone-blue' },
    alert: { ico: 'alert', cls: 'ico-tone-red' },
    feishu: { ico: 'feishu', cls: 'ico-tone-violet' },
    comment: { ico: 'comment', cls: 'ico-tone-blue' },
    calendar: { ico: 'calendar', cls: 'ico-tone-green' }
  };
  function renderNotifications() {
    var panel = document.getElementById('notif-panel');
    if (!panel) { return; }
    var list = DB.notifications;
    var unread = list.filter(function (n) { return !n.read; }).length;
    var dot = document.getElementById('notif-red-dot');
    if (dot) { dot.style.display = unread ? 'block' : 'none'; }
    panel.innerHTML =
      '<div class="notif-head"><strong>通知中心</strong><button class="btn btn-ghost btn-xs" id="notif-read-all">' + icon('check') + '全部已读</button></div>' +
      '<div class="notif-list">' + list.map(function (n) {
        var m = NOTIF_ICONS[n.type] || NOTIF_ICONS.task;
        return '<div class="notif-item' + (n.read ? '' : ' unread') + '" data-nid="' + n.id + '">' +
          '<span class="notif-ico ' + m.cls + '">' + icon(m.ico) + '</span>' +
          '<div class="notif-body"><div class="notif-title">' + esc(n.title) + '</div>' +
          '<div class="notif-text">' + esc(n.body) + '</div>' +
          '<div class="notif-time">' + esc(n.time) + '</div></div></div>';
      }).join('') + '</div>' +
      '<div class="notif-foot"><button id="notif-view-all">查看全部审批与动态</button></div>';
    fillIcons(panel);

    panel.querySelectorAll('.notif-item').forEach(function (item) {
      item.addEventListener('click', async function () {
        var n = DB.notifications.filter(function (x) { return x.id === item.dataset.nid; })[0];
        if (!n) { return; }
        if (!n.read) { await API.markNotificationRead(n.id); n.read = true; renderNotifications(); }
        panel.hidden = true;
        document.body.classList.remove('notif-open');
        if (n.taskId) { openTask(n.taskId); }
        else if (n.route) { global.location.hash = n.route; }
        else { global.location.hash = '#/approvals'; }
      });
    });
    var allBtn = panel.querySelector('#notif-read-all');
    if (allBtn) {
      allBtn.addEventListener('click', async function (e) {
        e.stopPropagation();
        await API.markAllNotificationsRead();
        renderNotifications();
        toast('所有通知已标记为已读', 'info');
      });
    }
    var viewAll = panel.querySelector('#notif-view-all');
    if (viewAll) { viewAll.addEventListener('click', function () { panel.hidden = true; global.location.hash = '#/approvals'; }); }
  }

  /* ---------------- 命令搜索面板 ---------------- */
  function openPalette() {
    var resultHtml = '<div class="palette-empty"><span class="spinner"></span><div style="margin-top:10px">输入关键词搜索项目、任务或人员</div></div>';
    var modal = openModal({
      width: 'wide',
      autofocus: true,
      body: '<div class="palette" style="box-shadow:none;border-radius:0">' +
        '<div class="palette-search">' + icon('search') +
        '<input id="palette-input" placeholder="搜索项目名称 / 任务编号 WBS / 负责人…" autocomplete="off"/>' +
        '<kbd>ESC</kbd></div>' +
        '<div class="palette-results" id="palette-results">' + resultHtml + '</div>' +
        '<div class="palette-foot"><span><kbd>↑↓</kbd>选择</span><span><kbd>Enter</kbd>打开</span><span><kbd>Esc</kbd>关闭</span><span style="margin-left:auto">数据来自本地 Mock</span></div>' +
        '</div>',
      footer: false,
      onMount: function (el, api) {
        var input = el.querySelector('#palette-input');
        var box = el.querySelector('#palette-results');
        var activeIdx = 0;
        var currentItems = [];
        var timer = null;

        function resultItemHtml(entry, idx) {
          var it = entry.data;
          if (entry.kind === 'project') {
            var p = it;
            return '<div class="palette-item" data-idx="' + idx + '" data-kind="project" data-id="' + p.id + '"><span class="pi-ico">' + icon('briefcase') + '</span><div class="pi-main"><div class="pi-title">' + esc(p.name) + ' <span class="muted mono" style="font-size:11px">' + p.code + '</span></div><div class="pi-sub">' + esc(DB.program(p.programId).name) + ' · PM ' + esc(DB.user(p.ownerId).name) + '</div></div><span class="pi-kbd">项目</span></div>';
          }
          if (entry.kind === 'task') {
            var t = it;
            return '<div class="palette-item" data-idx="' + idx + '" data-kind="task" data-id="' + t.id + '"><span class="pi-ico">' + typeIcon(t.type) + '</span><div class="pi-main"><div class="pi-title"><span class="mono muted" style="font-size:11px">' + esc(t.wbs) + '</span> ' + esc(t.title) + '</div><div class="pi-sub">' + esc(t.code) + ' · ' + esc(DB.project(t.projectId).name) + ' · ' + esc(DB.user(t.ownerId).name) + '</div></div><span class="pi-kbd">任务</span></div>';
          }
          var u = it;
          return '<div class="palette-item" data-idx="' + idx + '" data-kind="user" data-id="' + u.id + '">' + avatar(u.id, 32) + '<div class="pi-main"><div class="pi-title">' + esc(u.name) + ' · ' + esc(u.roleLabel) + '</div><div class="pi-sub">' + esc(u.department) + ' · ' + esc(u.email) + '</div></div><span class="pi-kbd">人员</span></div>';
        }

        function paint(res) {
          currentItems = [];
          var html = '';
          if (res.projects.length) {
            html += '<div class="palette-group">项目</div>';
            res.projects.forEach(function (p) {
              currentItems.push({ kind: 'project', data: p });
              html += resultItemHtml(currentItems[currentItems.length - 1], currentItems.length - 1);
            });
          }
          if (res.tasks.length) {
            html += '<div class="palette-group">任务 / WBS</div>';
            res.tasks.forEach(function (t) {
              currentItems.push({ kind: 'task', data: t });
              html += resultItemHtml(currentItems[currentItems.length - 1], currentItems.length - 1);
            });
          }
          if (res.users.length) {
            html += '<div class="palette-group">人员</div>';
            res.users.forEach(function (u) {
              currentItems.push({ kind: 'user', data: u });
              html += resultItemHtml(currentItems[currentItems.length - 1], currentItems.length - 1);
            });
          }
          if (!currentItems.length) {
            html = '<div class="palette-empty">' + icon('search') + '<div style="margin-top:8px">未找到匹配结果，试试「门户」「PRJ-01」或「严」</div></div>';
          }
          box.innerHTML = html;
          activeIdx = 0;
          markActive();
          box.querySelectorAll('.palette-item').forEach(function (item) {
            item.addEventListener('mouseenter', function () { activeIdx = parseInt(item.dataset.idx, 10); markActive(); });
            item.addEventListener('click', function () { choose(parseInt(item.dataset.idx, 10)); });
          });
          fillIcons(box);
        }
        function markActive() {
          box.querySelectorAll('.palette-item').forEach(function (it) { it.classList.toggle('active', parseInt(it.dataset.idx, 10) === activeIdx); });
        }
        function choose(idx) {
          var item = currentItems[idx];
          if (!item) { return; }
          api.close();
          if (item.kind === 'project') { global.location.hash = '#/project?project=' + item.data.id; }
          else if (item.kind === 'task') { setTimeout(function () { openTask(item.data.id); }, 120); }
          else { global.location.hash = '#/settings'; }
        }
        input.addEventListener('input', function () {
          clearTimeout(timer);
          var q = input.value;
          if (!q.trim()) { box.innerHTML = '<div class="palette-empty">输入关键词搜索项目、任务或人员</div>'; return; }
          box.innerHTML = '<div class="palette-empty"><span class="spinner"></span></div>';
          timer = setTimeout(async function () { paint(await API.searchAll(q)); }, 170);
        });
        input.addEventListener('keydown', function (e) {
          if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = Math.min(currentItems.length - 1, activeIdx + 1); markActive(); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); activeIdx = Math.max(0, activeIdx - 1); markActive(); }
          else if (e.key === 'Enter') { e.preventDefault(); choose(activeIdx); }
        });
      }
    });
    setTimeout(function () { var i = document.querySelector('#palette-input'); if (i) { i.focus(); } }, 80);
    return modal;
  }

  /* ---------------- 帮助 / 快捷键 ---------------- */
  function openHelp() {
    openModal({
      title: '快捷键与原型说明',
      icon: 'sparkles',
      width: 'narrow',
      body:
        '<div class="grid grid-2" style="gap:10px;margin-bottom:16px">' +
        [['Ctrl / ⌘ + K', '全局命令搜索'], ['G 然后 D', '前往工作台'], ['G 然后 P', '前往项目'], ['G 然后 W', '前往 WBS'], ['G 然后 C', '前往日历'], ['G 然后 G', '前往甘特图'], ['Esc', '关闭弹层 / 抽屉'], ['?', '打开本帮助']]
          .map(function (k) { return '<div class="spread" style="border:1px solid var(--line);border-radius:11px;padding:9px 12px"><span class="small">' + k[1] + '</span><kbd class="gs-kbd" style="position:static">' + k[0] + '</kbd></div>'; }).join('') +
        '</div>' +
        '<div class="detail-desc">本原型为 <strong>高保真可交互原型</strong>。' +
          (global.PM_SERVER && global.PM_SERVER.isServer()
            ? '当前运行在<strong>服务端模式</strong>：账号、项目、成员、任务与审批数据存储在服务端 SQLite（<span class="mono">server/data/app.db</span>），多账号登录共享同一份数据；工时、成本、报表等只读分析仍由前端基于共享数据计算。'
            : '当前运行在<strong>本地模式</strong>：所有项目、任务、审批、工时与飞书同步数据均来自浏览器内 <span class="mono">mock.js</span>，异步动作由 <span class="mono">api.js</span> 的延迟桩模拟，未连接后端。启动 <span class="mono">server/server.js</span> 后自动切换为服务端模式。') +
          '数据基准日为 2026-12-24。</div>',
      footer: '<button class="btn btn-primary" data-close>我知道了</button>'
    });
  }

  /* ---------------- 全局新建任务 ---------------- */
  function quickNewTask(preset) {
    preset = preset || {};
    var modal = openModal({
      title: '新建任务',
      icon: 'calendarPlus',
      subtitle: (global.PM_SERVER && global.PM_SERVER.isServer()
        ? '提交后写入服务端数据库，其他成员刷新后可见'
        : '创建后写入本地 Mock，并同步刷新 WBS / 看板 / 日历'),
      width: 'wide',
      body:
        '<form id="quick-task-form" novalidate>' +
        '<div class="form-grid">' +
        field('所属项目', '<select class="select" name="projectId" id="qf-project">' + projectOptions(preset.projectId || 'PRJ-01') + '</select>', { required: true }) +
        field('父任务（不选为一级阶段）', '<select class="select" name="parentId" id="qf-parent"><option value="">作为 WBS 一级节点</option></select>') +
        field('任务标题', '<input class="input" name="title" maxlength="60" placeholder="例如：完成审批中心批量同意交互" />', { required: true, cls: 'span-2' }) +
        field('最终负责人 Owner', '<select class="select" name="ownerId">' + userOptions(preset.ownerId || 'u01') + '</select>', { required: true }) +
        field('优先级', '<select class="select" name="priority">' + priorityOptions('medium') + '</select>') +
        field('状态', '<select class="select" name="status">' + statusOptions('not_started') + '</select>') +
        field('任务类型', '<select class="select" name="type"><option value="task">任务</option><option value="phase">阶段</option><option value="subtask">子任务</option><option value="milestone">里程碑（零工期）</option></select>') +
        field('开始日期', '<input class="input" type="date" name="start" value="' + (preset.start || '2026-12-24') + '" />') +
        field('截止日期', '<input class="input" type="date" name="due" value="' + (preset.due || '2026-12-30') + '" />', { required: true }) +
        field('预估工时（小时）', '<input class="input" type="number" name="estimateHours" min="0" step="0.5" value="8" />') +
        field('标签（逗号分隔）', '<input class="input" name="tags" placeholder="例如：飞书, P0" />') +
        '<div class="field span-2">' + field('任务描述', '<textarea class="textarea" name="description" placeholder="补充交付标准、依赖与验收要求…"></textarea>') + '</div>' +
        '</div></form>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" id="qf-submit">' + icon('check') + '创建任务</button>',
      onMount: function (el, api) {
        var projSel = el.querySelector('#qf-project');
        var parentSel = el.querySelector('#qf-parent');
        function fillParents() {
          var pid = projSel.value;
          var tops = DB.tasksOf(pid).filter(function (t) { return t.level < 3; });
          parentSel.innerHTML = '<option value="">作为 WBS 一级节点</option>' + tops.map(function (t) {
            return '<option value="' + t.id + '"' + (preset.parentId === t.id ? ' selected' : '') + '>' + esc(t.wbs + ' ' + t.title) + '</option>';
          }).join('');
        }
        projSel.addEventListener('change', fillParents);
        fillParents();
        var form = el.querySelector('#quick-task-form');
        el.querySelector('#qf-submit').addEventListener('click', function (btn) {
          var data = validate(form, {
            title: [{ required: true, msg: '请填写任务标题' }, { minLen: 4, msg: '标题至少 4 个字符' }],
            projectId: [{ required: true, msg: '请选择所属项目' }],
            ownerId: [{ required: true, msg: '请选择最终负责人' }],
            due: [{ required: true, msg: '请选择截止日期' }]
          });
          if (!data) { toast('请修正表单中标红的字段', 'error', '校验未通过'); return; }
          /* round28：观察者对项目只读，禁止新建任务 */
          if (global.PM_AUTH && PM_AUTH.projectRole(data.projectId) === 'viewer') {
            toast('你是该项目观察者，仅可查看，无法新建任务', 'error', '权限不足');
            return;
          }
          var submitBtn = el.querySelector('#qf-submit');
          withLoading(submitBtn, async function () {
            data.tags = data.tags ? data.tags.split(/[,，]/).map(function (s) { return s.trim(); }).filter(Boolean) : ['新建'];
            var t = await API.createTask(data);
            toast('任务 ' + t.wbs + ' 已创建：' + t.title);
            api.close();
            if (global.PM_APP && PM_APP.onDataChanged) { PM_APP.onDataChanged('task:create', t); }
          });
        });
      }
    });
    return modal;
  }

  /* ---------------- 任务详情抽屉 ---------------- */
  function openTask(taskId) {
    var t = DB.task(taskId);
    if (!t) { toast('未找到该任务（可能已被删除）', 'error'); return; }
    var project = DB.project(t.projectId);
    var owner = DB.user(t.ownerId);
    var deps = (t.dependencies || []).map(function (id) { return DB.task(id); }).filter(Boolean);
    var comments = DB.taskComments(t.id);
    var activities = DB.activities.filter(function (a) { return a.taskId === t.id; })
      .concat(DB.runtimeActivities.filter(function (a) { return a.taskId === t.id; }))
      .sort(function (a, b) { return a.time < b.time ? 1 : -1; });

    var body =
      '<div class="task-drawer-head" style="padding:16px 22px 4px;border:none">' +
        '<div class="td-breadcrumb"><a href="#/wbs?project=' + project.id + '" data-gowbs>' + icon('briefcase') + project.code + ' ' + esc(project.name) + '</a>' +
        icon('chevronRight') + '<span>WBS ' + esc(t.wbs) + '</span>' +
        (t.type === 'milestone' ? '<span class="tag tag-amber">' + icon('diamond') + '里程碑</span>' : '') + '</div>' +
        '<div class="td-title-row"><h2 class="td-title">' + esc(t.title) + '</h2><span class="td-code">' + esc(t.code) + '</span></div>' +
        '<div class="td-status-row">' + statusTag(t.status) + priorityTag(t.priority) +
          '<span class="tag tag-outline">' + icon('calendar') + (t.start || '—') + ' 至 ' + t.due + '</span>' +
          '<span class="tag ' + (t.syncStatus === 'failed' ? 'tag-red' : t.syncStatus === 'synced' ? 'tag-green' : 'tag-neutral') + '">' +
            icon(t.syncStatus === 'failed' ? 'alertCircle' : t.syncStatus === 'synced' ? 'checkCircle' : 'refresh') +
            (t.syncStatus === 'failed' ? '飞书同步失败' : t.syncStatus === 'synced' ? '飞书已同步' : '等待同步') + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="drawer-tabs" style="margin-top:14px">' +
        '<button class="drawer-tab active" data-dtab="detail">' + icon('target') + '概览</button>' +
        '<button class="drawer-tab" data-dtab="check">' + icon('check') + '检查清单 <span class="tab-count">' + (t.checklist ? t.checklist.filter(function (c) { return c.done; }).length + '/' + t.checklist.length : '0') + '</span></button>' +
        '<button class="drawer-tab" data-dtab="comment">' + icon('comment') + '评论 <span class="tab-count">' + comments.length + '</span></button>' +
        '<button class="drawer-tab" data-dtab="activity">' + icon('history') + '动态 <span class="tab-count">' + activities.length + '</span></button>' +
      '</div>' +

      /* 概览 */
      '<div class="drawer-pane active" data-dpanel="detail">' +
        '<div class="detail-grid">' +
          '<div class="detail-item"><label>任务状态</label><select class="select detail-select" id="td-status">' + statusOptions(t.status) + '</select></div>' +
          '<div class="detail-item"><label>最终负责人 Owner</label><select class="select detail-select" id="td-owner">' + userOptions(t.ownerId) + '</select></div>' +
          '<div class="detail-item"><label>优先级</label><select class="select detail-select" id="td-priority">' + priorityOptions(t.priority) + '</select></div>' +
          '<div class="detail-item"><label>任务类型</label><div class="di-value">' + typeIcon(t.type) + (TYPE_META[t.type] || TYPE_META.task).label + '</div></div>' +
          '<div class="detail-item"><label>开始日期</label><input type="date" class="input detail-select" id="td-start" value="' + (t.start || '') + '" /></div>' +
          '<div class="detail-item"><label>截止日期</label><input type="date" class="input detail-select" id="td-due" value="' + t.due + '" /></div>' +
          '<div class="detail-item"><label>进度 <span class="mono" style="color:var(--pine-700)" id="td-progress-val">' + t.progress + '%</span></label>' +
            '<div class="range-row"><input type="range" min="0" max="100" step="5" value="' + t.progress + '" class="detail-range" id="td-progress" /><span class="range-val" id="td-pv">' + t.progress + '%</span></div></div>' +
          '<div class="detail-item"><label>工时（预估 / 已登记）</label><div class="di-value"><span class="mono">' + (t.estimateHours || 0) + 'h</span> / <span class="mono" style="color:var(--pine-700);font-weight:800">' + (t.spentHours || 0) + 'h</span></div></div>' +
          '<div class="detail-item full"><label>协作人 / 关注人</label><div class="di-value">' +
            avatarGroup((t.assigneeIds || []).concat(t.watcherIds || []).concat([t.ownerId]), 6) +
            '<span class="small muted">Owner：' + esc(owner.name) + '</span></div></div>' +
        '</div>' +
        '<label class="field-label">任务描述</label><div class="detail-desc" style="margin-bottom:16px">' + esc(t.description || '暂无描述，可在真实系统中补充交付标准与验收条件。') + '</div>' +
        (deps.length ? '<label class="field-label">前置依赖（' + deps.length + '）</label><div style="display:flex;flex-direction:column;gap:7px;margin-bottom:16px">' +
          deps.map(function (d) {
            return '<button class="sync-box ok" data-dep="' + d.id + '" style="width:100%;text-align:left;cursor:pointer;margin:0"><span class="sb-ico">' + typeIcon(d.type) + '</span><span class="sb-main"><strong>' + esc(d.wbs + ' ' + d.title) + '</strong><code>' + esc(d.code) + ' · 截止 ' + d.due + '</code></span>' + icon('chevronRight') + '</button>';
          }).join('') + '</div>' : '') +
        '<label class="field-label">飞书同步状态</label>' +
        '<div class="sync-box ' + (t.syncStatus === 'failed' ? 'fail' : 'ok') + '"><span class="sb-ico">' + icon(t.syncStatus === 'failed' ? 'alertCircle' : 'feishu') + '</span>' +
          '<span class="sb-main"><strong>' + (t.syncStatus === 'failed' ? '同步失败，等待重试' : t.syncStatus === 'synced' ? '已同步至飞书任务 / 日历' : '尚未同步，将在下次 Outbox 投递时发送') + '</strong>' +
          '<code>' + (t.feishuTaskGuid ? 'task_guid: ' + t.feishuTaskGuid : 'task_guid: —') + (t.feishuEventId ? ' · event_id: ' + t.feishuEventId : '') + '</code></span>' +
          (t.syncStatus === 'failed' ? '<button class="btn btn-sm btn-subtle" id="td-retry">' + icon('refresh') + '立即重试</button>' : '') +
        '</div>' +
      '</div>' +

      /* 检查清单 */
      '<div class="drawer-pane" data-dpanel="check">' +
        ((t.checklist && t.checklist.length) ? t.checklist.map(function (c) {
          return '<div class="check-item' + (c.done ? ' done' : '') + '" data-cid="' + c.id + '"><button class="check-box" data-check="' + c.id + '" aria-label="切换完成">' + icon('check') + '</button><span class="check-text">' + esc(c.text) + '</span></div>';
        }).join('') : empty('check', '暂无检查项', '可以在下方添加验收检查项，例如「回归越权用例」')) +
        '<div class="check-add"><input class="input" id="td-new-check" placeholder="新增检查清单项，回车快速添加" maxlength="80"/><button class="btn btn-subtle" id="td-add-check">' + icon('plus') + '添加</button></div>' +
      '</div>' +

      /* 评论 */
      '<div class="drawer-pane" data-dpanel="comment"><div id="td-comment-list">' +
        (comments.length ? comments.map(function (c) {
          var cu = DB.user(c.userId);
          return '<div class="comment-item">' + avatar(cu.id, 32) + '<div class="comment-body"><div class="comment-head"><strong>' + esc(cu.name) + '</strong><span class="tag tag-outline" style="height:19px;font-size:11px">' + esc(cu.roleLabel) + '</span><time>' + esc(c.time) + '</time></div><div class="comment-text">' + esc(c.text) + '</div></div></div>';
        }).join('') : empty('comment', '还没有评论', '第一条评论可能会通过飞书卡片通知负责人')) +
      '</div>' +
        '<div class="comment-compose">' + avatar('u01', 32) + '<textarea class="textarea" id="td-comment-text" placeholder="写下评论，支持 @负责人（原型不会真实发送飞书通知）"></textarea>' +
        '<button class="btn btn-primary" id="td-send-comment" style="align-self:flex-end;height:38px">' + icon('send') + '发送</button></div>' +
      '</div>' +

      /* 动态 */
      '<div class="drawer-pane" data-dpanel="activity"><div class="mini-timeline">' +
        (activities.length ? activities.map(function (a) {
          var au = DB.user(a.userId);
          var tone = a.type === 'sync' ? 'ico-tone-violet' : a.type === 'approval' ? 'ico-tone-green' : a.type === 'date' ? 'ico-tone-amber' : 'ico-tone-blue';
          var ic = a.type === 'sync' ? 'refresh' : a.type === 'approval' ? 'check-check' : a.type === 'date' ? 'calendar' : a.type === 'comment' ? 'comment' : a.type === 'attachment' ? 'paperclip' : 'edit';
          return '<div class="activity-item"><span class="act-ico ' + tone + '">' + icon(ic) + '</span><div class="act-body"><div class="act-text"><strong>' + esc(au.name) + '</strong> ' + esc(a.text) + '</div><div class="act-time">' + esc(a.time) + '</div></div></div>';
        }).join('') : empty('history', '暂无动态', '状态、进度、评论与同步记录会汇聚在这里')) +
      '</div></div>';

    var footer = '<button class="btn" data-close>关闭</button><a class="btn btn-subtle" href="#/wbs?project=' + project.id + '" data-gowbs>' + icon('wbs') + '在 WBS 中查看</a><button class="btn btn-primary" id="td-save">' + icon('save') + '保存修改</button>';

    var drawerApi = openDrawer({
      title: '',
      body: body,
      footer: footer,
      onMount: function (drawer, api) {
        /* round28：观察者（viewer）只读——冻结编辑类控件并给出明确提示 */
        if (global.PM_AUTH && PM_AUTH.projectRole(t.projectId) === 'viewer') {
          ['#td-status', '#td-owner', '#td-priority', '#td-start', '#td-due', '#td-progress',
            '#td-new-check', '#td-add-check', '#td-comment-text', '#td-send-comment'].forEach(function (sel) {
            var el = drawer.querySelector(sel);
            if (el) { el.disabled = true; }
          });
          drawer.querySelectorAll('.check-box').forEach(function (b) { b.disabled = true; });
          var roSave = drawer.querySelector('#td-save');
          if (roSave) {
            roSave.disabled = true;
            roSave.className = 'btn';
            roSave.innerHTML = icon('eye') + '观察者只读';
          }
          var roRow = drawer.querySelector('.td-status-row');
          if (roRow) { roRow.insertAdjacentHTML('beforeend', '<span class="tag tag-amber">' + icon('eye') + '观察者 · 只读</span>'); }
        }
        // 抽屉 tabs
        var dTabs = drawer.querySelectorAll('[data-dtab]');
        var dPanes = drawer.querySelectorAll('[data-dpanel]');
        dTabs.forEach(function (b) {
          b.addEventListener('click', function () {
            var key = b.dataset.dtab;
            dTabs.forEach(function (x) { x.classList.toggle('active', x === b); });
            dPanes.forEach(function (p) { p.classList.toggle('active', p.dataset.dpanel === key); });
          });
        });
        drawer.querySelectorAll('[data-gowbs]').forEach(function (a) {
          a.addEventListener('click', function () { api.close(); });
        });
        drawer.querySelectorAll('[data-dep]').forEach(function (b) {
          b.addEventListener('click', function () { var id = b.dataset.dep; api.close(); setTimeout(function () { openTask(id); }, 180); });
        });

        // 实时变更（状态 / 负责人 / 优先级 / 进度 / 日期）
        function notifyChanged(patch) {
          API.updateTask(t.id, patch).then(function () {
            if (global.PM_APP && PM_APP.onDataChanged) { PM_APP.onDataChanged('task:update', t); }
          });
        }
        drawer.querySelector('#td-status').addEventListener('change', function (e) {
          API.setTaskStatus(t.id, e.target.value).then(function (nt) {
            toast('状态已更新为「' + TASK_STATUS[nt.status].label + '」');
            if (global.PM_APP && PM_APP.onDataChanged) { PM_APP.onDataChanged('task:status', nt); }
          });
        });
        drawer.querySelector('#td-owner').addEventListener('change', function (e) {
          t.ownerId = e.target.value; notifyChanged({ ownerId: e.target.value });
          toast('Owner 已转派给 ' + DB.user(e.target.value).name);
        });
        drawer.querySelector('#td-priority').addEventListener('change', function (e) {
          t.priority = e.target.value; notifyChanged({ priority: e.target.value });
          toast('优先级已调整为「' + PRIORITY[e.target.value].label + '」', 'info');
        });
        var range = drawer.querySelector('#td-progress');
        var pv = drawer.querySelector('#td-pv');
        var pv2 = drawer.querySelector('#td-progress-val');
        range.addEventListener('input', function () { pv.textContent = range.value + '%'; pv2.textContent = range.value + '%'; });
        range.addEventListener('change', function () {
          t.progress = Number(range.value);
          notifyChanged({ progress: t.progress });
          toast('进度已保存：' + t.progress + '%');
        });
        ['#td-start', '#td-due'].forEach(function (sel) {
          drawer.querySelector(sel).addEventListener('change', function () {
            var s = drawer.querySelector('#td-start').value;
            var d = drawer.querySelector('#td-due').value;
            API.moveTaskDate(t.id, s, d).then(function () {
              t.start = s; t.due = d;
              toast('计划日期已更新：' + (s || '—') + ' 至 ' + d);
              if (global.PM_APP && PM_APP.onDataChanged) { PM_APP.onDataChanged('task:date', t); }
            });
          });
        });
        drawer.querySelector('#td-save').addEventListener('click', function (btn) {
          withLoading(btn, async function () {
            var patch = {
              status: drawer.querySelector('#td-status').value,
              ownerId: drawer.querySelector('#td-owner').value,
              priority: drawer.querySelector('#td-priority').value,
              progress: Number(range.value),
              start: drawer.querySelector('#td-start').value,
              due: drawer.querySelector('#td-due').value
            };
            await API.updateTask(t.id, patch);
            Object.keys(patch).forEach(function (k) { t[k] = patch[k]; });
            toast('任务「' + t.title.slice(0, 18) + (t.title.length > 18 ? '…' : '') + '」修改已保存');
            if (global.PM_APP && PM_APP.onDataChanged) { PM_APP.onDataChanged('task:update', t); }
            api.close();
          });
        });

        // 检查清单
        drawer.querySelectorAll('[data-check]').forEach(function (b) {
          b.addEventListener('click', function () {
            var cid = b.dataset.check;
            API.toggleChecklist(t.id, cid).then(function (item) {
              var row = drawer.querySelector('.check-item[data-cid="' + cid + '"]');
              if (row) { row.classList.toggle('done', item.done); }
              var badge = drawer.querySelector('[data-dtab="check"] .tab-count');
              if (badge && t.checklist) { badge.textContent = t.checklist.filter(function (c) { return c.done; }).length + '/' + t.checklist.length; }
            });
          });
        });
        function addCheck() {
          var input = drawer.querySelector('#td-new-check');
          var text = input.value.trim();
          if (!text) { toast('请输入检查项内容', 'error'); return; }
          t.checklist = t.checklist || [];
          t.checklist.push({ id: 'ck' + Date.now(), text: text, done: false });
          API.updateTask(t.id, { checklist: t.checklist });
          toast('检查项已添加');
          api.close();
          setTimeout(function () { openTask(t.id); }, 160);
        }
        drawer.querySelector('#td-add-check').addEventListener('click', addCheck);
        drawer.querySelector('#td-new-check').addEventListener('keydown', function (e) { if (e.key === 'Enter') { addCheck(); } });

        // 评论
        function sendComment() {
          var ta = drawer.querySelector('#td-comment-text');
          var text = ta.value.trim();
          if (!text) { toast('评论内容不能为空', 'error'); return; }
          API.addComment(t.id, text).then(function (c) {
            var listEl = drawer.querySelector('#td-comment-list');
            var u = DB.user(c.userId);
            if (listEl.querySelector('.empty-state')) { listEl.innerHTML = ''; }
            var div = document.createElement('div');
            div.className = 'comment-item';
            div.innerHTML = avatar(u.id, 32) + '<div class="comment-body"><div class="comment-head"><strong>' + esc(u.name) + '</strong><span class="tag tag-outline" style="height:19px;font-size:11px">' + esc(u.roleLabel) + '</span><time>' + esc(c.time) + '</time></div><div class="comment-text">' + esc(c.text) + '</div></div>';
            listEl.appendChild(div);
            ta.value = '';
            var badge = drawer.querySelector('[data-dtab="comment"] .tab-count');
            if (badge) { badge.textContent = DB.taskComments(t.id).length; }
            toast('评论已发布，并将通过飞书通知相关人（模拟）', 'success');
          });
        }
        drawer.querySelector('#td-send-comment').addEventListener('click', sendComment);
        drawer.querySelector('#td-comment-text').addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { sendComment(); } });

        // 失败重试
        var retry = drawer.querySelector('#td-retry');
        if (retry) {
          retry.addEventListener('click', function () {
            withLoading(retry, async function () {
              await API.retrySync('fm4');
              t.syncStatus = 'synced';
              toast('重试成功：任务已重新同步至飞书');
              api.close();
              if (global.PM_APP && PM_APP.onDataChanged) { PM_APP.onDataChanged('task:sync', t); }
            });
          });
        }
      }
    });
    fillIcons(drawerApi.el);
    return drawerApi;
  }

  global.PM_UI = {
    ICONS: ICONS, icon: icon, fillIcons: fillIcons,
    esc: esc, money: money, money0: money0, wan: wan, dateShort: dateShort, dateCN: dateCN, weekday: weekday,
    costMask: costMaskHtml, canSeeCost: canSeeCostField, money0Cost: money0Cost, moneyCost: moneyCost, wanCost: wanCost,
    avatar: avatar, avatarGroup: avatarGroup,
    TASK_STATUS: TASK_STATUS, STATUS_ORDER: STATUS_ORDER, PRIORITY: PRIORITY, HEALTH: HEALTH, TYPE_META: TYPE_META,
    statusTag: statusTag, priorityTag: priorityTag, healthTag: healthTag, typeIcon: typeIcon,
    progressBar: progressBar, statusOptions: statusOptions, priorityOptions: priorityOptions,
    userOptions: userOptions, projectOptions: projectOptions,
    toast: toast,
    openModal: openModal, openDrawer: openDrawer, confirm: confirmDialog,
    field: field, validate: validate, setFieldError: setFieldError, clearErrors: clearErrors, withLoading: withLoading,
    viewLoading: viewLoading, tableSkeleton: tableSkeleton, cardSkeletonGrid: cardSkeletonGrid, empty: empty,
    pageHead: pageHead, bindTabs: bindTabs,
    renderNotifications: renderNotifications,
    openPalette: openPalette, openHelp: openHelp,
    quickNewTask: quickNewTask, openTask: openTask
  };
})(typeof window !== 'undefined' ? window : globalThis);
