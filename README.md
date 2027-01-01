# 蓝图项目作战室 · Blueprint PM Cockpit

简体中文 | [English](README.en.md)

一套面向项目集 / 项目全生命周期的**可视化管理平台**：前端是零构建的 HTML/CSS/JavaScript 单页应用，后端是一个同样零框架的 Node 服务（HTTP + SQLite）。既可以直接双击 `index.html` 当离线高保真原型演示，也可以启动后端变成**多账号共享同一份数据**的真实系统。

- 前端：原生 HTML + CSS + ES5 风格 JS，无打包、无框架、无 CDN 依赖
- 后端：Node（`node:http`）+ SQLite，无 Web 框架
- 数据模式：**服务端模式**（真实接口 + 数据库）与**本地模式**（浏览器 localStorage）自动切换

![frontend](https://img.shields.io/badge/frontend-vanilla%20JS-0f766e)
![backend](https://img.shields.io/badge/backend-Node%20%2B%20SQLite-2563eb)
![build](https://img.shields.io/badge/build-none-lightgrey)
![license](https://img.shields.io/badge/license-MIT-green)

## 为什么值得一看

- **零构建、零依赖**：克隆后双击 `index.html` 就能跑完整业务，改一行样式立刻看到效果，适合做原型演示与教学参考。
- **原型可直接长成系统**：前端预留 `PM_API` 抽象层，接入后端后只替换数据通道，13 个业务视图一行未改。
- **同一份代码两种运行态**：有后端即多人共享数据，没后端自动降级为本地模式，静态托管与 Node 托管不必维护两套前端。
- **完整权限模型**：项目集经理 / 项目经理 / 成员 / 观察者四级可见性，前端守卫 + 服务端二次校验，越权写操作返回 `403`。
- **覆盖项目管理主干**：项目集、WBS、甘特、日历、工时、审批、成本、报表、审计日志串成一条闭环。

## 界面预览

| 工作台（PMO 视角） | 登录与注册 |
| --- | --- |
| ![工作台](qa-screenshots/round27-dash-feishu-light/r27-after-dashboard-1920.jpg) | ![登录](qa-screenshots/round28-auth-rbac/01-after-login-pane.jpg) |

| 项目成员管理 | WBS 任务分解 |
| --- | --- |
| ![成员](qa-screenshots/round28-auth-rbac/03-after-member-manage.jpg) | ![WBS](qa-screenshots/round29-backend/09-member-wbs.png) |

## 文档与文章

- [零构建单页应用如何平滑长出真后端](docs/zero-build-spa-to-real-backend.md)：这次改造的完整决策记录——数据通道分层、bootstrap 原地覆盖、模式探测、写操作装饰器、前后端同构权限，以及部署环境里的三级驱动回退与静默失败坑
- [产品需求文档 v0.9](docs/project-management-platform-prd-v0.9.md)：13 个模块的需求口径、角色矩阵与字段级权限定义

## 在线地址

| 版本 | 地址 | 数据存储 |
| --- | --- | --- |
| 静态版 | https://37t9hscq3azsamxpjlr.traesite.cn | 各浏览器 localStorage，互不共享 |
| 后端版 | https://37t9pek8a7u3ta48jm7.traesite.cn | 服务端 SQLite，多账号共享（实例级临时盘） |

## 功能模块

左侧导航对应以下路由（hash 路由，如 `#/wbs`）：

| 路由 | 模块 | 主要能力 |
| --- | --- | --- |
| `#/dashboard` | 工作台 | 项目集健康度、进度/成本 KPI、风险与待办、最近动态 |
| `#/programs` | 项目集 | 项目集总览、健康度与预算执行 |
| `#/projects` | 项目列表 | 项目卡片、筛选、新建项目 |
| `#/project?project=ID&tab=xxx` | 项目详情 | 概览 / 里程碑 / 成员 / 设置等分页签 |
| `#/wbs` | WBS 任务 | 三级任务分解、状态流转、清单项、评论、计划日期调整 |
| `#/calendar` | 日历视图 | 按到期日排布的任务日历 |
| `#/gantt` | 甘特图 | 任务时间轴与依赖关系 |
| `#/timesheet` | 工时填报 | 工时单提交与审批联动 |
| `#/approvals` | 审批中心 | 待办 / 已办、审批规则、委托代理 |
| `#/cost` | 成本核算 | 计划/实际人工成本、费用台账、费率管理 |
| `#/reports` | 报表分析 | 进度、成本、资源多维报表 |
| `#/feishu` | 飞书同步 | 消息推送与同步状态模拟 |
| `#/settings` | 系统设置 | 账号与权限、字段权限、审计日志 |

## 运行方式

### 1) 本地模式（零依赖，直接打开）

双击 `index.html` 即可。账号、成员关系、自建项目保存在浏览器 `localStorage`，换浏览器/换设备看不到彼此数据，适合演示与走查。

### 2) 服务端模式（真后端 + 数据库）

```bash
cd server
npm ci          # 仅一个依赖：node-sqlite3-wasm（Node 22.5+ 可不装，走内置 sqlite）
npm start       # 等价于 node server.js
```

启动后访问 `http://localhost:8000`，同一个进程既托管前端页面，也提供 `/api/*` 接口。首页加载时前端会探测 `api/health`：探测成功即进入服务端模式，失败则自动降级为本地模式，因此**静态托管和真后端可以共用同一份前端代码**。

首次启动会在 `server/data/app.db` 自动建表并导入演示种子数据（12 个用户、10 个项目、100+ 任务、审批与审计记录），之后所有增删改都写入该库。

### 3) 云托管

服务端遵循「一个 Node 进程 + 监听 `PORT`」的通行约定，可直接部署到支持 Node 的托管环境。仓库自带构建与启动脚本，Linux（含容器）用 `.sh`，Windows 用 `.ps1`：

```bash
sh build.sh                 # Linux/macOS：安装 server 依赖并生成产物 dist/（前端 + server + node_modules）
cd dist && sh run.sh        # 启动：node server/server.js，读 PORT（默认 8000）、HOST（默认 0.0.0.0）
```

```powershell
pwsh -File .\build.ps1      # Windows：效果同上
cd dist; .\run.ps1          # 启动
```

`build.sh` / `build.ps1` 均用 `server/package-lock.json` 做 `npm ci`，构建可复现；`run.sh` / `run.ps1` 从当前目录解析 `server/` 与 `index.html`，所以在仓库根目录和 `dist` 里都能直接执行。托管平台侧只需配置成「构建命令 `sh build.sh`、产物目录 `dist`、启动命令 `sh run.sh`」即可。

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `8000` | 监听端口 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `PM_DATA_DIR` | `server/data` | SQLite 数据目录（目录不可写时自动回退系统临时目录） |
| `PM_DB_FILE` | `<PM_DATA_DIR>/app.db` | 数据库文件绝对路径 |
| `PM_SEED_PASSWORD` | `demo1234` | 种子账号初始口令 |
| `PM_SQLITE_DRIVER` | 自动 | 强制指定驱动：`wasm` / `better-sqlite3` |

## 账号与权限

登录屏支持**邮箱密码登录**与**注册新账号**（注册后自动登录）。内置演示账号 `u01`–`u12` 口令统一为 `demo1234`，其中 `u09`（hangguanlan@qiming-tech.cn）是项目集经理 PMO。

| 角色 | 可见范围 | 项目信息 | 成员维护 | 任务编辑 | 成本金额 | 审批处理 |
| --- | --- | --- | --- | --- | --- | --- |
| `admin` / `pmo` | 全部项目 | 可直接修改 | 可 | 可 | 可 | 本人为审批人时 |
| `pm`（项目负责人） | 自己负责的项目 | 关键信息需提交变更审批 | 可 | 可 | 自己项目可见 | 本人为审批人时 |
| `member`（项目成员） | 参与的项目 | 只读 | 否 | 本人负责/参与的任务 | 不可见 | 否 |
| `viewer`（观察者） | 参与的项目 | 只读 | 否 | 只读 | 不可见 | 否 |

服务端对所有写操作做同样的角色校验，越权返回 `403`；未登录或会话过期返回 `401`，前端自动回到登录屏。

## 目录结构

```
.
├─ index.html            页面骨架、导航、登录屏容器
├─ styles.css            设计系统与全部组件样式
├─ mock.js               演示种子数据与 DB 内存查询工具（同时可作为服务端种子）
├─ api.js                PM_API 服务桩（读方法在内存计算，写方法可被后端接管）
├─ auth.js               本地模式账号体系（localStorage，兼作离线兜底）
├─ api-client.js         服务端模式接入层：探测、鉴权、bootstrap 覆盖、写操作切流
├─ components.js         通用组件（表格、抽屉、弹窗、Toast、图表等）
├─ views-*.js            各业务视图
├─ app.js                路由、外壳交互、启动流程
├─ server/
│  ├─ server.js          HTTP 入口：静态资源 + /api 路由分发
│  ├─ api.js             REST 接口与服务端权限校验
│  ├─ db.js              SQLite 数据层（三级驱动回退 + 建表 + 种子导入）
│  ├─ package.json       依赖与启动脚本
│  └─ data/app.db        运行期数据库（已 gitignore，含口令摘要不入库）
├─ build.sh / build.ps1  云托管构建脚本：装依赖并生成 dist/（Linux / Windows）
├─ run.sh / run.ps1      启动脚本：node server/server.js（读 PORT/HOST）
└─ qa-screenshots/       各轮验收截图归档
```

脚本加载顺序固定：`mock.js → api.js → auth.js → api-client.js → components.js → views-*.js → app.js`，全局命名空间为 `window.PM_DB / PM_API / PM_AUTH / PM_SERVER / PM_UI / PM_VIEWS / PM_APP`。

## 后端接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 服务探测，前端据此切换模式 |
| POST | `/api/auth/register`、`/api/auth/login`、`/api/auth/logout` | 注册 / 登录 / 退出（Bearer Token） |
| GET | `/api/me`、`/api/bootstrap` | 当前账号 / 一次性拉取共享数据（按可见项目过滤） |
| GET / POST | `/api/projects` | 项目列表 / 新建项目 |
| PATCH | `/api/projects/:id` | 修改项目（仅 PMO） |
| PUT | `/api/projects/:id/members` | 维护项目成员与角色 |
| POST | `/api/projects/:id/changes` | 提交关键信息变更审批 |
| POST / PATCH | `/api/tasks`、`/api/tasks/:id` | 新建 / 修改任务 |
| POST | `/api/tasks/:id/status`、`/schedule`、`/comments`、`/checklist/:itemId/toggle` | 状态流转 / 改计划 / 评论 / 清单勾选 |
| POST | `/api/approvals/:id/actions` | 同意或驳回（含代理审批校验） |

数据库表：`users`、`sessions`、`programs`、`projects`、`project_members`、`tasks`、`task_comments`、`approvals`、`delegations`、`audit_logs`、`app_meta`。业务实体采用「索引列 + data JSON」存储：索引列用于鉴权与过滤，JSON 保留原型完整字段。

## 安全说明

- 口令使用 Node 内置 `crypto.scrypt` 加盐摘要后入库，不保存明文
- 会话为随机 Bearer Token，有效期 7 天，退出即失效
- 服务端拒绝通过 HTTP 访问 `server/` 目录与 `*.db` 文件
- 内置演示账号共用口令 `demo1234`，仅用于演示，请勿用于真实业务环境

## 已知限制

- 跨用户**非实时**：他人改动需刷新页面或切回标签页时自动拉取
- 工时、成本、报表等只读分析仍由前端基于共享数据计算，未单独落库
- 云托管实例的文件系统是临时的，重新部署或实例重建会重置数据库；长期留存需外接数据库或持久卷
- 审批委托规则目前来自种子数据，未提供管理界面

## 数据基准日

演示数据以 **2026-12-24** 为「今天」，用于对齐里程碑、逾期与 SLA 口径。

## 参与与反馈

- 直接双击 `index.html` 或 `cd server && npm start` 即可复现，改动无需构建
- 欢迎提 Issue 描述使用场景或界面问题；提 PR 请保持「无框架、无构建、无 CDN」的约束

## 许可

本项目基于 [MIT License](LICENSE) 开源，可自由用于学习、二次开发与商业项目。
