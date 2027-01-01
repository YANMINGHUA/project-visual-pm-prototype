# 零构建单页应用如何平滑长出真后端：一次不重写前端的架构改造实录

> 一个用原生 HTML/CSS/JS 写的项目管理系统，13 个业务视图、零构建、零框架。需求从「演示原型」变成「多人共享的真系统」时，我没有重写前端，而是用三层改造让它接上了 Node + SQLite 真后端。这篇文章讲清改造的每一个决策点和踩过的坑。
>
> 代码仓库：https://github.com/YANMINGHUA/project-visual-pm-prototype

## 一、起点：为什么敢用零构建写一个正经系统

这个原型的目标很明确：**任何人拿到仓库，双击 `index.html` 就能跑完整业务**。不装 Node、不装依赖、不连网络。

这个约束直接决定了技术选型：

- 不用 React/Vue —— 需要构建链，破坏"双击即开"；
- 不用 CDN —— 内网演示环境经常连不上公网；
- 不引入 npm 依赖 —— 前端零依赖，只用浏览器原生能力。

代价是明确的：没有组件生命周期、没有响应式、没有类型检查。但对一个以**信息密度和流程完整性**为核心的项目管理界面来说，这些代价可以接受——页面大部分内容是表格、看板、甘特图、抽屉和弹窗，用「字符串模板 + 事件委托」反而更直接。

真正需要提前设计的，不是 UI 怎么组织，而是**将来接后端时，怎么不重写这 13 个视图**。

## 二、架构关键：把「数据通道」抽成一层

第一版就强制了一条纪律：**视图层只能通过 `PM_API` 拿数据、改数据，不许直接操作内存数组。**

全局只有几个命名空间：

```js
window.PM_DB    // 内存数据（种子数据 + 用户操作结果）
window.PM_API   // 视图唯一可用的数据入口
window.PM_AUTH  // 身份与权限判定
window.PM_UI    // 通用组件
window.PM_VIEWS // 各业务视图
window.PM_APP   // 路由与外壳
```

`PM_API` 大约 100 个方法，签名全部是「业务语义」而不是「HTTP 语义」：

```js
API.createProject({ name, programId, start, end, budget })
API.createTask({ projectId, title, ownerId, due })
API.setTaskStatus(taskId, 'in_progress')
API.saveProjectMembers(projectId, { memberIds, memberRoles })
API.actApproval(approvalId, 'approve', comment)
```

所有方法都返回 Promise，第一版内部是 `setTimeout` 模拟 240~720ms 的随机接口延迟——这一点很关键，**视图从第一天起就是"异步拿数据"的写法**，后来换成真 `fetch` 时，调用方一行都没改。

这条纪律是整个改造能成立的前提。如果当初视图里到处是 `DB.tasks.filter(...)`，后面就没有平滑可言了。

不过说实话，第一版并没有做到 100% 干净：视图里仍有大量只读查询直接读 `DB.tasks`、`DB.projects`。这个"技术债"在改造时反而变成了设计依据，见下一节。

## 三、第一个真问题：视图直接读内存数组，数据从哪来？

接后端时最直接的方案是：把每个视图的读操作也改成接口调用。但那意味着 13 个视图、几十处读点全部重写，改造量爆炸。

我选了另一条路：**整包拉取 + 原地覆盖**。

`GET /api/bootstrap` 一次性返回当前账号可见的全部数据：

```json
{ "me": {...}, "users": [...], "projects": [...], "tasks": [...],
  "comments": {...}, "approvals": [...], "meta": {...} }
```

前端拿到后，直接覆盖内存 DB。这里有个必须注意的细节——**不能重新赋值，只能原地改**：

```js
function replaceArray(target, src) {
  target.length = 0;
  src.forEach(function (item) { target.push(item); });
}

function applyBootstrap(data) {
  replaceArray(DB.users, data.users);
  replaceArray(DB.projects, data.projects);
  replaceArray(DB.tasks, data.tasks);
  // ...
}
```

原因：视图和工具函数在脚本加载时可能已经捕获了数组引用（比如 `DB.projectMemberIds` 内部闭包持有的就是那个数组）。一旦 `DB.tasks = [...]` 重新赋值，旧引用还在，视图就会读到过期数据，而且这种 bug 极难排查——页面不报错，只是数据"偶尔不对"。

对象映射更麻烦。评论数据是 `{ taskId: [评论...] }` 的结构，闭包持有的是对象本身，所以必须清空键位而不是换对象：

```js
Object.keys(DB.comments).forEach(function (k) { delete DB.comments[k]; });
Object.keys(data.comments).forEach(function (k) { DB.comments[k] = data.comments[k]; });
```

**经验：任何"用服务端数据覆盖前端内存"的方案，第一个要确认的就是引用是否被别处持有。**

## 四、第二个问题：怎么知道该用哪种模式？

前端要同时支持两种部署形态：

- 有人起了后端 → 服务端模式，数据共享；
- 静态托管 / 双击打开 → 本地模式，数据存 localStorage，功能不减。

判断逻辑放在启动阶段，只有两个分支：

```js
function probe() {
  if (location.protocol === 'file:') return Promise.resolve(false);  // 双击打开必然无后端
  var ctrl = new AbortController();
  var timer = setTimeout(function () { ctrl.abort(); }, 1800);       // 必须有超时
  return fetch('api/health', { cache: 'no-store', signal: ctrl.signal })
    .then(function (res) {
      clearTimeout(timer);
      if (!res.ok) return false;
      return res.json().then(function (d) { return d.mode === 'server'; });
    })
    .catch(function () { clearTimeout(timer); return false; });
}
```

三个细节值得说：

1. **必须有超时**。静态托管上访问不存在的 `/api/health` 时，有的 CDN 会返回 200 的 HTML 兜底页，`res.json()` 抛错才走降级；但如果对方只是慢，没有超时就会白屏卡住。
2. **用相对路径 `api/health`**，不用 `/api/health`。这样同一个前端既能部署在域名根路径，也能挂在子路径下。
3. **`file://` 直接短路**，省掉一次必然失败的请求（还会在控制台留红字）。

启动顺序也跟着改：先探测 + 拉数据，再渲染。

```js
function boot() {
  var ready = PM_BOOT && PM_BOOT.init ? PM_BOOT.init() : Promise.resolve();
  Promise.resolve(ready).catch(function () {}).then(function () {
    bindShell();
    route();                 // 此时 DB 已是服务端数据
    if (!Auth.isLoggedIn()) showLogin('login');
  });
}
```

这里踩过一个坑：最初是先 `route()` 再异步拉数据，结果每次刷新页面都会先闪一下本地种子数据（10 个假项目），然后才变成真实数据。视觉上像"数据错乱"，所以改成先 await 再渲染。

## 五、第三个问题：写操作怎么切流，而不碰视图？

视图调用 `API.createTask(...)`，我不想去视图里加 `if (serverMode)`。做法是**装饰器包裹**：加载完原有实现后，用一层包装替换掉写方法。

```js
function serverize(name, fn) {
  var base = API[name];              // 先记住本地实现
  API[name] = function (a, b, c) {
    if (!isServer()) return base.apply(API, arguments);   // 本地模式：原样回落
    return fn.call(API, a, b, c);                          // 服务端模式：走真接口
  };
}

serverize('createTask', function (data) {
  return request('POST', 'tasks', data).then(function (res) {
    return mergeTask(res.task);      // 把服务端返回的实体合并回本地内存
  });
});
```

两个配套设计：

**1）服务端返回实体，而不是 `{ok:true}`。** 因为服务端负责生成 ID、WBS 编号、创建时间这些字段，前端必须拿到"权威版本"再更新内存，否则本地和服务端会不一致（比如前端自己算的 WBS 编号和别处并发新增的冲突）。

**2）合并时用"全量替换对象字段"，而不是 `Object.assign`。** 后者删不掉服务端已经移除的字段。正确写法是先删本地有、服务端没有的键，再整体覆盖。

这一层还顺带解决了"哪些操作该走后端"的边界问题：**只有写操作走后端，只读分析仍在本地算**。工时统计、成本核算、报表聚合这些逻辑有几千行，全部搬上服务端既没必要也没收益——它们都是基于已加载数据的纯函数。

## 六、第四个问题：身份和权限必须做两遍

原型阶段的权限判定在 `PM_AUTH` 里，纯前端、可被绕过——这在原型阶段完全没问题，接真后端后就必须再实现一遍。

两边口径必须**同构**：

```js
// 前端 PM_AUTH.projectRole 与后端 roleOf 必须算出同样的结果
function roleOf(user, project) {
  if (isPMO(user)) return 'pmo';                              // 项目集经理：全量
  if ((project.pmId || project.ownerId) === user.id) return 'pm';  // 项目负责人
  var explicit = (project.memberRoles || {})[user.id];
  if (explicit === 'none') return null;                        // 已被移出
  if (explicit === 'viewer') return 'viewer';                  // 观察者：只看
  if (explicit === 'pm') return 'pm';
  if ((project.memberIds || []).indexOf(user.id) >= 0) return 'member';
  return null;
}
```

为什么强调"同构"？因为**如果两边口径不一致，会出现最糟糕的那类 bug：按钮能点，点了报 403。** 用户以为系统坏了。所以前端判定和后端判定必须来自同一套规则，宁可两处重复代码，也不要"前端宽松、后端严格"。

几个接口语义约定，让前端处理变得简单：

| 状态码 | 含义 | 前端行为 |
| --- | --- | --- |
| `401` | 未登录 / 会话过期 | 清本地 token，回登录屏 |
| `403` | 已登录但越权 | 原样提示服务端文案 |
| `409` | 状态冲突（如审批已被处理） | 提示后刷新该条数据 |

另外，登录失败**不要用 401**。返回 `401` 会触发全局的"会话过期"处理流程，把用户踢回登录屏——而其实他只是密码打错了。这类接口我统一返回 `200 + {ok:false, error:"..."}`，与前端原有契约一致。

## 七、第五个问题：数据模型怎么既忠实又不失控

原型数据有两个特点：字段多、演进快。一个任务对象有 25+ 字段（WBS 编号、依赖、清单、标签、同步状态……），一个月内改了三版。

如果按教科书范式拆成十几张表，每次原型加个字段都要写迁移脚本，改造成本会全部消耗在数据层上。

最终采用折中方案：**索引列 + data JSON**。

```sql
CREATE TABLE tasks (
  id         TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,   -- 鉴权 / 过滤用
  parent_id  TEXT,
  owner_id   TEXT,
  status     TEXT,
  due        TEXT,
  data       TEXT NOT NULL,   -- 完整实体，含所有原型字段
  updated_at TEXT
);
CREATE INDEX idx_tasks_project ON tasks(project_id);
```

- 需要被查询、过滤、鉴权的字段（`project_id`、`owner_id`、`status`）单独建列，服务端权限检查只查这些列；
- 其余字段整包塞进 `data`，读取时 `JSON.parse` 还原，前端视图拿到的是和原型完全一样的对象。

这**不是**通用方案，但在这个阶段是最优解：改造期间前端零改动，后续加字段只需要改前端。

唯一没有走 JSON 的是**项目成员**——它是"多人共享"的核心事实，必须能独立查询和去重：

```sql
CREATE TABLE project_members (
  project_id TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  role       TEXT NOT NULL,   -- pm / member / viewer / none
  PRIMARY KEY (project_id, user_id)
);
```

读取项目时再投影成前端熟悉的结构（`memberIds` + `memberRoles`），写入时反向拆解。**一张表只做一件事，但对外暴露的形状由老前端决定。**

## 八、第六个问题：部署环境的现实

这里遇到的情况最能说明"真后端"和"能跑的后端"之间的差距。

**1）运行时可能没有 `node:sqlite`。** 内置 SQLite 是 Node 22.5 才有的，而不少托管环境的运行时是 Node 20。用 `better-sqlite3`？它需要原生编译，在托管构建容器里下载预编译二进制经常失败。

最终的方案是三级驱动回退：

```js
function openDatabase(file) {
  try { return new (require('node:sqlite').DatabaseSync)(file); } catch (e) {}
  try { return new (require('better-sqlite3'))(file); } catch (e) {}
  // 纯 WASM，无原生编译，Node 20 也能跑
  return wrapWasm(new (require('node-sqlite3-wasm').Database)(file));
}
```

WASM 版的 API 与 `better-sqlite3` 高度相似，但有个坑：它不接受多参数绑定，只接受数组。

```js
s.run(['a', 1, 'x'])   // 正确
s.run('a', 1, 'x')     // 静默丢弃后续参数，值全变 null
```

第二种写法不报错、不抛异常，只是**数据悄悄变空**——这类静默失败比报错可怕得多。所以我在适配层统一把参数转成数组，让上层代码可以继续用 `stmt.run(a, b, c)`。

**2）产物目录可能只读。** 云托管的构建产物目录往往不可写，SQLite 建库会直接失败。解法是启动时探测可写性，不行就落到系统临时目录：

```js
if (!ensureDir(path.dirname(DB_FILE))) {
  DB_FILE = path.join(os.tmpdir(), 'blueprint-pm-data', 'app.db');
  ensureDir(path.dirname(DB_FILE));
}
```

代价要说清楚：临时目录意味着**实例重启数据就没了**。这是当前部署形态的已知限制，不是被忽略的问题。

**3）监听地址要对。** 托管平台的探活走容器网络，监听 `127.0.0.1` 会被判定为不健康。默认值必须是 `0.0.0.0`，端口读 `PORT` 环境变量。

## 九、怎么证明它真的能跑

原型阶段"看着对"就够了，接后端后必须有可复现的证据。我用了三层：

**1）接口脚本化验收**（20 条断言）。不是只测 happy path，重点覆盖异常分支：

```
PASS | 未登录访问 bootstrap → 401
PASS | 错误密码被拒绝（200 + ok:false）
PASS | 新账号看不到无关项目（读过滤）
PASS | 新账号越权维护他人项目成员 → 403
PASS | 非审批人处理审批 → 403
PASS | 重复处理被拒绝 → 409
PASS | 退出登录后 token 失效 → 401
```

**2）浏览器端到端**。真实操作路径：注册 → 建项目 → 加成员 → 建任务 → 刷新 → 退出 → 被加的成员登录看到数据。同时要求 **Console 全程无报错**。

这里有个小插曲：Console 一直有两条 404，查下来是缺 favicon，浏览器自动请求 `/favicon.ico`。补一个 data URI 图标后清零——**"Console 干净"是可以做到的标准，不要习惯性忽略红字。**

**3）直接查数据库行数**。不信前端显示，直接开库数：

```
users 15 / sessions 6 / projects 11 / project_members 28 / tasks 103 / audit_logs 22
```

数据库里有数据、接口能读回、页面能显示，三者一致才算通。

## 十、复盘：什么做对了，什么下次不这么做

**做对的三件事：**

1. **从第一天就把数据通道收成一层。** 100 个业务方法、全部返回 Promise，这是后面"不重写视图"的全部本钱。
2. **覆盖内存时坚持原地修改。** 保住了所有闭包引用，省掉一类极难排查的玄学 bug。
3. **模式探测放在渲染之前。** 用户永远看不到"假数据闪过"的瞬间。

**付出的代价（诚实版）：**

1. **内存里有两份状态。** 服务端写成功但本地合并失败时，页面会短暂不一致，刷新即好。非实时协作系统都躲不过这个，要彻底解决得上推送或轮询。
2. **权限规则写了两遍。** 前端一遍求体验，后端一遍求安全。将来一定要加一条约束测试，防止两边漂移。
3. **读过滤口径也要写两遍。** 服务端按可见项目过滤任务，前端也有一套同样的可见性计算。同一个 bug 会以两种形态出现。

**如果下一步要上生产，优先级是这样：**

1. **存储持久化**（换外置数据库或挂载卷）——数据会丢的系统不能叫系统；
2. **实时同步**（SSE 或轮询 + 增量接口）——共享数据不刷新看不到，协作体验是断的；
3. **把工时/成本/报表的聚合下沉到服务端**——前端算 N 个项目没问题，算 N 千个就要分页和预聚合了。

## 结语

这次改造最反直觉的一点是：**让前端不重写的关键，不是后端设计得多好，而是前端第一天有没有留缝。**

如果原型阶段图省事，让视图随手读内存、随手改数组，那么接后端时就只有两条路——要么全量重写，要么在后端面前糊一层脆弱的兼容代码。

留缝的成本是几条纪律：调用只走一层、异步入口、权限做成函数而不是散落在模板里。收益是这次改造前端只新增了一个接入层文件，13 个视图一行未动。

仓库地址（MIT 开源，欢迎拍砖）：https://github.com/YANMINGHUA/project-visual-pm-prototype

在线体验（后端版，可直接注册）：https://37t9pek8a7u3ta48jm7.traesite.cn
