/* =====================================================================
 * mock.js — 集中式本地 Mock 数据（唯一数据源）
 * 项目可视化管理平台高保真原型 · 数据基准日 2026-12-24（周四）
 * 普通脚本全局命名空间 PM_DB；同时兼容 node 自检 require。
 * ===================================================================== */
(function (global) {
  'use strict';

  var TODAY = '2026-12-24';

  /* 日期工具：以 2026-12-24 为第 0 天加 offset，输出 YYYY-MM-DD */
  function D(offset) {
    var base = new Date(2026, 11, 24);
    base.setDate(base.getDate() + offset);
    var m = base.getMonth() + 1, d = base.getDate();
    return base.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (d < 10 ? '0' + d : d);
  }

  /* ---------------- 12 个用户 ---------------- */
  var users = [
    { id: 'u01', name: '严知行', email: 'yanzhixing@qiming-tech.cn', department: '项目管理部', role: 'pm', roleLabel: '项目经理', title: '高级项目经理 / PMP', color: '#0F766E', feishuOpenId: 'ou_1a7f••2026', feishuBound: true },
    { id: 'u02', name: '林晚晴', email: 'linwanqing@qiming-tech.cn', department: '研发中心', role: 'dev', roleLabel: '前端工程师', title: '前端技术骨干', color: '#2563EB', feishuOpenId: 'ou_2b91••88d2', feishuBound: true },
    { id: 'u03', name: '周牧野', email: 'zhoumuye@qiming-tech.cn', department: '研发中心', role: 'dev', roleLabel: '后端工程师', title: '交易与权限域负责人', color: '#7C3AED', feishuOpenId: 'ou_3c04••71ae', feishuBound: true },
    { id: 'u04', name: '沈知微', email: 'shenzhiwei@qiming-tech.cn', department: '质量保障部', role: 'qa', roleLabel: '测试工程师', title: '质量保障负责人', color: '#DB2777', feishuOpenId: 'ou_4d18••c3f0', feishuBound: true },
    { id: 'u05', name: '顾云舟', email: 'guyunzhou@qiming-tech.cn', department: '架构组', role: 'arch', roleLabel: '系统架构师', title: '首席架构师', color: '#D97706', feishuOpenId: 'ou_5e2c••90b7', feishuBound: true },
    { id: 'u06', name: '许清和', email: 'xuqinghe@qiming-tech.cn', department: '设计中心', role: 'design', roleLabel: 'UI/UX 设计师', title: '高级产品设计师', color: '#0891B2', feishuOpenId: 'ou_6f35••1e84', feishuBound: true },
    { id: 'u07', name: '陈既白', email: 'chenjibai@qiming-tech.cn', department: '研发中心', role: 'dev', roleLabel: '移动端工程师', title: 'iOS / HarmonyOS 开发', color: '#65A30D', feishuOpenId: 'ou_7a49••56cd', feishuBound: true },
    { id: 'u08', name: '苏雨时', email: 'suyushi@qiming-tech.cn', department: '财务部', role: 'finance', roleLabel: '成本会计', title: '项目成本与预算管理', color: '#DC2626', feishuOpenId: 'ou_8b52••ef19', feishuBound: true },
    { id: 'u09', name: '韩观澜', email: 'hangguanlan@qiming-tech.cn', department: '项目管理部', role: 'pmo', roleLabel: '项目集经理', title: '交付一部总监 / PgMP', color: '#475569', feishuOpenId: 'ou_9c67••aa40', feishuBound: true },
    { id: 'u10', name: '叶听澜', email: 'yetinglan@qiming-tech.cn', department: '信息技术部', role: 'admin', roleLabel: '飞书管理员', title: '集成平台负责人', color: '#0D9488', feishuOpenId: 'ou_ad70••3b65', feishuBound: true },
    { id: 'u11', name: '陆则明', email: 'luzeming@qiming-tech.cn', department: '研发中心', role: 'dev', roleLabel: '数据工程师', title: '数据中台核心开发', color: '#EA580C', feishuOpenId: '', feishuBound: false },
    { id: 'u12', name: '江疏影', email: 'jiangshuying@qiming-tech.cn', department: '客户成功部', role: 'cs', roleLabel: '客户成功经理', title: '大客户交付对接', color: '#4F46E5', feishuOpenId: 'ou_be83••72f8', feishuBound: true }
  ];

  /* ---------------- 3 个项目集 ---------------- */
  var programs = [
    {
      id: 'PRG-01', code: 'CXP', name: '客户体验与数字化升级项目集', ownerId: 'u09',
      status: 'in_progress', health: 'green', progress: 67,
      start: '2026-09-01', end: '2027-03-31', budget: 8600000, actual: 5426000,
      summary: '覆盖客户门户 2.0、飞书集成适配、移动端 3.0 与官网改版，目标是在 Q1 完成统一客户入口与飞书协同闭环。',
      risks: 2
    },
    {
      id: 'PRG-02', code: 'DSC', name: '数据智能与供应链协同项目集', ownerId: 'u09',
      status: 'in_progress', health: 'amber', progress: 43,
      start: '2026-10-08', end: '2027-06-30', budget: 12400000, actual: 5180000,
      summary: '建设数据中台一期、智能客服 PoC 与供应链协同平台；当前受客户主数据接口与跨部门排期影响存在延期风险。',
      risks: 4
    },
    {
      id: 'PRG-03', code: 'OEP', name: '组织效能与基础平台项目集', ownerId: 'u09',
      status: 'in_progress', health: 'green', progress: 64,
      start: '2026-09-15', end: '2027-02-28', budget: 3120000, actual: 1908000,
      summary: '质量管理平台、HR 自助门户与运维可观测性建设，支撑交付质量、组织效率与系统稳定性三条底线。',
      risks: 1
    }
  ];

  /* ---------------- 10 个项目（全部进行中 → KPI 10） ---------------- */
  var projects = [
    { id: 'PRJ-01', code: 'PRJ-01', name: '客户门户 2.0', programId: 'PRG-01', ownerId: 'u01', status: 'in_progress', health: 'green', progress: 62, start: '2026-11-02', end: '2027-02-05', budget: 1280000, actual: 742000, taskCount: 0, description: '统一客户入口重构：工作台、工单、消息中心与飞书扫码登录，支撑客户自助服务与 SLA 可视化。' },
    { id: 'PRJ-02', code: 'PRJ-02', name: '飞书集成适配层', programId: 'PRG-01', ownerId: 'u05', status: 'in_progress', health: 'amber', progress: 54, start: '2026-10-20', end: '2027-01-20', budget: 860000, actual: 503000, taskCount: 0, description: '独立容器化适配服务，封装飞书消息卡片、任务 v2、日历 v4、事件订阅与 Outbox 重试。' },
    { id: 'PRJ-03', code: 'PRJ-03', name: '数据中台一期', programId: 'PRG-02', ownerId: 'u11', status: 'in_progress', health: 'amber', progress: 41, start: '2026-09-15', end: '2027-03-15', budget: 3650000, actual: 1680000, taskCount: 0, description: '客户主数据、工单数据资产、指标口径与离线同步管道，为智能客服与供应链协同提供数据底座。' },
    { id: 'PRJ-04', code: 'PRJ-04', name: '移动端 3.0', programId: 'PRG-01', ownerId: 'u07', status: 'in_progress', health: 'green', progress: 58, start: '2026-11-10', end: '2027-02-28', budget: 1520000, actual: 806000, taskCount: 0, description: '全新信息架构、审批与工时移动化、飞书工作台卡片接入，支持 iOS 与鸿蒙。' },
    { id: 'PRJ-05', code: 'PRJ-05', name: '官网改版', programId: 'PRG-01', ownerId: 'u06', status: 'in_progress', health: 'green', progress: 76, start: '2026-10-08', end: '2026-12-30', budget: 480000, actual: 351000, taskCount: 0, description: '品牌视觉升级、产品解决方案页重构、SEO 与线索表单打通，年底前完成正式上线。' },
    { id: 'PRJ-06', code: 'PRJ-06', name: '智能客服 PoC', programId: 'PRG-02', ownerId: 'u02', status: 'in_progress', health: 'green', progress: 33, start: '2026-11-25', end: '2027-01-31', budget: 620000, actual: 198000, taskCount: 0, description: '基于知识库检索增强的工单助手 PoC，验证自动分类、答案推荐与飞书人工接管流程。' },
    { id: 'PRJ-07', code: 'PRJ-07', name: '供应链协同平台', programId: 'PRG-02', ownerId: 'u03', status: 'in_progress', health: 'red', progress: 29, start: '2026-10-01', end: '2027-04-30', budget: 2980000, actual: 1210000, taskCount: 0, description: '订单、库存、物流与供应商协同门户；客户主数据接口延期与需求变更是当前主要风险。' },
    { id: 'PRJ-08', code: 'PRJ-08', name: '质量管理平台', programId: 'PRG-03', ownerId: 'u04', status: 'in_progress', health: 'green', progress: 67, start: '2026-09-20', end: '2027-01-15', budget: 1180000, actual: 724000, taskCount: 0, description: '缺陷、测试用例、质量度量与发布门禁线上化，与 WBS 任务和审批流打通。' },
    { id: 'PRJ-09', code: 'PRJ-09', name: 'HR 自助门户', programId: 'PRG-03', ownerId: 'u01', status: 'in_progress', health: 'green', progress: 81, start: '2026-09-01', end: '2026-12-28', budget: 560000, actual: 452000, taskCount: 0, description: '证明开具、假期查询、入转调离流程与工时入口聚合，年底完成验收移交。' },
    { id: 'PRJ-10', code: 'PRJ-10', name: '运维可观测性', programId: 'PRG-03', ownerId: 'u05', status: 'in_progress', health: 'amber', progress: 44, start: '2026-10-15', end: '2027-02-15', budget: 940000, actual: 431000, taskCount: 0, description: '日志、指标、链路追踪与告警值班体系，覆盖 PM 平台与飞书适配层 SLA。' }
  ];

  /* ---------------- 组织与权限（round15） ----------------
   * 项目集项目经理统一为 PMO（u09 韩观澜），对项目集及子项目拥有
   * 查看 / 编辑 / 修改 / 审批等所有权；子项目 ownerId 即子项目经理（PM）。
   * memberSeed 为项目组成员关系；运行时还会并入任务负责人/参与人。 */
  var PROGRAM_PMO_ID = 'u09';
  programs.forEach(function (pg) { pg.pmId = PROGRAM_PMO_ID; pg.pmName = '韩观澜（PMO）'; });
  var projectMemberSeed = {
    'PRJ-01': ['u02', 'u03', 'u04', 'u06', 'u12'],
    'PRJ-02': ['u03', 'u10', 'u01'],
    'PRJ-03': ['u11', 'u04', 'u05'],
    'PRJ-04': ['u07', 'u04', 'u02'],
    'PRJ-05': ['u06', 'u12'],
    'PRJ-06': ['u02', 'u05'],
    'PRJ-07': ['u03', 'u04'],
    'PRJ-08': ['u04', 'u02'],
    'PRJ-09': ['u01', 'u02'],
    'PRJ-10': ['u05', 'u11']
  };
  projects.forEach(function (p) {
    p.pmId = p.ownerId;
    p.memberIds = (projectMemberSeed[p.id] || []).slice();
  });

  /* round19（PRD 8.8 / COST-004）：项目预算的人工 / 费用拆分与预警阈值。
   * 总预算沿用 projects.budget，此处仅补结构化拆分；threshold 为消耗率预警百分比。 */
  var COST_LABOR_RATIO = {
    'PRJ-01': 0.62, 'PRJ-02': 0.55, 'PRJ-03': 0.50, 'PRJ-04': 0.60, 'PRJ-05': 0.45,
    'PRJ-06': 0.58, 'PRJ-07': 0.52, 'PRJ-08': 0.60, 'PRJ-09': 0.66, 'PRJ-10': 0.60
  };
  var costConfigs = {};
  projects.forEach(function (p) {
    var ratio = COST_LABOR_RATIO[p.id] != null ? COST_LABOR_RATIO[p.id] : 0.6;
    var laborBudget = Math.round(p.budget * ratio / 10000) * 10000;
    costConfigs[p.id] = {
      projectId: p.id,
      laborBudget: laborBudget,
      expenseBudget: p.budget - laborBudget,
      threshold: p.health === 'red' ? 75 : (p.health === 'amber' ? 80 : 85)
    };
  });

  /* ---------------- 法定节假日 / 调休工作日（round15，国务院办公厅口径演示数据） ---------------- */
  var holidays = [
    { date: '2026-01-01', name: '元旦' }, { date: '2026-01-02', name: '元旦' }, { date: '2026-01-03', name: '元旦' },
    { date: '2026-02-15', name: '春节' }, { date: '2026-02-16', name: '春节' }, { date: '2026-02-17', name: '春节' },
    { date: '2026-02-18', name: '春节' }, { date: '2026-02-19', name: '春节' }, { date: '2026-02-20', name: '春节' },
    { date: '2026-02-21', name: '春节' }, { date: '2026-02-22', name: '春节' }, { date: '2026-02-23', name: '春节' },
    { date: '2026-04-04', name: '清明节' }, { date: '2026-04-05', name: '清明节' }, { date: '2026-04-06', name: '清明节' },
    { date: '2026-05-01', name: '劳动节' }, { date: '2026-05-02', name: '劳动节' }, { date: '2026-05-03', name: '劳动节' },
    { date: '2026-05-04', name: '劳动节' }, { date: '2026-05-05', name: '劳动节' },
    { date: '2026-06-19', name: '端午节' }, { date: '2026-06-20', name: '端午节' }, { date: '2026-06-21', name: '端午节' },
    { date: '2026-09-25', name: '中秋节' }, { date: '2026-09-26', name: '中秋节' }, { date: '2026-09-27', name: '中秋节' },
    { date: '2026-10-01', name: '国庆节' }, { date: '2026-10-02', name: '国庆节' }, { date: '2026-10-03', name: '国庆节' },
    { date: '2026-10-04', name: '国庆节' }, { date: '2026-10-05', name: '国庆节' }, { date: '2026-10-06', name: '国庆节' },
    { date: '2026-10-07', name: '国庆节' },
    { date: '2027-01-01', name: '元旦' }, { date: '2027-01-02', name: '元旦' }, { date: '2027-01-03', name: '元旦' },
    { date: '2027-02-06', name: '春节' }, { date: '2027-02-07', name: '春节' }, { date: '2027-02-08', name: '春节' },
    { date: '2027-02-09', name: '春节' }, { date: '2027-02-10', name: '春节' }, { date: '2027-02-11', name: '春节' },
    { date: '2027-02-12', name: '春节' }
  ];
  /* 调休上班的周末 */
  var adjustedWorkdays = { '2026-02-14': true, '2026-02-28': true, '2026-10-10': true };

  /* ---------------- PRJ-01 显式三级任务（29 个，含里程碑/依赖/清单） ---------------- */
  var tasks = [
    { id: 't101', code: 'PRJ01-T-101', projectId: 'PRJ-01', parentId: null, level: 1, wbs: '1', type: 'phase', title: '一、需求与范围确认', status: 'done', priority: 'high', ownerId: 'u01', assigneeIds: ['u12', 'u06'], watcherIds: ['u09'], start: '2026-12-01', due: '2026-12-12', durationDays: 10, progress: 100, estimateHours: 96, spentHours: 104, tags: ['阶段'], description: '完成干系人访谈、需求优先级排序、原型与 PRD 基线评审，冻结客户门户 2.0 一期范围。', dependencies: [], syncStatus: 'synced', feishuTaskGuid: 'fs-task-phase-01' },
    { id: 't102', code: 'PRJ01-T-102', projectId: 'PRJ-01', parentId: 't101', level: 2, wbs: '1.1', type: 'task', title: '干系人访谈与需求调研', status: 'done', priority: 'high', ownerId: 'u12', assigneeIds: ['u01'], watcherIds: [], start: '2026-12-01', due: '2026-12-05', durationDays: 5, progress: 100, estimateHours: 40, spentHours: 42, tags: ['调研', '客户'], description: '访谈客户方信息部、客服主管与 3 家典型大客户，梳理工单、消息与自助服务痛点。', dependencies: [], syncStatus: 'synced', feishuTaskGuid: 'fs-task-102' },
    { id: 't103', code: 'PRJ01-T-103', projectId: 'PRJ-01', parentId: 't102', level: 3, wbs: '1.1.1', type: 'subtask', title: '整理 12 场客户访谈纪要', status: 'done', priority: 'medium', ownerId: 'u12', assigneeIds: [], watcherIds: ['u01'], start: '2026-12-01', due: '2026-12-03', durationDays: 3, progress: 100, estimateHours: 16, spentHours: 18, tags: ['文档'], description: '按「角色—场景—痛点—诉求」结构归档访谈纪要并同步至客户成功空间。', dependencies: [], syncStatus: 'synced' },
    { id: 't104', code: 'PRJ01-T-104', projectId: 'PRJ-01', parentId: 't102', level: 3, wbs: '1.1.2', type: 'subtask', title: '输出需求清单与优先级矩阵', status: 'done', priority: 'high', ownerId: 'u01', assigneeIds: ['u12'], watcherIds: ['u09'], start: '2026-12-04', due: '2026-12-05', durationDays: 2, progress: 100, estimateHours: 12, spentHours: 12, tags: ['需求'], description: '采用 MoSCoW 方法划分 P0/P1/P2，明确一期不做移动端原生工单审批。', dependencies: ['t103'], syncStatus: 'synced' },
    { id: 't105', code: 'PRJ01-T-105', projectId: 'PRJ-01', parentId: 't101', level: 2, wbs: '1.2', type: 'task', title: '产品原型与 PRD 评审', status: 'in_review', priority: 'urgent', ownerId: 'u06', assigneeIds: ['u01', 'u04'], watcherIds: ['u09'], start: '2026-12-06', due: '2026-12-24', durationDays: 14, progress: 92, estimateHours: 56, spentHours: 58, tags: ['评审', '里程碑前置'], description: '完成门户信息架构、首页/工作台/工单详情高保真原型，组织研发、测试与客户联合评审。', dependencies: ['t102'], syncStatus: 'synced', feishuTaskGuid: 'fs-task-aa10d773', feishuEventId: 'fs-cal-ev-105' },
    { id: 't106', code: 'PRJ01-T-106', projectId: 'PRJ-01', parentId: 't105', level: 3, wbs: '1.2.1', type: 'subtask', title: '门户信息架构与首页高保真原型', status: 'done', priority: 'high', ownerId: 'u06', assigneeIds: [], watcherIds: ['u01'], start: '2026-12-06', due: '2026-12-09', durationDays: 4, progress: 100, estimateHours: 24, spentHours: 26, tags: ['设计'], description: '输出首页、工作台、工单列表与详情共 14 个核心页面高保真稿及交互说明。', dependencies: ['t104'], syncStatus: 'synced' },
    { id: 't107', code: 'PRJ01-M-107', projectId: 'PRJ-01', parentId: 't101', level: 2, wbs: '1.3', type: 'milestone', title: '需求基线 v1.2 评审通过', status: 'done', priority: 'urgent', ownerId: 'u01', assigneeIds: [], watcherIds: ['u09'], start: '2026-12-10', due: '2026-12-10', durationDays: 0, progress: 100, estimateHours: 0, spentHours: 2, tags: ['里程碑', '基线'], description: '客户与交付团队签字确认需求基线，后续变更走基线变更审批。', dependencies: ['t105'], syncStatus: 'synced', feishuEventId: 'fs-cal-ms-107' },

    { id: 't108', code: 'PRJ01-T-108', projectId: 'PRJ-01', parentId: null, level: 1, wbs: '2', type: 'phase', title: '二、视觉与交互设计', status: 'in_progress', priority: 'high', ownerId: 'u06', assigneeIds: [], watcherIds: ['u01'], start: '2026-12-08', due: '2026-12-29', durationDays: 16, progress: 72, estimateHours: 88, spentHours: 67, tags: ['阶段', '设计'], description: '定义设计 Token 与组件库，完成核心页面视觉稿、可用性测试与研发设计走查。', dependencies: ['t107'], syncStatus: 'pending' },
    { id: 't109', code: 'PRJ01-T-109', projectId: 'PRJ-01', parentId: 't108', level: 2, wbs: '2.1', type: 'task', title: '设计规范与核心组件库', status: 'in_progress', priority: 'high', ownerId: 'u06', assigneeIds: [], watcherIds: ['u02'], start: '2026-12-08', due: '2026-12-24', durationDays: 13, progress: 80, estimateHours: 44, spentHours: 36, tags: ['设计系统'], description: '色彩、字体、栅格、表单、表格、反馈类组件规范，并同步至前端组件库。', dependencies: ['t106'], syncStatus: 'synced', feishuEventId: 'fs-cal-ev-109' },
    { id: 't110', code: 'PRJ01-T-110', projectId: 'PRJ-01', parentId: 't109', level: 3, wbs: '2.1.1', type: 'subtask', title: '色彩、字体与栅格 Token 定义', status: 'done', priority: 'medium', ownerId: 'u06', assigneeIds: [], watcherIds: [], start: '2026-12-08', due: '2026-12-10', durationDays: 3, progress: 100, estimateHours: 12, spentHours: 11, tags: ['Token'], description: '主色松绿体系、语义色、字号阶与 8px 栅格，输出 JSON Token。', dependencies: [], syncStatus: 'synced' },
    { id: 't111', code: 'PRJ01-T-111', projectId: 'PRJ-01', parentId: 't109', level: 3, wbs: '2.1.2', type: 'subtask', title: '门户核心页面高保真设计稿', status: 'in_progress', priority: 'urgent', ownerId: 'u06', assigneeIds: [], watcherIds: ['u01', 'u02'], start: '2026-12-15', due: '2026-12-24', durationDays: 8, progress: 70, estimateHours: 28, spentHours: 22, tags: ['设计', '今日到期'], description: '工作台、工单列表/详情、消息中心与空状态共 18 个画板，今日完成 v3 评审。', dependencies: ['t110'], syncStatus: 'synced', feishuTaskGuid: 'fs-task-91ac33d0' },
    { id: 't112', code: 'PRJ01-T-112', projectId: 'PRJ-01', parentId: 't108', level: 2, wbs: '2.2', type: 'task', title: '可用性测试与设计走查', status: 'not_started', priority: 'medium', ownerId: 'u04', assigneeIds: ['u06', 'u12'], watcherIds: [], start: '2026-12-26', due: '2026-12-30', durationDays: 5, progress: 0, estimateHours: 32, spentHours: 0, tags: ['可用性'], description: '邀请 5 位客户完成核心任务测试，输出问题清单并组织研发设计走查。', dependencies: ['t111'], syncStatus: 'pending' },

    { id: 't114', code: 'PRJ01-T-114', projectId: 'PRJ-01', parentId: null, level: 1, wbs: '3', type: 'phase', title: '三、前端开发', status: 'in_progress', priority: 'urgent', ownerId: 'u02', assigneeIds: ['u07'], watcherIds: ['u01'], start: '2026-12-15', due: '2027-01-22', durationDays: 29, progress: 45, estimateHours: 320, spentHours: 148, tags: ['阶段', '研发'], description: '完成门户外壳、认证、客户工作台、工单模块与消息中心，配套组件库与前端单测。', dependencies: ['t108'], syncStatus: 'pending' },
    { id: 't115', code: 'PRJ01-T-115', projectId: 'PRJ-01', parentId: 't114', level: 2, wbs: '3.1', type: 'task', title: '门户框架与统一认证接入', status: 'in_progress', priority: 'urgent', ownerId: 'u02', assigneeIds: [], watcherIds: ['u05', 'u10'], start: '2026-12-15', due: '2026-12-26', durationDays: 10, progress: 60, estimateHours: 80, spentHours: 52, tags: ['架构', '认证'], description: '布局外壳、动态路由、按钮级权限、飞书扫码登录与本地账号绑定。', dependencies: ['t107'], syncStatus: 'synced', feishuTaskGuid: 'fs-task-parent-31' },
    { id: 't116', code: 'PRJ01-T-116', projectId: 'PRJ-01', parentId: 't115', level: 3, wbs: '3.1.1', type: 'subtask', title: '布局外壳、路由与按钮级权限', status: 'in_progress', priority: 'urgent', ownerId: 'u02', assigneeIds: ['u04'], watcherIds: ['u01'], start: '2026-12-15', due: '2026-12-23', durationDays: 7, progress: 80, estimateHours: 32, spentHours: 30, tags: ['逾期风险', '权限'], description: '外壳与路由守卫已联调；导出等按钮级权限点位与越权回归待完成，当前已逾期 1 天。', dependencies: [], syncStatus: 'synced', feishuTaskGuid: 'fs-task-7c21a90e',
      checklist: [
        { id: 'ck1161', text: '路由懒加载与登录守卫', done: true },
        { id: 'ck1162', text: '侧边栏菜单按权限渲染', done: true },
        { id: 'ck1163', text: '新增 / 导出 / 删除按钮权限指令', done: false },
        { id: 'ck1164', text: '越权访问重定向与审计埋点', done: false }
      ] },
    { id: 't117', code: 'PRJ01-T-117', projectId: 'PRJ-01', parentId: 't115', level: 3, wbs: '3.1.2', type: 'subtask', title: '飞书扫码登录与本地账号绑定', status: 'in_progress', priority: 'high', ownerId: 'u02', assigneeIds: ['u10'], watcherIds: [], start: '2026-12-18', due: '2026-12-26', durationDays: 7, progress: 40, estimateHours: 28, spentHours: 14, tags: ['飞书', '登录'], description: '对接飞书 OAuth 与免登，未绑定用户走邮箱校验绑定流程，绑定关系写入用户映射。', dependencies: ['t116'], syncStatus: 'synced', feishuTaskGuid: 'fs-task-2bd84f17' },
    { id: 't118', code: 'PRJ01-T-118', projectId: 'PRJ-01', parentId: 't114', level: 2, wbs: '3.2', type: 'task', title: '客户工作台与工单模块', status: 'not_started', priority: 'high', ownerId: 'u02', assigneeIds: [], watcherIds: ['u12'], start: '2026-12-27', due: '2027-01-15', durationDays: 14, progress: 0, estimateHours: 120, spentHours: 0, tags: ['工单'], description: '工单列表筛选、批量操作、详情时间线、SLA 倒计时与流转操作。', dependencies: ['t115'], syncStatus: 'pending' },
    { id: 't119', code: 'PRJ01-T-119', projectId: 'PRJ-01', parentId: 't118', level: 3, wbs: '3.2.1', type: 'subtask', title: '工单列表、筛选与批量操作', status: 'not_started', priority: 'medium', ownerId: 'u02', assigneeIds: [], watcherIds: [], start: '2026-12-27', due: '2027-01-06', durationDays: 9, progress: 0, estimateHours: 48, spentHours: 0, tags: ['列表'], description: '支持状态/优先级/负责人/时间组合筛选、列设置与批量分配、批量改状态。', dependencies: ['t116'], syncStatus: 'pending' },
    { id: 't120', code: 'PRJ01-T-120', projectId: 'PRJ-01', parentId: 't118', level: 3, wbs: '3.2.2', type: 'subtask', title: '工单详情与流转时间线', status: 'not_started', priority: 'high', ownerId: 'u02', assigneeIds: [], watcherIds: ['u04'], start: '2027-01-07', due: '2027-01-15', durationDays: 7, progress: 0, estimateHours: 52, spentHours: 0, tags: ['详情'], description: '工单状态机、处理记录、附件与客户可见时间线，关键节点同步飞书卡片。', dependencies: ['t119'], syncStatus: 'pending' },

    { id: 't122', code: 'PRJ01-T-122', projectId: 'PRJ-01', parentId: null, level: 1, wbs: '4', type: 'phase', title: '四、后端与飞书集成', status: 'in_progress', priority: 'urgent', ownerId: 'u03', assigneeIds: ['u10', 'u11'], watcherIds: ['u05'], start: '2026-12-10', due: '2027-01-25', durationDays: 33, progress: 52, estimateHours: 360, spentHours: 181, tags: ['阶段', '后端'], description: '客户与权限服务、工单 SLA 服务、飞书消息/任务/日历适配及同步可靠性建设。', dependencies: ['t101'], syncStatus: 'pending' },
    { id: 't123', code: 'PRJ01-T-123', projectId: 'PRJ-01', parentId: 't122', level: 2, wbs: '4.1', type: 'task', title: '客户与数据权限服务', status: 'in_progress', priority: 'urgent', ownerId: 'u03', assigneeIds: ['u11'], watcherIds: ['u05'], start: '2026-12-10', due: '2026-12-24', durationDays: 11, progress: 65, estimateHours: 96, spentHours: 64, tags: ['权限', '今日到期'], description: '客户组织架构同步、行级数据权限模型与越权校验，今日联调收尾。', dependencies: ['t104'], syncStatus: 'synced', feishuTaskGuid: 'fs-task-41' },
    { id: 't124', code: 'PRJ01-T-124', projectId: 'PRJ-01', parentId: 't123', level: 3, wbs: '4.1.1', type: 'subtask', title: '客户组织架构同步接口', status: 'done', priority: 'high', ownerId: 'u11', assigneeIds: [], watcherIds: [], start: '2026-12-10', due: '2026-12-15', durationDays: 4, progress: 100, estimateHours: 32, spentHours: 30, tags: ['接口', '同步'], description: '定时拉取客户组织与联系人，支持增量同步与失败告警。', dependencies: [], syncStatus: 'synced' },
    { id: 't125', code: 'PRJ01-T-125', projectId: 'PRJ-01', parentId: 't123', level: 3, wbs: '4.1.2', type: 'subtask', title: '行级数据权限与越权校验', status: 'in_progress', priority: 'urgent', ownerId: 'u03', assigneeIds: ['u04'], watcherIds: ['u01', 'u05'], start: '2026-12-16', due: '2026-12-22', durationDays: 5, progress: 75, estimateHours: 40, spentHours: 38, tags: ['逾期', '安全'], description: '受客户主数据字段冻结阻塞，联调延期；飞书任务因负责人 open_id 映射异常同步失败。', dependencies: ['t124'], syncStatus: 'failed', feishuTaskGuid: 'fs-task-5e77b204',
      checklist: [
        { id: 'ck1251', text: '数据范围模型与 SQL 拦截', done: true },
        { id: 'ck1252', text: '越权单元测试覆盖 24 个接口', done: true },
        { id: 'ck1253', text: '客户主数据联调与回归', done: false }
      ] },
    { id: 't126', code: 'PRJ01-T-126', projectId: 'PRJ-01', parentId: 't122', level: 2, wbs: '4.2', type: 'task', title: '工单与 SLA 计时服务', status: 'not_started', priority: 'high', ownerId: 'u03', assigneeIds: [], watcherIds: ['u04'], start: '2026-12-28', due: '2027-01-18', durationDays: 16, progress: 0, estimateHours: 110, spentHours: 0, tags: ['SLA'], description: '工单状态机、SLA 计时、超时升级与节假日日历。', dependencies: ['t123'], syncStatus: 'pending' },
    { id: 't127', code: 'PRJ01-T-127', projectId: 'PRJ-01', parentId: 't122', level: 2, wbs: '4.3', type: 'task', title: '飞书消息与日历适配', status: 'in_progress', priority: 'high', ownerId: 'u10', assigneeIds: [], watcherIds: ['u01'], start: '2026-12-15', due: '2026-12-31', durationDays: 13, progress: 55, estimateHours: 88, spentHours: 47, tags: ['飞书', '集成'], description: '任务分配卡片、到期/逾期提醒、PM 日程单向同步飞书日历，具备验签幂等与重试。', dependencies: ['t122'], syncStatus: 'synced', feishuTaskGuid: 'fs-task-43' },
    { id: 't128', code: 'PRJ01-T-128', projectId: 'PRJ-01', parentId: 't127', level: 3, wbs: '4.3.1', type: 'subtask', title: '任务分配交互卡片消息', status: 'in_progress', priority: 'high', ownerId: 'u10', assigneeIds: [], watcherIds: [], start: '2026-12-15', due: '2026-12-25', durationDays: 9, progress: 70, estimateHours: 36, spentHours: 26, tags: ['飞书卡片', '本周到期'], description: '卡片含任务、项目、截止日期、优先级与深链；L3 阶段开放开始/完成/延期回写。', dependencies: [], syncStatus: 'synced', feishuTaskGuid: 'fs-task-6f02c8a1',
      checklist: [
        { id: 'ck1281', text: '卡片模板与业务字段', done: true },
        { id: 'ck1282', text: '深链签名与跳转鉴权', done: true },
        { id: 'ck1283', text: '限频合并与失败重试告警', done: false }
      ] },

    { id: 't130', code: 'PRJ01-T-130', projectId: 'PRJ-01', parentId: null, level: 1, wbs: '5', type: 'phase', title: '五、测试、UAT 与上线', status: 'not_started', priority: 'high', ownerId: 'u04', assigneeIds: ['u01', 'u12'], watcherIds: ['u09'], start: '2027-01-18', due: '2027-02-05', durationDays: 14, progress: 0, estimateHours: 160, spentHours: 0, tags: ['阶段', '上线'], description: '集成测试、性能压测、客户 UAT、灰度发布与正式上线复盘。', dependencies: ['t114', 't122'], syncStatus: 'pending' },
    { id: 't131', code: 'PRJ01-T-131', projectId: 'PRJ-01', parentId: 't130', level: 2, wbs: '5.1', type: 'task', title: '集成测试与性能压测', status: 'not_started', priority: 'high', ownerId: 'u04', assigneeIds: ['u02', 'u03'], watcherIds: [], start: '2027-01-18', due: '2027-01-27', durationDays: 8, progress: 0, estimateHours: 80, spentHours: 0, tags: ['测试', '压测'], description: '覆盖权限、工单、飞书同步链路；核心接口 P95 低于 500ms，支持 200 并发。', dependencies: ['t118', 't126'], syncStatus: 'pending' },
    { id: 't132', code: 'PRJ01-T-132', projectId: 'PRJ-01', parentId: 't130', level: 2, wbs: '5.2', type: 'task', title: '客户 UAT 与灰度发布', status: 'not_started', priority: 'urgent', ownerId: 'u01', assigneeIds: ['u12', 'u04'], watcherIds: ['u09'], start: '2027-01-28', due: '2027-02-04', durationDays: 6, progress: 0, estimateHours: 56, spentHours: 0, tags: ['UAT', '灰度'], description: '邀请 3 家客户参与 UAT，按 10%→50%→100% 灰度发布并保留回滚预案。', dependencies: ['t131'], syncStatus: 'pending' },
    { id: 't133', code: 'PRJ01-M-133', projectId: 'PRJ-01', parentId: 't130', level: 2, wbs: '5.3', type: 'milestone', title: '客户门户 2.0 正式上线', status: 'not_started', priority: 'urgent', ownerId: 'u01', assigneeIds: [], watcherIds: ['u09'], start: '2027-02-05', due: '2027-02-05', durationDays: 0, progress: 0, estimateHours: 0, spentHours: 0, tags: ['里程碑', '上线'], description: '正式全量上线，同步举办客户线上发布说明会。', dependencies: ['t132'], syncStatus: 'pending' }
  ];

  /* ---------------- 其余 9 个项目确定性生成（每项目 8 个 → 72，合计 102，落在 90–110 区间） ---------------- */
  // 每项：[B1状态,B1进度,B1截止offset, B1a状态,B1a进度,B1a截止offset, B2状态,B2进度,B2截止offset, 技术/开发/后端 owner]
  var GEN_CFG = {
    'PRJ-02': { pre: 't02', tech: 'u05', dev: 'u03', qa: 'u10', b1: ['in_progress', 55, 2], b1a: ['in_progress', 70, -4], b2: ['in_progress', 40, 8], ms: 27 },
    'PRJ-03': { pre: 't03', tech: 'u05', dev: 'u11', qa: 'u04', b1: ['in_progress', 45, 5], b1a: ['in_progress', 50, 0], b2: ['not_started', 0, 12], ms: 52 },
    'PRJ-04': { pre: 't04', tech: 'u05', dev: 'u07', qa: 'u04', b1: ['in_progress', 65, 1], b1a: ['done', 100, -6], b2: ['in_progress', 30, 9], ms: 66 },
    'PRJ-05': { pre: 't05', tech: 'u06', dev: 'u06', qa: 'u04', b1: ['done', 100, -2], b1a: ['done', 100, -7], b2: ['in_review', 90, 3], ms: 6 },
    'PRJ-06': { pre: 't06', tech: 'u05', dev: 'u02', qa: 'u04', b1: ['in_progress', 30, 6], b1a: ['not_started', 0, 3], b2: ['not_started', 0, 15], ms: 38 },
    'PRJ-07': { pre: 't07', tech: 'u05', dev: 'u03', qa: 'u04', b1: ['in_progress', 35, 5], b1a: ['in_progress', 40, 1], b2: ['in_progress', 25, -3], ms: 84 },
    'PRJ-08': { pre: 't08', tech: 'u04', dev: 'u04', qa: 'u04', b1: ['in_progress', 70, 2], b1a: ['done', 100, -4], b2: ['in_review', 90, 1], ms: 22 },
    'PRJ-09': { pre: 't09', tech: 'u01', dev: 'u02', qa: 'u04', b1: ['done', 100, -3], b1a: ['done', 100, -8], b2: ['in_progress', 85, 0], ms: 4 },
    'PRJ-10': { pre: 't10', tech: 'u05', dev: 'u11', qa: 'u04', b1: ['in_progress', 50, 3], b1a: ['in_progress', 55, 2], b2: ['not_started', 0, 14], ms: 40 }
  };

  function pushGen(pid, proj) {
    var c = GEN_CFG[pid], pre = c.pre;
    function mk(seq, wbs, level, type, title, parentId, status, pri, owner, startOff, dueOff, dur, prog, est, spent, desc, deps, extra) {
      var t = {
        id: pre + seq, code: pid + '-T-' + (200 + parseInt(seq, 10)), projectId: pid, parentId: parentId,
        level: level, wbs: wbs, type: type, title: title, status: status, priority: pri,
        ownerId: owner, assigneeIds: [], watcherIds: [], start: D(startOff), due: D(dueOff),
        durationDays: dur, progress: prog, estimateHours: est, spentHours: spent,
        tags: extra && extra.tags ? extra.tags : [], description: desc,
        dependencies: deps || [], syncStatus: extra && extra.sync ? extra.sync : (type === 'milestone' ? 'pending' : 'synced')
      };
      if (extra && extra.guid) t.feishuTaskGuid = extra.guid;
      tasks.push(t);
      return t;
    }
    mk('01', '1', 1, 'phase', '一、项目启动与方案设计', null, 'done', 'high', proj.ownerId, -30, -12, 14, 100, 80, 86, '完成立项、干系人沟通、需求调研与总体技术方案评审。', []);
    mk('02', '1.1', 2, 'task', '需求调研与总体方案评审', pre + '01', 'done', 'high', c.tech, -28, -14, 11, 100, 56, 60, '输出需求规格、总体架构、里程碑计划与风险清单并通过评审。', [pre + '01']);
    mk('03', '2', 1, 'phase', '二、核心研发与系统集成', null, 'in_progress', 'urgent', proj.ownerId, -18, 12, 26, Math.round((c.b1[1] + c.b2[1]) / 2), 240, Math.round(240 * 0.46), '核心模块迭代开发、前后端联调、外部系统集成与数据迁移。', [pre + '02']);
    mk('04', '2.1', 2, 'task', '核心业务模块开发', pre + '03', c.b1[0], 'high', c.dev, -16, c.b1[2], 18, c.b1[1], 120, Math.round(120 * c.b1[1] / 100), '按迭代完成核心领域模型、接口与页面开发，每日构建与代码评审。', [pre + '02']);
    mk('05', '2.1.1', 3, 'subtask', '单元测试与前后端联调', pre + '04', c.b1a[0], c.b1a[0] === 'done' ? 'medium' : 'urgent', c.qa, -9, c.b1a[2], 9, c.b1a[1], 48, Math.round(48 * c.b1a[1] / 100), '补齐核心链路单元测试与接口联调，沉淀缺陷清单并每日同步。', [pre + '04']);
    mk('06', '2.2', 2, 'task', '外部系统集成与历史数据迁移', pre + '03', c.b2[0], c.b2[0] === 'in_progress' && c.b2[2] < 0 ? 'urgent' : 'medium', c.dev, -6, c.b2[2], 14, c.b2[1], 88, Math.round(88 * c.b2[1] / 100), '完成与飞书、客户主数据或供应链系统的对接，以及历史数据清洗迁移与核对。', [pre + '04'], { sync: pid === 'PRJ-07' ? 'failed' : 'synced', guid: pid === 'PRJ-07' ? 'fs-task-supply-06' : undefined });
    mk('07', '3', 1, 'phase', '三、测试验收与正式上线', null, 'not_started', 'high', 'u04', 14, 30, 13, 0, 120, 0, '系统测试、性能与安全校验、业务 UAT、灰度发布与运维移交。', [pre + '06']);
    mk('08', '3.1', 2, 'milestone', proj.name + ' · 版本交付里程碑', pre + '07', 'not_started', 'urgent', proj.ownerId, c.ms, c.ms, 0, 0, 0, 0, '完成 UAT 与灰度后正式交付，同步飞书日历里程碑与项目集周报。', [pre + '07'], { tags: ['里程碑', '交付'] });
  }

  projects.forEach(function (p) { if (p.id !== 'PRJ-01') pushGen(p.id, p); });

  // 回填项目任务数（保证一致）
  projects.forEach(function (p) {
    p.taskCount = tasks.filter(function (t) { return t.projectId === p.id; }).length;
  });

  /* ---------------- 任务评论（按 taskId 聚合） ---------------- */
  var comments = {
    t116: [
      { id: 'cm1', userId: 'u02', time: '2026-12-23 17:20', text: '外壳和路由守卫已经联调完，按钮级权限还差「导出」两个点位，预计明天上午收尾。' },
      { id: 'cm2', userId: 'u01', time: '2026-12-23 18:02', text: '注意导出权限要和数据范围一起校验，不要只在前端隐藏按钮。' },
      { id: 'cm3', userId: 'u04', time: '2026-12-24 09:15', text: '越权测试用例我已补到检查清单，开发完成后我立即回归。' }
    ],
    t111: [
      { id: 'cm4', userId: 'u06', time: '2026-12-24 10:05', text: '首页和工单详情高保真已更新到 v3，下午设计走查后输出标注与切图。' }
    ],
    t125: [
      { id: 'cm5', userId: 'u03', time: '2026-12-23 16:40', text: '客户主数据接口字段还没冻结，行级权限联调被阻塞，已同步提交延期申请 APR-2026-026。' },
      { id: 'cm6', userId: 'u10', time: '2026-12-23 18:25', text: '飞书任务同步失败是因为我的 open_id 映射在重试时取到了空值，已在同步日志中定位，今天修复。' }
    ]
  };

  /* ---------------- 工时单（u01 · 2026-12-21 ~ 12-27 草稿） ---------------- */
  var timesheets = [
    {
      id: 'TS-2026W52-U01', userId: 'u01', weekStart: '2026-12-21', weekEnd: '2026-12-27',
      status: 'draft', submittedAt: null, approverId: 'u09',
      entries: [
        { id: 'te1', taskId: 't116', projectId: 'PRJ-01', activityType: '研发管理', hoursByDay: [4, 3.5, 4, 2.5, 0, 0, 0] },
        { id: 'te2', taskId: 't117', projectId: 'PRJ-01', activityType: '方案评审', hoursByDay: [2.5, 4, 3, 3, 0, 0, 0] },
        { id: 'te3', taskId: 't115', projectId: 'PRJ-01', activityType: '技术沟通', hoursByDay: [1, 1, 1.5, 1, 0, 0, 0] },
        { id: 'te4', taskId: 't105', projectId: 'PRJ-01', activityType: '验收准备', hoursByDay: [2, 1.5, 1, 0.5, 0, 0, 0] },
        { id: 'te5', taskId: 't0906', projectId: 'PRJ-09', activityType: '项目验收', hoursByDay: [1, 2, 1.5, 2, 0, 0, 0] },
        { id: 'te6', taskId: 't0804', projectId: 'PRJ-08', activityType: '质量评审', hoursByDay: [0.5, 1, 1, 1.5, 0, 0, 0] }
      ]
    },

    /* round19：12.07–12.13 已审批工时单，作为实际人工成本归集来源（与审批单 a13/a07/a15/a16 对应） */
    {
      id: 'TS-2026W50-U01', userId: 'u01', weekStart: '2026-12-07', weekEnd: '2026-12-13',
      status: 'approved', submittedAt: '2026-12-14 08:50', approverId: 'u09', handledAt: '2026-12-14 19:05', approvalId: 'a13',
      entries: [
        { id: 'w50u01e1', taskId: 't116', projectId: 'PRJ-01', activityType: '研发管理', hoursByDay: [4, 4, 3.5, 3, 3, 0, 0] },
        { id: 'w50u01e2', taskId: 't117', projectId: 'PRJ-01', activityType: '方案评审', hoursByDay: [2, 3, 3, 2.5, 2, 0, 0] },
        { id: 'w50u01e3', taskId: 't115', projectId: 'PRJ-01', activityType: '技术沟通', hoursByDay: [1, 1, 1, 1, 1, 0, 0] },
        { id: 'w50u01e4', taskId: 't0906', projectId: 'PRJ-09', activityType: '项目验收', hoursByDay: [2, 2, 1.5, 2, 1.5, 0, 0] }
      ]
    },
    {
      id: 'TS-2026W50-U06', userId: 'u06', weekStart: '2026-12-07', weekEnd: '2026-12-13',
      status: 'approved', submittedAt: '2026-12-14 09:30', approverId: 'u01', handledAt: '2026-12-15 11:20', approvalId: 'a07',
      entries: [
        { id: 'w50u06e1', taskId: 't0502', projectId: 'PRJ-05', activityType: '视觉设计', hoursByDay: [4, 4, 3.5, 3, 3, 0, 0] },
        { id: 'w50u06e2', taskId: 't0503', projectId: 'PRJ-05', activityType: '页面设计', hoursByDay: [3, 3, 3, 2.5, 2, 0, 0] },
        { id: 'w50u06e3', taskId: 't111', projectId: 'PRJ-01', activityType: '设计走查', hoursByDay: [2, 2, 2, 2, 2, 0, 0] }
      ]
    },
    {
      id: 'TS-2026W50-U02', userId: 'u02', weekStart: '2026-12-07', weekEnd: '2026-12-13',
      status: 'approved', submittedAt: '2026-12-14 09:10', approverId: 'u01', handledAt: '2026-12-14 18:20', approvalId: 'a15',
      entries: [
        { id: 'w50u02e1', taskId: 't0601', projectId: 'PRJ-06', activityType: 'PoC 前端开发', hoursByDay: [4, 4, 4, 4, 3, 0, 0] },
        { id: 'w50u02e2', taskId: 't116', projectId: 'PRJ-01', activityType: '门户联调', hoursByDay: [3, 3, 3, 3, 2, 0, 0] },
        { id: 'w50u02e3', taskId: 't0804', projectId: 'PRJ-08', activityType: '质量评审', hoursByDay: [1, 1, 1, 1, 1, 0, 0] }
      ]
    },
    {
      id: 'TS-2026W50-U03', userId: 'u03', weekStart: '2026-12-07', weekEnd: '2026-12-13',
      status: 'approved', submittedAt: '2026-12-14 09:40', approverId: 'u01', handledAt: '2026-12-15 10:02', approvalId: 'a16',
      entries: [
        { id: 'w50u03e1', taskId: 't0703', projectId: 'PRJ-07', activityType: '供应商接口联调', hoursByDay: [4, 4, 4, 4, 3, 0, 0] },
        { id: 'w50u03e2', taskId: 't125', projectId: 'PRJ-01', activityType: '行级权限开发', hoursByDay: [4, 4, 3.5, 3.5, 3, 0, 0] },
        { id: 'w50u03e3', taskId: 't0205', projectId: 'PRJ-02', activityType: '适配层支持', hoursByDay: [1, 1, 1, 1, 1, 0, 0] }
      ]
    }
  ];

  /* ---------------- 审批（6 待办 + 4 已处理 + 3 我发起） ---------------- */
  var approvals = [
    { id: 'a01', code: 'APR-2026-024', type: 'timesheet', title: '林晚晴的周工时单（12.14–12.20）', applicantId: 'u02', approverId: 'u01', summary: '5 个任务 · 前端开发与联调 · 合计 42.5 小时，其中加班 3.5 小时', hours: 42.5, amount: null, status: 'pending', submittedAt: '2026-12-21 09:22', sla: '剩余 4 小时', slaLevel: 'urgent', relatedTaskId: 't115', comment: '', urgeCount: 2, lastUrgeAt: '2026-12-24 08:40' },
    { id: 'a02', code: 'APR-2026-025', type: 'expense', title: '苏雨时 · 客户现场差旅费报销', applicantId: 'u08', approverId: 'u01', summary: '上海客户门户需求调研：高铁往返、住宿 3 晚及市内交通，附发票 12 张', hours: null, amount: 3280.5, status: 'pending', submittedAt: '2026-12-22 11:08', sla: '剩余 1 天', slaLevel: 'soon', comment: '' },
    { id: 'a03', code: 'APR-2026-026', type: 'delay', title: '周牧野 · 数据权限服务延期申请', applicantId: 'u03', approverId: 'u01', summary: '行级权限联调依赖客户主数据接口字段冻结，申请完成日期由 12-22 延至 12-26，已同步风险', hours: null, amount: null, status: 'pending', submittedAt: '2026-12-23 17:52', sla: '剩余 6 小时', slaLevel: 'urgent', relatedTaskId: 't125', impact: '影响 4.1 收尾，不影响 1 月集成测试', comment: '', urgeCount: 1, lastUrgeAt: '2026-12-23 19:02' },
    { id: 'a04', code: 'APR-2026-027', type: 'completion', title: '沈知微 · 门户原型与需求基线验收', applicantId: 'u04', approverId: 'u01', summary: '需求基线 v1.2、18 个高保真画板与交互说明已完成，测试侧评审通过，申请验收', hours: null, amount: null, status: 'pending', submittedAt: '2026-12-24 09:05', sla: '剩余 2 天', slaLevel: 'normal', relatedTaskId: 't105', comment: '' },
    { id: 'a05', code: 'APR-2026-028', type: 'baseline', title: '顾云舟 · 移动端 3.0 范围基线变更', applicantId: 'u05', approverId: 'u01', summary: '新增飞书工作台卡片与扫码绑定适配，增加 6 人日，预算影响 +¥42,000，进度顺延 4 天', hours: 48, amount: 42000, status: 'pending', submittedAt: '2026-12-24 10:41', sla: '剩余 2 天', slaLevel: 'normal', relatedProjectId: 'PRJ-04', comment: '' },
    { id: 'a06', code: 'APR-2026-029', type: 'timesheet', title: '陈既白的加班工时单（12.14–12.20）', applicantId: 'u07', approverId: 'u01', summary: '移动端联调与缺陷修复 · 合计 46 小时，含周末加班 8 小时', hours: 46, amount: null, status: 'pending', submittedAt: '2026-12-21 10:15', sla: '剩余 3 小时', slaLevel: 'urgent', relatedTaskId: 't0404', comment: '' },

    { id: 'a07', code: 'APR-2026-021', type: 'timesheet', title: '许清和的周工时单（12.07–12.13）', applicantId: 'u06', approverId: 'u01', summary: '设计系统 Token 与门户高保真设计 · 合计 41 小时', hours: 41, amount: null, status: 'approved', submittedAt: '2026-12-14 09:30', sla: '已处理', slaLevel: 'normal', comment: '设计稿产出质量高，同意。', handledAt: '2026-12-15 11:20' },
    { id: 'a08', code: 'APR-2026-022', type: 'expense', title: '韩观澜 · 外部实施伙伴工作坊费用', applicantId: 'u09', approverId: 'u01', summary: 'PoC 实施伙伴架构工作坊 2 天费用，缺少比价材料', hours: null, amount: 12600, status: 'rejected', submittedAt: '2026-12-16 15:40', sla: '已处理', slaLevel: 'normal', comment: '请补充三家比价、合同编号与签到记录后重新提交。', handledAt: '2026-12-17 09:52' },
    { id: 'a09', code: 'APR-2026-020', type: 'completion', title: '陆则明 · 客户主数据同步任务验收', applicantId: 'u11', approverId: 'u01', summary: '增量同步管道上线，连续 7 天无故障，数据一致率 99.95%', hours: null, amount: null, status: 'approved', submittedAt: '2026-12-18 14:02', sla: '已处理', slaLevel: 'normal', relatedTaskId: 't0302', comment: '验收数据充分，同意结项。', handledAt: '2026-12-19 10:11' },
    { id: 'a10', code: 'APR-2026-019', type: 'delay', title: '江疏影 · 客户培训材料交付延期', applicantId: 'u12', approverId: 'u01', summary: '客户方案例素材提供延迟，培训手册延至 12-23 交付', hours: null, amount: null, status: 'approved', submittedAt: '2026-12-19 16:20', sla: '已处理', slaLevel: 'normal', comment: '已知会客户对接人，同意调整。', handledAt: '2026-12-20 09:00' },

    { id: 'a11', code: 'APR-2026-018', type: 'expense', title: '严知行 · 飞书 PoC 认证测试费用', applicantId: 'u01', approverId: 'u09', summary: '飞书企业自建应用认证、测试租户与短信测试物料费用', hours: null, amount: 1980, status: 'pending', submittedAt: '2026-12-22 13:26', sla: '等待韩观澜审批', slaLevel: 'soon', comment: '' },
    { id: 'a12', code: 'APR-2026-015', type: 'baseline', title: '严知行 · 客户门户一期范围微调', applicantId: 'u01', approverId: 'u09', summary: '经客户确认，消息中心与偏好设置移至二期，一期聚焦工单与工作台', hours: null, amount: null, status: 'approved', submittedAt: '2026-12-12 10:00', sla: '已通过', slaLevel: 'normal', comment: '同意范围调整，基线已更新至 v1.2。', handledAt: '2026-12-13 17:30' },
    { id: 'a13', code: 'APR-2026-014', type: 'timesheet', title: '严知行的周工时单（12.07–12.13）', applicantId: 'u01', approverId: 'u09', summary: '项目计划、评审与客户沟通 · 合计 44 小时', hours: 44, amount: null, status: 'approved', submittedAt: '2026-12-14 08:50', sla: '已通过', slaLevel: 'normal', comment: '同意。', handledAt: '2026-12-14 19:05' },

    /* round15：子项目经理发起的项目关键信息变更，需项目集 PMO 审批通过后生效 */
    { id: 'a14', code: 'APR-2026-030', type: 'project_change', title: '严知行 · HR 自助门户上线日期变更申请', applicantId: 'u01', approverId: 'u09', summary: '因验收与等保测评排期，申请将 PRJ-09 计划完成日期由 2026-12-28 调整为 2027-01-08，预算不变', hours: null, amount: null, status: 'pending', submittedAt: '2026-12-25 16:40', sla: '等待韩观澜（PMO）审批', slaLevel: 'soon', relatedProjectId: 'PRJ-09', payload: { projectId: 'PRJ-09', patch: { end: '2027-01-08' }, reason: '验收与等保测评排期', fields: [{ label: '计划完成日期', from: '2026-12-28', to: '2027-01-08' }] }, comment: '' }

    /* round19：与 W50 已批工时单 / 费用台账联动的审批记录 */
    ,{ id: 'a15', code: 'APR-2026-031', type: 'timesheet', title: '林晚晴的周工时单（12.07–12.13）', applicantId: 'u02', approverId: 'u01', summary: 'PoC 前端、门户联调与质量评审 · 合计 38 小时', hours: 38, amount: null, status: 'approved', submittedAt: '2026-12-14 09:10', sla: '已处理', slaLevel: 'normal', comment: '联调投入清晰，同意。', handledAt: '2026-12-14 18:20' }
    ,{ id: 'a16', code: 'APR-2026-032', type: 'timesheet', title: '周牧野的周工时单（12.07–12.13）', applicantId: 'u03', approverId: 'u01', summary: '供应商联调、行级权限与适配层支持 · 合计 42 小时', hours: 42, amount: null, status: 'approved', submittedAt: '2026-12-14 09:40', sla: '已处理', slaLevel: 'normal', comment: '同意。', handledAt: '2026-12-15 10:02' }
    ,{ id: 'a17', code: 'APR-2026-033', type: 'expense', title: '陆则明 · 生产数据库扩容采购', applicantId: 'u11', approverId: 'u09', summary: '数据中台生产库临时扩容包，附云厂商报价单 1 份', hours: null, amount: 23600, status: 'pending', submittedAt: '2026-12-23 18:05', sla: '剩余 1 天', slaLevel: 'soon', comment: '' }
  ];

  /* ---------------- round21（APR-002 / APR-005）审批路由规则 ----------------
   * nodes[].mode：single 单人审批 / any 或签（任一人同意即可）/ all 会签（全部同意）
   * condition.field：amount 金额 / hours 工时 / delayDays 延期天数 / always 无条件 */
  var approvalRules = [
    { id: 'rule-exp-large', code: 'R-EXP-01', name: '大额费用加财务会签', types: ['expense'], enabled: true, priority: 10,
      condition: { field: 'amount', op: '>=', value: 10000, label: '单笔金额 ≥ ¥10,000' },
      nodes: [
        { name: '直属负责人 / 项目经理', approverIds: ['u01'], mode: 'single' },
        { name: '财务会签', approverIds: ['u08'], mode: 'all' }
      ],
      description: '费用报销金额达到 1 万元时，直属负责人审批后追加成本会计会签，通过后才写入费用台账。' },
    { id: 'rule-exp-normal', code: 'R-EXP-02', name: '常规费用单人审批', types: ['expense'], enabled: true, priority: 20,
      condition: { field: 'amount', op: '<', value: 10000, label: '单笔金额 < ¥10,000' },
      nodes: [ { name: '直属负责人 / 项目经理', approverIds: ['u01'], mode: 'single' } ],
      description: '常规差旅、物料与服务费由直属负责人单人审批。' },
    { id: 'rule-ts-overtime', code: 'R-TS-01', name: '超时工时与加班抽审', types: ['timesheet'], enabled: true, priority: 10,
      condition: { field: 'hours', op: '>', value: 40, label: '周工时 > 40h（含加班）' },
      nodes: [
        { name: '项目经理', approverIds: ['u01'], mode: 'single' },
        { name: 'PMO 加班合规抽审', approverIds: ['u09'], mode: 'any' }
      ],
      description: '周工时超过 40 小时或含周末 / 节假日加班时，PM 审批后由 PMO 或签抽审。' },
    { id: 'rule-change-cab', code: 'R-CHG-01', name: '基线与项目变更联合评审', types: ['baseline', 'project_change'], enabled: true, priority: 10,
      condition: { field: 'always', op: '', value: null, label: '所有基线 / 项目关键变更' },
      nodes: [
        { name: '项目集 PMO', approverIds: ['u09'], mode: 'single' },
        { name: '变更委员会会签', approverIds: ['u09', 'u10'], mode: 'all' }
      ],
      description: '范围、基线、上线日期与预算等关键变更，需 PMO 与变更委员会会签通过后才落到项目数据。' },
    { id: 'rule-delay', code: 'R-DLY-01', name: '延期分级审批', types: ['delay'], enabled: true, priority: 20,
      condition: { field: 'delayDays', op: '>', value: 3, label: '延期 > 3 天升级 PMO' },
      nodes: [
        { name: '项目经理', approverIds: ['u01'], mode: 'single' },
        { name: '项目集 PMO（超 3 天）', approverIds: ['u09'], mode: 'single' }
      ],
      description: '3 天以内延期由 PM 审批；超过 3 天自动升级项目集 PMO 复核。' },
    { id: 'rule-completion', code: 'R-ACP-01', name: '任务验收单人确认', types: ['completion'], enabled: true, priority: 30,
      condition: { field: 'always', op: '', value: null, label: '所有任务 / 里程碑验收' },
      nodes: [ { name: '项目经理 / 验收人', approverIds: ['u01'], mode: 'single' } ],
      description: '交付物与验收标准核对通过后，由项目经理单人确认结项。' }
  ];

  /* ---------------- round21（APR-006）审批委托 / 代理 ----------------
   * 有效期覆盖应用数据日期 DB.meta.today（2026-12-24）的为生效中；处理记录写入 actedBy / delegatedFrom。 */
  var delegations = [
    { id: 'dg01', delegatorId: 'u01', delegateId: 'u09', startDate: '2026-12-20', endDate: '2026-12-31', reason: '年末客户现场支持与调休，团队审批交由韩观澜代理', status: 'active', createdAt: '2026-12-19 17:40' },
    { id: 'dg02', delegatorId: 'u08', delegateId: 'u10', startDate: '2026-11-10', endDate: '2026-11-20', reason: '参加集团财务共享系统培训，费用审批委托叶听澜处理', status: 'expired', createdAt: '2026-11-07 10:12' },
    { id: 'dg03', delegatorId: 'u09', delegateId: 'u08', startDate: '2026-12-24', endDate: '2026-12-31', reason: '年末项目复盘与预算冻结期间，本人名下费用与项目变更审批委托成本会计苏雨时协同处理', status: 'active', createdAt: '2026-12-23 16:20' }
  ];

  /* ---------------- 费率（10 条） ---------------- */
  var rates = [
    { id: 'r01', targetType: 'user', targetId: 'u01', name: '严知行', roleName: '项目经理', hourlyRate: 285, currency: 'CNY', effectiveFrom: '2026-01-01', effectiveTo: '2026-12-31' },
    { id: 'r02', targetType: 'user', targetId: 'u02', name: '林晚晴', roleName: '前端工程师', hourlyRate: 195, currency: 'CNY', effectiveFrom: '2026-01-01', effectiveTo: '2026-12-31' },
    { id: 'r03', targetType: 'user', targetId: 'u03', name: '周牧野', roleName: '后端工程师', hourlyRate: 205, currency: 'CNY', effectiveFrom: '2026-04-01', effectiveTo: '2027-03-31' },
    { id: 'r04', targetType: 'user', targetId: 'u04', name: '沈知微', roleName: '测试工程师', hourlyRate: 165, currency: 'CNY', effectiveFrom: '2026-01-01', effectiveTo: '2026-12-31' },
    { id: 'r05', targetType: 'user', targetId: 'u05', name: '顾云舟', roleName: '系统架构师', hourlyRate: 320, currency: 'CNY', effectiveFrom: '2026-07-01', effectiveTo: '2027-06-30' },
    { id: 'r06', targetType: 'user', targetId: 'u06', name: '许清和', roleName: 'UI/UX 设计师', hourlyRate: 175, currency: 'CNY', effectiveFrom: '2026-01-01', effectiveTo: '2026-12-31' },
    { id: 'r07', targetType: 'user', targetId: 'u07', name: '陈既白', roleName: '移动端工程师', hourlyRate: 200, currency: 'CNY', effectiveFrom: '2026-04-01', effectiveTo: '2027-03-31' },
    { id: 'r08', targetType: 'user', targetId: 'u11', name: '陆则明', roleName: '数据工程师', hourlyRate: 210, currency: 'CNY', effectiveFrom: '2026-07-01', effectiveTo: '2027-06-30' },
    { id: 'r09', targetType: 'user', targetId: 'u10', name: '叶听澜', roleName: '飞书管理员', hourlyRate: 240, currency: 'CNY', effectiveFrom: '2026-10-01', effectiveTo: '2027-09-30' },
    { id: 'r10', targetType: 'role', targetId: 'role-finance', name: '成本会计（角色费率）', roleName: '财务部', hourlyRate: 180, currency: 'CNY', effectiveFrom: '2026-01-01', effectiveTo: '2026-12-31' }
  ];

  /* ---------------- 费用台账（round19 · PRD COST-005） ----------------
   * pending 记录通过 approvalId 与 approvals 中 type=expense 单据一一对应，
   * 审批通过后由 API.decideApproval 回写为 approved 并入账；
   * approved/rejected 为已处理历史费用，直接留痕。 */
  var expenses = [
    { id: 'e01', code: 'EXP-2026-018', type: 'travel', projectId: 'PRJ-01', taskId: 't115', date: '2026-12-22', title: '客户现场差旅费报销（上海需求调研）', applicantId: 'u08', amount: 3280.5, status: 'pending', approvalId: 'a02', approverId: 'u01', handledAt: null, invoiceCount: 12, note: '高铁往返、住宿 3 晚及市内交通' },
    { id: 'e02', code: 'EXP-2026-017', type: 'outsource', projectId: 'PRJ-02', taskId: 't0203', date: '2026-12-16', title: '外部实施伙伴架构工作坊费用', applicantId: 'u09', amount: 12600, status: 'rejected', approvalId: 'a08', approverId: 'u01', handledAt: '2026-12-17 09:52', invoiceCount: 2, note: '缺少三家比价材料，驳回后待重新提交' },
    { id: 'e03', code: 'EXP-2026-016', type: 'service', projectId: 'PRJ-02', taskId: 't0201', date: '2026-12-22', title: '飞书 PoC 企业认证与测试租户费用', applicantId: 'u01', amount: 1980, status: 'pending', approvalId: 'a11', approverId: 'u09', handledAt: null, invoiceCount: 3, note: '企业自建应用认证、测试租户与短信物料' },
    { id: 'e04', code: 'EXP-2026-020', type: 'procure', projectId: 'PRJ-03', taskId: 't0302', date: '2026-12-23', title: '数据中台生产数据库扩容（临时包）', applicantId: 'u11', amount: 23600, status: 'pending', approvalId: 'a17', approverId: 'u09', handledAt: null, invoiceCount: 1, note: '云厂商临时扩容包，附报价单' },

    { id: 'e05', code: 'EXP-2026-015', type: 'travel', projectId: 'PRJ-01', taskId: 't101', date: '2026-11-12', title: '客户门户立项调研差旅（北京）', applicantId: 'u01', amount: 4860, status: 'approved', approvalId: null, approverId: 'u09', handledAt: '2026-11-13 10:20', invoiceCount: 8, note: '' },
    { id: 'e06', code: 'EXP-2026-014', type: 'procure', projectId: 'PRJ-01', taskId: 't105', date: '2026-11-25', title: '兼容性测试机型与性能测试服务', applicantId: 'u04', amount: 26800, status: 'approved', approvalId: null, approverId: 'u08', handledAt: '2026-11-26 15:40', invoiceCount: 2, note: '' },
    { id: 'e07', code: 'EXP-2026-013', type: 'outsource', projectId: 'PRJ-02', taskId: 't0205', date: '2026-12-05', title: '飞书适配层 Outbox 与回调网关外包开发', applicantId: 'u05', amount: 86000, status: 'approved', approvalId: null, approverId: 'u09', handledAt: '2026-12-06 11:08', invoiceCount: 1, note: '按里程碑验收付款' },
    { id: 'e08', code: 'EXP-2026-012', type: 'service', projectId: 'PRJ-02', taskId: 't0201', date: '2026-11-28', title: '测试租户短信与认证物料', applicantId: 'u10', amount: 3200, status: 'approved', approvalId: null, approverId: 'u08', handledAt: '2026-11-29 09:30', invoiceCount: 4, note: '' },
    { id: 'e09', code: 'EXP-2026-011', type: 'procure', projectId: 'PRJ-03', taskId: 't0301', date: '2026-10-18', title: '数据中台生产环境云资源（首年预付）', applicantId: 'u11', amount: 126000, status: 'approved', approvalId: null, approverId: 'u09', handledAt: '2026-10-19 14:00', invoiceCount: 1, note: '含计算 / 存储 / 带宽包年' },
    { id: 'e10', code: 'EXP-2026-010', type: 'outsource', projectId: 'PRJ-03', taskId: 't0305', date: '2026-11-08', title: '主数据治理咨询与数据标准评审', applicantId: 'u09', amount: 54000, status: 'approved', approvalId: null, approverId: 'u08', handledAt: '2026-11-09 16:22', invoiceCount: 1, note: '' },
    { id: 'e11', code: 'EXP-2026-009', type: 'procure', projectId: 'PRJ-04', taskId: 't0404', date: '2026-12-10', title: '移动端兼容测试云真机套餐', applicantId: 'u07', amount: 26800, status: 'approved', approvalId: null, approverId: 'u08', handledAt: '2026-12-11 10:15', invoiceCount: 3, note: '' },
    { id: 'e12', code: 'EXP-2026-008', type: 'service', projectId: 'PRJ-05', taskId: 't0502', date: '2026-11-22', title: '品牌图片授权与字体商用许可', applicantId: 'u06', amount: 8600, status: 'approved', approvalId: null, approverId: 'u08', handledAt: '2026-11-23 11:40', invoiceCount: 6, note: '' },
    { id: 'e13', code: 'EXP-2026-007', type: 'service', projectId: 'PRJ-06', taskId: 't0601', date: '2026-12-15', title: '大模型 API 调用额度（PoC 期）', applicantId: 'u02', amount: 15800, status: 'approved', approvalId: null, approverId: 'u08', handledAt: '2026-12-16 09:50', invoiceCount: 2, note: '' },
    { id: 'e14', code: 'EXP-2026-006', type: 'travel', projectId: 'PRJ-07', taskId: 't0703', date: '2026-12-02', title: '供应商现场接口联调差旅（苏州）', applicantId: 'u03', amount: 6240, status: 'approved', approvalId: null, approverId: 'u09', handledAt: '2026-12-03 17:10', invoiceCount: 9, note: '' },
    { id: 'e15', code: 'EXP-2026-005', type: 'procure', projectId: 'PRJ-08', taskId: 't0802', date: '2026-11-30', title: '测试管理平台 License（20 账号/年）', applicantId: 'u04', amount: 12800, status: 'approved', approvalId: null, approverId: 'u08', handledAt: '2026-12-01 14:30', invoiceCount: 2, note: '' },
    { id: 'e16', code: 'EXP-2026-004', type: 'service', projectId: 'PRJ-09', taskId: 't0906', date: '2026-12-18', title: 'HR 门户等保三级测评服务费', applicantId: 'u01', amount: 36000, status: 'approved', approvalId: null, approverId: 'u09', handledAt: '2026-12-19 16:00', invoiceCount: 1, note: '测评 + 整改复测打包' },
    { id: 'e17', code: 'EXP-2026-019', type: 'service', projectId: 'PRJ-06', taskId: 't0603', date: '2026-12-23', title: '知识库语料标注外包（草稿，待提交）', applicantId: 'u02', amount: 9000, status: 'draft', approvalId: null, approverId: null, handledAt: null, invoiceCount: 0, note: '标注规范确认后再提交审批' }
  ];

  /* ---------------- 飞书同步日志（8 条） ---------------- */
  var syncLogs = [
    { id: 'l01', time: '2026-12-24 09:12:41', entity: '任务', direction: 'PM → 飞书', action: '更新任务状态与进度', status: 'success', message: 'PRJ01-T-116 已更新飞书任务 7c21a90e，进度 80%', requestId: 'req_8f3a21c9' },
    { id: 'l02', time: '2026-12-24 09:10:02', entity: '日历', direction: 'PM → 飞书', action: '更新跨天日程', status: 'success', message: '日程「门户核心页面高保真设计稿」已同步至项目计划日历', requestId: 'req_8f39fc12' },
    { id: 'l03', time: '2026-12-24 08:45:30', entity: '消息', direction: 'PM → 飞书', action: '审批待办合并卡片', status: 'success', message: '向严知行发送 6 条待审批摘要卡片，已读回执正常', requestId: 'req_8f37b077' },
    { id: 'l04', time: '2026-12-23 18:22:14', entity: '任务', direction: 'PM → 飞书', action: '创建 / 更新任务', status: 'failed', message: 't125 同步失败：负责人 open_id 映射为空（周牧野），错误码 99991663', requestId: 'req_8e2c91ab' },
    { id: 'l05', time: '2026-12-23 17:05:48', entity: '日历', direction: 'PM → 飞书', action: '创建全天日程', status: 'success', message: '里程碑「需求基线 v1.2 评审通过」已写入飞书日历', requestId: 'req_8e2144de' },
    { id: 'l06', time: '2026-12-23 15:40:09', entity: '评论', direction: 'PM → 飞书', action: '同步任务评论', status: 'retry', message: '评论接口触发限频 429，已进入指数退避重试（第 2/3 次）', requestId: 'req_8d9f025a' },
    { id: 'l07', time: '2026-12-23 14:02:33', entity: '消息', direction: 'PM → 飞书', action: '逾期提醒', status: 'success', message: '向 2 位任务负责人发送逾期提醒，并抄送其 PM', requestId: 'req_8d77aa01' },
    { id: 'l08', time: '2026-12-23 11:18:27', entity: '通讯录', direction: '飞书 → PM', action: '定时部门用户同步', status: 'success', message: '同步部门 6 个、在职用户 12 人，绑定关系 11 条', requestId: 'req_8d3c18f6' }
  ];

  /* ---------------- 通知（7 条） ---------------- */
  var notifications = [
    { id: 'n01', time: '2026-12-24 09:24', userId: 'u01', title: '新的工时审批待处理', body: '林晚晴提交了 12.14–12.20 周工时单，合计 42.5 小时', type: 'approval', read: false, route: '#/approvals' },
    { id: 'n02', time: '2026-12-24 08:50', userId: 'u01', title: '任务今天截止', body: '「门户核心页面高保真设计稿」预计今天完成 v3 评审', type: 'task', read: false, taskId: 't111' },
    { id: 'n03', time: '2026-12-23 18:30', userId: 'u01', title: '负责任务已逾期', body: '「行级数据权限与越权校验」已超过截止日期 2 天', type: 'alert', read: false, taskId: 't125' },
    { id: 'n04', time: '2026-12-23 18:22', userId: 'u01', title: '飞书同步失败', body: 'PRJ01-T-125 任务同步失败：负责人飞书身份映射异常', type: 'feishu', read: false, route: '#/feishu' },
    { id: 'n05', time: '2026-12-23 15:00', userId: 'u01', title: '沈知微 在评论中提到你', body: '「3.1.1 的权限矩阵我补充了越权用例，请 PM 确认」', type: 'comment', read: true, taskId: 't116' },
    { id: 'n06', time: '2026-12-23 10:20', userId: 'u01', title: '审批已通过', body: '你发起的「客户门户一期范围微调」已由韩观澜审批通过', type: 'approval', read: true, route: '#/approvals' },
    { id: 'n07', time: '2026-12-22 09:00', userId: 'u01', title: '日程时间变更', body: '「客户门户 2.0 每日站会」由 09:00 调整为 09:30', type: 'calendar', read: true, route: '#/calendar' }
  ];

  /* ---------------- 最新活动（10 条） ---------------- */
  var activities = [
    { id: 'ac01', time: '2026-12-24 09:40', userId: 'u02', taskId: 't116', type: 'progress', text: '更新任务进度 70% → 80%，并补充权限点位说明' },
    { id: 'ac02', time: '2026-12-24 09:12', userId: 'u10', taskId: 't128', type: 'sync', text: '任务分配交互卡片已同步至飞书，消息送达 6 人' },
    { id: 'ac03', time: '2026-12-24 08:55', userId: 'u06', taskId: 't111', type: 'attachment', text: '上传了 3 张门户核心页面高保真设计稿（v3）' },
    { id: 'ac04', time: '2026-12-23 18:22', userId: 'u10', taskId: 't125', type: 'sync', text: '飞书任务同步失败，系统已记录并加入自动重试队列' },
    { id: 'ac05', time: '2026-12-23 17:40', userId: 'u04', taskId: 't105', type: 'approval', text: '提交「门户原型与 PRD 评审」任务验收申请 APR-2026-027' },
    { id: 'ac06', time: '2026-12-23 16:05', userId: 'u01', taskId: 't115', type: 'comment', text: '在任务评论中 @周牧野，确认行级权限联调阻塞与延期影响' },
    { id: 'ac07', time: '2026-12-23 14:20', userId: 'u03', taskId: 't125', type: 'date', text: '截止日期由 2026-12-24 调整为 2026-12-22（延期审批中）' },
    { id: 'ac08', time: '2026-12-23 11:18', userId: 'u10', taskId: null, type: 'system', text: '飞书通讯录定时同步完成：部门 6 个、用户 12 人' },
    { id: 'ac09', time: '2026-12-22 17:30', userId: 'u09', taskId: null, type: 'program', text: '项目集周会将 PRG-02 健康度由「健康」调整为「关注」并登记 2 项风险' },
    { id: 'ac10', time: '2026-12-22 15:12', userId: 'u07', taskId: 't0404', type: 'timesheet', text: '提交移动端 3.0 项目周工时单，合计 46 小时' }
  ];

  /* ---------------- 审计日志（12 条） ---------------- */
  var auditLogs = [
    { id: 'au01', time: '2026-12-24 10:41:22', userId: 'u05', module: '审批中心', action: '发起基线变更 APR-2026-028', target: 'PRJ-04 / 移动端 3.0', ip: '10.12.8.21' },
    { id: 'au02', time: '2026-12-24 09:12:41', userId: 'u10', module: '飞书集成', action: '测试连接并刷新租户 Token', target: '应用 cli_a7f3••••2026', ip: '10.12.9.10' },
    { id: 'au03', time: '2026-12-24 08:45:30', userId: 'u01', module: '审批中心', action: '查看待审批列表（6 条）', target: '审批中心', ip: '10.12.8.2' },
    { id: 'au04', time: '2026-12-23 18:22:14', userId: 'u10', module: '飞书集成', action: '同步失败并触发自动重试', target: 'PRJ01-T-125', ip: '10.12.9.10' },
    { id: 'au05', time: '2026-12-23 17:40:02', userId: 'u04', module: '任务管理', action: '提交任务验收申请', target: 'PRJ01-T-105', ip: '10.12.8.34' },
    { id: 'au06', time: '2026-12-23 16:05:47', userId: 'u01', module: '任务管理', action: '新增评论并 @周牧野', target: 'PRJ01-T-115', ip: '10.12.8.2' },
    { id: 'au07', time: '2026-12-23 11:18:27', userId: 'u10', module: '组织权限', action: '执行飞书通讯录定时同步', target: '部门 6 / 用户 12', ip: '10.12.9.10' },
    { id: 'au08', time: '2026-12-22 16:30:11', userId: 'u08', module: '成本费率', action: '新增角色费率 ¥180/h（成本会计）', target: 'RATE-r10', ip: '10.12.10.6' },
    { id: 'au09', time: '2026-12-22 15:12:55', userId: 'u07', module: '工时管理', action: '提交周工时单 46 小时', target: 'TS-2026W51-U07', ip: '10.12.8.41' },
    { id: 'au10', time: '2026-12-22 10:02:18', userId: 'u09', module: '项目集', action: '更新项目集健康度为「关注」', target: 'PRG-02 / 数据智能与供应链', ip: '10.12.8.9' },
    { id: 'au11', time: '2026-12-21 19:20:36', userId: 'u01', module: '报表中心', action: '导出项目集周报 Excel', target: 'PRG-01-W52.xlsx', ip: '10.12.8.2' },
    { id: 'au12', time: '2026-12-21 09:00:04', userId: 'u10', module: '系统管理', action: '修改飞书事件订阅配置（加密策略）', target: 'event:subscription', ip: '10.12.9.10' }
  ];

  /* ---------------- 飞书集成配置与权限 ---------------- */
  var feishu = {
    connected: true,
    appId: 'cli_a7f3c92e2026',
    appIdMasked: 'cli_a7f3••••2026',
    appSecretSet: true,
    verificationTokenSet: true,
    encryptKeySet: true,
    lastCheck: '2026-12-24 09:12:41',
    latencyMs: 186,
    level: 2,
    levelName: 'L2 单向同步',
    tenant: '启明数字科技（测试租户）',
    permissions: [
      { id: 'fp1', name: '通讯录与用户基本信息读取', scope: 'contact:user.base:readonly · contact:department.base:readonly', status: 'approved', statusLabel: '已开通' },
      { id: 'fp2', name: '机器人消息与交互卡片', scope: 'im:message · im:message:send_as_bot', status: 'approved', statusLabel: '已开通' },
      { id: 'fp3', name: '任务 API v2（任务/子任务/清单/评论）', scope: 'task:task · task:tasklist · task:comment', status: 'approved', statusLabel: '已开通' },
      { id: 'fp4', name: '日历 API v4（日历/日程/参与人）', scope: 'calendar:calendar · calendar:event · calendar:event:create', status: 'pending', statusLabel: '待管理员审批' },
      { id: 'fp5', name: '事件订阅（长连接 / 回调验签）', scope: 'event:subscription · im.message.receive_v1 · task.task.updated_v2', status: 'approved', statusLabel: '已开通' }
    ],
    mappings: [
      { id: 'fm1', taskId: 't116', pmCode: 'PRJ01-T-116', feishuType: '任务 v2', feishuId: '7c21a90e-4d2e', direction: 'PM → 飞书', status: 'synced', lastSync: '2026-12-24 09:12' },
      { id: 'fm2', taskId: 't117', pmCode: 'PRJ01-T-117', feishuType: '任务 v2', feishuId: '2bd84f17-91aa', direction: 'PM → 飞书', status: 'synced', lastSync: '2026-12-24 08:40' },
      { id: 'fm3', taskId: 't111', pmCode: 'PRJ01-T-111', feishuType: '任务 v2', feishuId: '91ac33d0-07cd', direction: 'PM → 飞书', status: 'synced', lastSync: '2026-12-24 08:20' },
      { id: 'fm4', taskId: 't125', pmCode: 'PRJ01-T-125', feishuType: '任务 v2', feishuId: '5e77b204-b81f', direction: 'PM → 飞书', status: 'failed', lastSync: '2026-12-23 18:22', error: '负责人 open_id 为空' },
      { id: 'fm5', taskId: 't109', pmCode: 'PRJ01-T-109', feishuType: '日历 event', feishuId: 'cal_ev_884210', direction: 'PM → 飞书', status: 'synced', lastSync: '2026-12-24 09:10' },
      { id: 'fm6', taskId: 't107', pmCode: 'PRJ01-M-107', feishuType: '日历 event', feishuId: 'cal_ms_771023', direction: 'PM → 飞书', status: 'synced', lastSync: '2026-12-23 17:05' }
    ]
  };

  /* ================= Round23 系统管理其余 Tab（PRD §8.1/§8.2/§8.10/§11.2） ================= */

  /* 用户扩展：手机号 / 账号状态 / 最近登录（种子行不回改，统一补默认值） */
  var USER_LAST_LOGIN = {
    u01: '2026-12-24 10:02:11', u02: '2026-12-24 09:41:03', u03: '2026-12-24 09:58:47',
    u04: '2026-12-23 18:02:55', u05: '2026-12-24 08:30:19', u06: '2026-12-23 19:12:40',
    u07: '2026-12-22 17:44:02', u08: '2026-12-24 09:20:36', u09: '2026-12-24 08:15:08',
    u10: '2026-12-24 09:12:41', u11: '2026-12-23 21:36:29', u12: '2026-12-24 10:26:54'
  };
  users.forEach(function (u, i) {
    if (!u.phone) { u.phone = '13' + (8 + (i % 2)) + '****' + String(2000 + i * 137).slice(-4); }
    if (!u.status) { u.status = 'active'; } // active | disabled
    if (!u.lastLoginAt) { u.lastLoginAt = USER_LAST_LOGIN[u.id] || '2026-12-23 18:00:00'; }
  });

  /* 部门层级（ORG-001）：d0 公司根节点，d1~d8 与用户 department 字符串一致，d21/d22 为研发中心子组 */
  var departments = [
    { id: 'd0', name: '启明数字科技', parentId: null, leaderId: 'u09', feishuDeptId: 'od-qiming-root', status: 'active', isRoot: true },
    { id: 'd1', name: '项目管理部', parentId: 'd0', leaderId: 'u09', feishuDeptId: 'od-dept-pmo', status: 'active' },
    { id: 'd2', name: '研发中心', parentId: 'd0', leaderId: 'u03', feishuDeptId: 'od-dept-rd', status: 'active' },
    { id: 'd21', name: '前端架构组', parentId: 'd2', leaderId: 'u02', feishuDeptId: 'od-dept-fe', status: 'active' },
    { id: 'd22', name: '平台与数据组', parentId: 'd2', leaderId: 'u03', feishuDeptId: 'od-dept-platform', status: 'active' },
    { id: 'd3', name: '质量保障部', parentId: 'd0', leaderId: 'u04', feishuDeptId: 'od-dept-qa', status: 'active' },
    { id: 'd4', name: '架构组', parentId: 'd0', leaderId: 'u05', feishuDeptId: 'od-dept-arch', status: 'active' },
    { id: 'd5', name: '设计中心', parentId: 'd0', leaderId: 'u06', feishuDeptId: 'od-dept-design', status: 'active' },
    { id: 'd6', name: '财务部', parentId: 'd0', leaderId: 'u08', feishuDeptId: 'od-dept-fin', status: 'active' },
    { id: 'd7', name: '信息技术部', parentId: 'd0', leaderId: 'u10', feishuDeptId: 'od-dept-it', status: 'active' },
    { id: 'd8', name: '客户成功部', parentId: 'd0', leaderId: 'u12', feishuDeptId: 'od-dept-cs', status: 'active' }
  ];

  /* 用户组与授权范围（ORG-001：按部门/用户组授权项目和审批流） */
  var userGroups = [
    { id: 'g1', name: '项目管理委员会', memberIds: ['u09', 'u01', 'u05'], scopeProjects: '全部项目集（3 个 / 12 个项目）', scopeFlows: '基线变更、金额 ≥ 50 万费用、项目结项', desc: '重大范围、基线与大额支出终审' },
    { id: 'g2', name: '审批人池（PM / PMO）', memberIds: ['u01', 'u09', 'u05'], scopeProjects: '按项目角色自动匹配', scopeFlows: '工时单、费用报销、延期申请、任务验收', desc: '日常交付流程的一级 / 二级审批' },
    { id: 'g3', name: '财务与成本组', memberIds: ['u08', 'u09'], scopeProjects: '全部项目（成本域）', scopeFlows: '费率维护、预算调整、费用复核与导出', desc: '成本费率与预算口径管理（AUTH-004 额外权限）' },
    { id: 'g4', name: '飞书集成运维组', memberIds: ['u10', 'u05'], scopeProjects: '集成平台 / 全部同步链路', scopeFlows: '通讯录同步、事件订阅、失败重试', desc: '飞书应用配置、通讯录与任务同步运维' }
  ];

  /* 安全策略（AUTH-002 / AUTH-005） */
  var securityPolicy = {
    passwordMinLength: 12,
    passwordComplexity: '须含大写、小写、数字与特殊符号中的 3 类',
    passwordExpireDays: 90,
    failLockThreshold: 5,
    failLockMinutes: 30,
    sessionHours: 12,
    mfaAdmin: true,       // 管理员 / PMO 强制 MFA
    mfaAll: false,        // 全员 MFA
    ssoEnabled: false,    // 企业 SSO
    ssoProvider: '飞书 OAuth 2.0 / SAML 2.0（预集成）',
    ipAllowlistEnabled: false,
    ipAllowlist: '10.12.0.0/16 · 172.16.8.0/24'
  };

  /* 登录日志（AUTH-005） */
  var loginLogs = [
    { id: 'll01', time: '2026-12-24 10:26:54', userId: 'u12', ip: '10.12.8.56', location: '上海', device: 'Chrome 130 / Windows 11', result: 'success', mfa: false },
    { id: 'll02', time: '2026-12-24 10:02:11', userId: 'u01', ip: '10.12.8.2', location: '上海', device: 'Edge 130 / Windows 11', result: 'success', mfa: false },
    { id: 'll03', time: '2026-12-24 09:58:47', userId: 'u03', ip: '10.12.8.31', location: '上海', device: 'Chrome 130 / macOS 15', result: 'success', mfa: false },
    { id: 'll04', time: '2026-12-24 09:41:03', userId: 'u02', ip: '10.12.8.18', location: '上海', device: '飞书桌面端 / Windows', result: 'success', mfa: false },
    { id: 'll05', time: '2026-12-24 09:20:36', userId: 'u08', ip: '10.12.10.6', location: '上海', device: 'Chrome 129 / Windows 10', result: 'success', mfa: true },
    { id: 'll06', time: '2026-12-24 09:12:41', userId: 'u10', ip: '10.12.9.10', location: '上海', device: 'Safari 18 / macOS 15', result: 'success', mfa: true },
    { id: 'll07', time: '2026-12-24 08:15:08', userId: 'u09', ip: '10.12.8.9', location: '上海', device: 'Chrome 130 / Windows 11', result: 'success', mfa: true },
    { id: 'll08', time: '2026-12-23 22:14:09', userId: 'u11', ip: '112.64.xx.208', location: '上海（外网）', device: 'Chrome 130 / Ubuntu 24.04', result: 'fail', reason: '密码错误（第 4 次）' },
    { id: 'll09', time: '2026-12-23 21:36:29', userId: 'u11', ip: '112.64.xx.208', location: '上海（外网）', device: 'Chrome 130 / Ubuntu 24.04', result: 'success', mfa: false },
    { id: 'll10', time: '2026-12-23 08:02:44', userId: 'u07', ip: '10.12.8.41', location: '上海', device: '飞书移动端 / iOS 18', result: 'success', mfa: false }
  ];

  /* 自定义字段（TASK-004）：text|number|date|select|multiSelect|user|url */
  var customFields = [
    { id: 'cf1', name: '客户等级', code: 'customer_level', type: 'select', appliesTo: 'project', options: ['战略客户', '重点客户', '普通客户'], required: false, visibleInForm: true, enabled: true, updatedAt: '2026-12-18 14:22', updatedBy: 'u09' },
    { id: 'cf2', name: '合同编号', code: 'contract_no', type: 'text', appliesTo: 'project', options: [], required: false, visibleInForm: true, enabled: true, updatedAt: '2026-12-16 10:05', updatedBy: 'u08' },
    { id: 'cf3', name: '验收标准', code: 'acceptance_criteria', type: 'text', appliesTo: 'task', options: [], required: false, visibleInForm: true, enabled: false, updatedAt: '2026-12-12 16:40', updatedBy: 'u01' },
    { id: 'cf4', name: '计划上线日期', code: 'planned_go_live', type: 'date', appliesTo: 'milestone', options: [], required: true, visibleInForm: true, enabled: true, updatedAt: '2026-12-19 09:31', updatedBy: 'u01' },
    { id: 'cf5', name: '关联工单', code: 'related_ticket', type: 'url', appliesTo: 'task', options: [], required: false, visibleInForm: true, enabled: true, updatedAt: '2026-12-15 11:12', updatedBy: 'u03' },
    { id: 'cf6', name: '风险标签', code: 'risk_tags', type: 'multiSelect', appliesTo: 'task', options: ['接口延期', '需求变更', '资源不足', '合规风险', '客户依赖'], required: false, visibleInForm: true, enabled: true, updatedAt: '2026-12-20 17:58', updatedBy: 'u09' },
    { id: 'cf7', name: '费用复核人', code: 'expense_reviewer', type: 'user', appliesTo: 'expense', options: [], required: true, visibleInForm: true, enabled: true, updatedAt: '2026-12-17 13:26', updatedBy: 'u08' },
    { id: 'cf8', name: '预算口径', code: 'budget_scope', type: 'select', appliesTo: 'expense', options: ['含税全口径', '不含税', '资本化'], required: true, visibleInForm: true, enabled: true, updatedAt: '2026-12-11 15:08', updatedBy: 'u08' }
  ];

  /* 项目模板（PROJ-003） */
  var projectTemplates = [
    {
      id: 'tpl1', code: 'TPL-RD-STD', name: '标准研发交付模板', enabled: true, uses: 7, ownerId: 'u09', updatedAt: '2026-12-15',
      desc: '适用于产品研发、平台建设类项目，覆盖立项 → 设计 → 研发联调 → 验收上线全流程。',
      tags: ['研发', '敏捷', '基线完备'],
      metrics: { wbs: 32, milestones: 8, roles: 6, approvals: 4, reports: 5 },
      stages: [
        { name: 'P1 需求与立项', tasks: 6, milestone: '立项评审通过 / 需求基线冻结' },
        { name: 'P2 方案与设计', tasks: 7, milestone: '架构评审 / UI 设计定稿' },
        { name: 'P3 研发与联调', tasks: 13, milestone: 'Alpha 提测 / Beta 回归完成' },
        { name: 'P4 验收与上线', tasks: 6, milestone: 'UAT 签字 / 正式发布与复盘' }
      ],
      roles: ['项目经理 PM', '产品经理', '前端工程师', '后端工程师', '测试工程师 QA', 'UI/UX 设计师'],
      approvalFlow: ['立项审批（PMO）', '需求基线变更（CCB）', '延期 / 变更审批', '结项验收审批'],
      reports: ['项目周报', '里程碑达成报告', '工时与成本月报', '风险与问题清单', '项目结项报告']
    },
    {
      id: 'tpl2', code: 'TPL-CUST-DEL', name: '客户交付实施模板', enabled: true, uses: 4, ownerId: 'u12', updatedAt: '2026-12-10',
      desc: '面向外部客户的实施交付项目，内置客户沟通、环境部署、数据迁移与 UAT 签字节点。',
      tags: ['客户交付', '实施', '验收导向'],
      metrics: { wbs: 24, milestones: 6, roles: 5, approvals: 5, reports: 4 },
      stages: [
        { name: 'S1 交接与启动', tasks: 4, milestone: '开工会 / 实施计划确认' },
        { name: 'S2 环境与部署', tasks: 6, milestone: '测试环境就绪 / 数据迁移演练' },
        { name: 'S3 配置与联调', tasks: 8, milestone: '关键流程联调通过' },
        { name: 'S4 UAT 与验收', tasks: 6, milestone: 'UAT 报告签字 / 运维移交' }
      ],
      roles: ['交付经理', '客户成功经理', '实施工程师', 'QA', '客户方对接人（外部）'],
      approvalFlow: ['实施计划确认', '环境变更窗口审批', '数据迁移确认', 'UAT 验收', '结项与回款触发'],
      reports: ['交付周报（客户版）', '风险与阻塞清单', 'UAT 验收报告', '项目结项报告']
    },
    {
      id: 'tpl3', code: 'TPL-DATA-AI', name: '数据与 AI 项目模板', enabled: true, uses: 2, ownerId: 'u11', updatedAt: '2026-12-19',
      desc: '数据治理、数仓与 AI 模型类项目，突出 PoC 验证、数据质量门禁与模型评估节点。',
      tags: ['数据中台', 'AI', 'PoC'],
      metrics: { wbs: 28, milestones: 7, roles: 6, approvals: 4, reports: 5 },
      stages: [
        { name: 'D1 数据调研与 PoC', tasks: 7, milestone: '数据源盘点 / PoC 评审' },
        { name: 'D2 模型与数仓设计', tasks: 6, milestone: '分层模型与指标口径评审' },
        { name: 'D3 开发与数据治理', tasks: 10, milestone: '数据质量门禁达标' },
        { name: 'D4 模型评估与上线', tasks: 5, milestone: '离线 / 在线评估报告通过' }
      ],
      roles: ['项目经理', '数据工程师', '算法工程师', '数据分析师', '数据治理专员', 'QA'],
      approvalFlow: ['PoC 立项', '指标口径确认', '数据出域审批', '模型上线审批'],
      reports: ['数据质量周报', '模型评估报告', '算力与成本月报', '指标口径手册', '结项报告']
    },
    {
      id: 'tpl4', code: 'TPL-MOBILE', name: '移动端产品模板（iOS / Android / 鸿蒙）', enabled: true, uses: 3, ownerId: 'u07', updatedAt: '2026-12-08',
      desc: '多端协同研发，内置双端对齐、灰度发布、应用商店审核与热修复流程。',
      tags: ['移动端', '灰度', '多端'],
      metrics: { wbs: 26, milestones: 7, roles: 5, approvals: 4, reports: 4 },
      stages: [
        { name: 'M1 需求与原型', tasks: 5, milestone: '需求评审 / 交互稿确认' },
        { name: 'M2 双端开发', tasks: 11, milestone: '接口联调完成 / 提测' },
        { name: 'M3 测试与回归', tasks: 6, milestone: '全量回归 / 性能与兼容达标' },
        { name: 'M4 灰度与发布', tasks: 4, milestone: '灰度 50% → 全量 / 商店过审' }
      ],
      roles: ['移动 PM', 'iOS 工程师', 'Android / 鸿蒙工程师', 'QA', 'UI 设计师'],
      approvalFlow: ['版本火车计划', '提测准入', '灰度放量审批', '热修复紧急审批'],
      reports: ['版本燃尽周报', '崩溃与性能看板', '灰度发布报告', '版本复盘']
    },
    {
      id: 'tpl5', code: 'TPL-OPS-INFRA', name: '运维与基础设施模板', enabled: false, uses: 1, ownerId: 'u10', updatedAt: '2026-11-28',
      desc: '机房、云资源、监控与容灾演练类项目，强调变更窗口、回滚预案与演练记录。',
      tags: ['运维', '容灾', '合规'],
      metrics: { wbs: 18, milestones: 4, roles: 4, approvals: 3, reports: 3 },
      stages: [
        { name: 'O1 评估与方案', tasks: 4, milestone: '架构与容量评审' },
        { name: 'O2 资源与部署', tasks: 7, milestone: '监控 / 告警接入完成' },
        { name: 'O3 演练与割接', tasks: 7, milestone: '容灾演练 RTO 达标 / 割接完成' }
      ],
      roles: ['运维负责人', 'SRE 工程师', '网络 / 安全工程师', '项目经理'],
      approvalFlow: ['变更窗口审批', '割接与回滚预案审批', '演练结果确认'],
      reports: ['变更与可用性月报', '容灾演练报告', '资源成本分析']
    }
  ];

  /* 通知规则（OWNER-006）：channels = inapp / feishu / email */
  var notificationRules = [
    { id: 'nr1', key: 'assign', group: '任务协作', name: '任务分配给我', desc: '新任务指派、负责人变更时通知新负责人', enabled: true, channels: { inapp: true, feishu: true, email: false } },
    { id: 'nr2', key: 'mention', group: '任务协作', name: '@提及与评论回复', desc: '评论中 @我 或回复我的评论', enabled: true, channels: { inapp: true, feishu: true, email: false } },
    { id: 'nr3', key: 'due', group: '进度提醒', name: '到期提醒', desc: '任务 / 里程碑到期当天 09:00 提醒负责人', enabled: true, channels: { inapp: true, feishu: true, email: true } },
    { id: 'nr4', key: 'overdue', group: '进度提醒', name: '逾期升级', desc: '逾期每日 09:30 提醒，并抄送直属 PM / 部门负责人', enabled: true, channels: { inapp: true, feishu: true, email: false } },
    { id: 'nr5', key: 'approval_result', group: '审批流程', name: '审批结果通知', desc: '同意、驳回、退回修改、撤回、加签等结果通知发起人', enabled: true, channels: { inapp: true, feishu: true, email: true } },
    { id: 'nr6', key: 'timesheet_remind', group: '工时与报告', name: '工时填报周提醒', desc: '每周五 16:30 提醒填报本周工时', enabled: true, channels: { inapp: true, feishu: true, email: false } },
    { id: 'nr7', key: 'timesheet_missing', group: '工时与报告', name: '未填报一键催办', desc: '周五 17:00 向未提交工时单成员发送催办，支持 PMO 手动一键催填', enabled: true, channels: { inapp: true, feishu: true, email: false } },
    { id: 'nr8', key: 'weekly_report', group: '工时与报告', name: '项目周报定时推送', desc: '每周一 09:00 汇总上周进展、风险与本周计划', enabled: true, channels: { inapp: true, feishu: false, email: true } }
  ];

  /* 工时催填策略（TIME-005） */
  var reminderConfig = { weekday: '周五', remindTime: '17:00', scope: '全部在建项目（12 个）', ccPm: true, lastRemindAt: '2026-12-19 17:00:12', lastRemindCount: 3 };

  /* 定时报告（RPT-007：邮件 / 飞书群机器人） */
  var scheduledReports = [
    { id: 'sr1', name: '项目集周报（管理层版）', freq: '周报', schedule: '每周一 09:00', channel: '飞书群机器人「PMO 作战室」+ 邮件', recipients: 18, enabled: true, lastSent: '2026-12-22 09:00:04', nextRun: '2026-12-29 09:00' },
    { id: 'sr2', name: '工时与成本月报', freq: '月报', schedule: '每月 1 日 10:00', channel: '邮件（财务与 PMO 组）', recipients: 9, enabled: true, lastSent: '2026-12-01 10:00:00', nextRun: '2027-01-01 10:00' },
    { id: 'sr3', name: '逾期与风险日报', freq: '日报', schedule: '每个工作日 08:45', channel: '飞书群机器人「交付预警群」', recipients: 26, enabled: false, lastSent: '2026-12-20 08:45:00', nextRun: '—（已停用）' }
  ];

  /* 备份记录（§11.2：每日全量 + WAL 增量，RPO ≤ 24h / RTO ≤ 4h） */
  var backupRecords = [
    { id: 'bk01', time: '2026-12-24 02:00:12', type: '每日全量', size: '4.82 GB', status: 'success', duration: '18 分 42 秒', operator: '系统定时任务', location: 'oss://pm-backup/daily/20261224-full' },
    { id: 'bk02', time: '2026-12-24 09:30:00', type: 'WAL 增量', size: '126 MB', status: 'success', duration: '42 秒', operator: '系统定时任务', location: 'oss://pm-backup/wal/0930' },
    { id: 'bk03', time: '2026-12-23 02:00:09', type: '每日全量', size: '4.71 GB', status: 'verified', duration: '17 分 55 秒', operator: '系统定时任务', location: 'oss://pm-backup/daily/20261223-full' },
    { id: 'bk04', time: '2026-12-22 02:00:11', type: '每日全量', size: '4.66 GB', status: 'success', duration: '18 分 03 秒', operator: '系统定时任务', location: 'oss://pm-backup/daily/20261222-full' },
    { id: 'bk05', time: '2026-12-21 02:00:08', type: '每日全量', size: '4.58 GB', status: 'success', duration: '17 分 21 秒', operator: '系统定时任务', location: 'oss://pm-backup/daily/20261221-full' },
    { id: 'bk06', time: '2026-12-20 02:00:14', type: '每日全量', size: '4.51 GB', status: 'success', duration: '16 分 58 秒', operator: '系统定时任务', location: 'oss://pm-backup/daily/20261220-full' }
  ];

  /* 恢复演练记录（上线前恢复演练要求） */
  var restoreDrills = [
    { id: 'rd1', time: '2026-12-23 10:00:00', env: '隔离预发布环境', source: 'bk03（2026-12-23 全量）+ WAL', rto: '2 小时 14 分', rpo: '≤ 15 分钟（WAL 回放）', result: 'pass', checker: 'u10', note: '1,284 张表行数与校验和一致，附件对象存储抽检 200 个全部可打开' },
    { id: 'rd2', time: '2026-11-29 14:00:00', env: '隔离预发布环境', source: '20261128 全量 + WAL', rto: '3 小时 02 分', rpo: '≤ 30 分钟', result: 'pass', checker: 'u10', note: '首次全流程演练，修复附件服务回源配置 1 项' }
  ];

  var storageInfo = { usedGb: 42.6, totalGb: 200, backupGb: 23.4, walGb: 1.8, retention: '每日全量保留 30 天 · WAL 保留 7 天' };
  var contactSyncInfo = { lastAt: '2026-12-23 11:18:27', lastType: '定时全量', departments: 8, subDepartments: 2, users: 12, bound: 11, nextAt: '2026-12-25 02:00' };

  /* 审计日志补充前后值样例（AUTH-006：变更前后摘要） */
  auditLogs.forEach(function (a) {
    if (a.id === 'au12') { a.before = '事件订阅加密策略：关闭'; a.after = '事件订阅加密策略：AES-256 开启'; }
    if (a.id === 'au08') { a.before = '成本会计费率：¥165/h'; a.after = '成本会计费率：¥180/h（2027 财年口径）'; }
  });

  /* ---------------- 汇总导出 ---------------- */
  var DB = {
    meta: { today: TODAY, weekStart: '2026-12-21', weekEnd: '2026-12-27', version: 'v0.9-prototype' },
    users: users,
    programs: programs,
    projects: projects,
    tasks: tasks,
    comments: comments,
    timesheets: timesheets,
    approvals: approvals,
    approvalRules: approvalRules,
    delegations: delegations,
    rates: rates,
    expenses: expenses,
    costConfigs: costConfigs,
    syncLogs: syncLogs,
    notifications: notifications,
    activities: activities,
    auditLogs: auditLogs,
    feishu: feishu,
    holidays: holidays,
    adjustedWorkdays: adjustedWorkdays,
    departments: departments,
    userGroups: userGroups,
    securityPolicy: securityPolicy,
    loginLogs: loginLogs,
    customFields: customFields,
    projectTemplates: projectTemplates,
    notificationRules: notificationRules,
    reminderConfig: reminderConfig,
    scheduledReports: scheduledReports,
    backupRecords: backupRecords,
    restoreDrills: restoreDrills,
    storageInfo: storageInfo,
    contactSyncInfo: contactSyncInfo
  };

  /* ---------------- 查询辅助（关联 ID 均存在） ---------------- */
  DB.user = function (id) { return users.filter(function (u) { return u.id === id; })[0] || users[0]; };
  DB.program = function (id) { return programs.filter(function (p) { return p.id === id; })[0]; };
  DB.project = function (id) { return projects.filter(function (p) { return p.id === id; })[0]; };
  DB.task = function (id) { return tasks.filter(function (t) { return t.id === id; })[0]; };
  DB.tasksOf = function (projectId) { return tasks.filter(function (t) { return t.projectId === projectId; }); };
  DB.childrenOf = function (parentId) {
    return tasks.filter(function (t) { return t.parentId === parentId; }).sort(function (a, b) {
      return a.wbs < b.wbs ? -1 : a.wbs > b.wbs ? 1 : 0;
    });
  };
  /* round21（APR-006）：委托有效期按演示今天判定，YYYY-MM-DD 可直接字符串比较 */
  DB.delegationActive = function (d) {
    if (!d || d.status === 'revoked') { return false; }
    var today = (DB.meta && DB.meta.today) || '2026-12-26';
    return (!d.startDate || d.startDate <= today) && (!d.endDate || d.endDate >= today);
  };
  /* 当前用户可处理的审批人身份集合：本人 + 生效委托的委托人 */
  DB.effectiveApproverIds = function (userId) {
    var uid = userId || (global.PM_AUTH && global.PM_AUTH.uid()) || 'u01';
    var ids = [uid];
    delegations.forEach(function (d) {
      if (d.delegateId === uid && DB.delegationActive(d) && ids.indexOf(d.delegatorId) < 0) {
        ids.push(d.delegatorId);
      }
    });
    return ids;
  };
  DB.activeDelegationFor = function (approverId, delegateId) {
    return delegations.filter(function (d) {
      return d.delegatorId === approverId && d.delegateId === delegateId && DB.delegationActive(d);
    })[0] || null;
  };
  DB.pendingApprovals = function (userId) {
    var ids = DB.effectiveApproverIds(userId);
    return approvals.filter(function (a) { return a.status === 'pending' && ids.indexOf(a.approverId) >= 0; });
  };
  DB.taskComments = function (taskId) { return comments[taskId] || (comments[taskId] = []); };

  /* round15：项目组成员 = 显式成员名单 + 子项目经理 + 任务负责人/参与人 */
  DB.projectMemberIds = function (projectId) {
    var p = DB.project(projectId);
    var set = {};
    if (p) {
      set[p.pmId || p.ownerId] = true;
      (p.memberIds || []).forEach(function (id) { set[id] = true; });
    }
    tasks.forEach(function (t) {
      if (t.projectId !== projectId) { return; }
      if (t.ownerId) { set[t.ownerId] = true; }
      (t.assigneeIds || []).forEach(function (id) { set[id] = true; });
    });
    return Object.keys(set);
  };

  /* round15：法定节假日 / 工作日口径。
   * 周一至周五默认工作；节假日休息（即便落在工作日）；调休周末计为工作日。 */
  DB.holidayAt = function (dateStr) {
    for (var i = 0; i < holidays.length; i++) { if (holidays[i].date === dateStr) { return holidays[i]; } }
    return null;
  };
  DB.isWorkday = function (date) {
    var ds = typeof date === 'string' ? date : date.getFullYear() + '-' +
      String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
    if (adjustedWorkdays[ds]) { return true; }
    if (DB.holidayAt(ds)) { return false; }
    var d = typeof date === 'string' ? new Date(ds + 'T00:00:00') : date;
    var day = d.getDay();
    return day >= 1 && day <= 5;
  };
  /* 统计 [start,end] 区间内工作日数（含首尾），节假日不计 */
  DB.workdaysBetween = function (start, end) {
    var s = new Date((typeof start === 'string' ? start : '') + 'T00:00:00');
    var e = new Date((typeof end === 'string' ? end : '') + 'T00:00:00');
    if (isNaN(s) || isNaN(e) || e < s) { return 0; }
    var n = 0, cur = new Date(s);
    while (cur <= e) { if (DB.isWorkday(cur)) { n++; } cur.setDate(cur.getDate() + 1); }
    return n;
  };

  // 运行时变更日志（新建/编辑产生的活动可追加于此）
  DB.runtimeActivities = [];

  global.PM_DB = DB;
  if (typeof module !== 'undefined' && module.exports) { module.exports = DB; }
})(typeof window !== 'undefined' ? window : globalThis);
