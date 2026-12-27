# 引序（Exec Graph）开发规范

本文件是本仓库的项目级工程约定。修改代码前先阅读相关领域的现有实现，保持内部接口与数据一致；不要回退无关的工作区改动。

项目处于持续迭代的新版本阶段，不兼容不存在的旧版本。修改接口、字段、模型、路由或交互时，直接同步实现、测试和文档，不增加旧字段别名、双写、旧路由或兼容分支；仅保留本文件或迁移机制明确要求的历史数据库迁移。

接口契约以当前代码、测试及 `doc/api-request-contract.md`、`doc/backend-write-contract.md`、`doc/backend-external-contract.md` 为准；改动接口或核心术语时同步更新对应文档，未接入的端点不能视作已完成。

## 防长静默与分步执行约束

- 避免单轮超长发散思考：不要在推理阶段穷举假设或复述完整代码，有疑问优先读文件或运行命令验证。
- 大任务分步推进：涉及多文件或复杂改动时先列出简短步骤，每步完成 1–2 个小改动并及时汇报进展。
- 控制单次写入粒度：单次文件写入或编辑尽量控制在 80–100 行以内；大文件先搭骨架再分批补充。
- 调研分小批次：查阅大量文件时分批读取并输出阶段性发现，保持交互节奏紧凑。

## 产品术语与权威模块地图

面向用户的文案、代码目录与数据库表必须对齐，避免新旧两代概念混用：

| 产品概念 | 中文文案 | 图标（Lucide） | 标题/正文上限 | 权威后端目录 & 数据表 | 权威前端目录 |
| :--- | :--- | :--- | :---: | :--- | :--- |
| 引文图 | 引文图 | `Waypoints` | 32 字 / 简介 512 字 | `application/graph` / `graphs` | `entities/graph`, `widgets/graph-detail` |
| 问题 | 问题 | `Target` | 64 字 / 规则 2048 字 | `application/problem` / `graph_problems` | `entities/problem`, `widgets/problem-detail` |
| 观点 | 观点 | `Lightbulb` | 64 字 / 正文 16384 字 | `application/expression` / `expressions` | `entities/expression`, `widgets/expression-composer` |
| 行动 | 行动 | `Footprints` | 64 字 / 正文 8192 字 / 9 图 | `application/personalaction` / `actions` | `entities/personal-action`, `widgets/personal-action-*` |
| 引用/活跃 | 引用 / 最近活跃 | `Link2` / `Clock` | 引用理由 256 字 | `expression_citations` / `catalogue` | `widgets/citation-list`, `widgets/profile` |

- **遗留隔离原则**：早期节点树相关代码（后端 `application/action`、`action_nodes`、`agreement`；前端 `widgets/action-posts`、`widgets/agreement-groups`、`entities/action/model/legacy-types.ts`）属于待清理遗留区。新功能禁止继续向遗留目录或无关目录（如把普通编辑器堆进 `widgets/ai`）新增文件；触达同类功能时优先向权威领域目录迁移。

## 后端结构与职责

- `backend/cmd` 只保留进程启动入口；`backend/internal/bootstrap` 是唯一组合根（配置、DB/Redis/外部客户端、仓储、service、HTTP server），其他层不得自行组装依赖。
- `backend/internal/application/<domain>` 实现用例、业务规则、事务边界与领域 DTO，不得依赖 `net/http`、Gin 或前端结构。
- `backend/internal/infrastructure` 实现数据库、Redis、邮件、对象存储、AI 等外部能力；SQL 与 GORM 查询只允许出现在 `persistence` 仓储中。
- `backend/internal/http/endpoint/<domain>` 只做 HTTP 适配（绑定、鉴权提取、调用 service、映射错误、写响应），复用 `endpoint/common`，不得直接写 SQL 或管理事务。
- `backend/internal/http/router` 是路径、HTTP 方法与路由分组的唯一所有者；每条路由上方用中文注释说明业务功能。
- `backend/internal/shared` 仅放无业务归属的纯能力（`constants`、`id`、`fault`、`textinput`、`timezone`）。超时、字数/分页/图片上限、重试次数等固定值统一沉淀到 `internal/shared/constants`。

## HTTP、数据与配置

- API 仅使用 `GET`（筛选放 query）和 `POST`（状态变更放 JSON，文件上传可用 `multipart/form-data`），路径统一 `/api/commands/<领域>/<动作>` 或 `/api/commands/<领域>/<资源单数>/<动作>`，不用通配路径、路径参数、`PATCH` 或 `DELETE`。
- 统一返回 `{"code": 0, "msg": "", "data": ...}`；业务错误用 `internal/shared/fault` 由顶层统一映射，基础设施错误带上下文上抛，禁止静默吞错。
- 读接口按「领域 + 单数资源 + 动作」命名，统一为 `getInfo`（详情/统计）与 `getList`（列表/分页）；写接口用 `create`、`update`、`delete`、`set`。接口面向资源而非前端 Tab 状态，单端点只返回一种资源。
- MySQL 表内部用自增 `id` 作主键，对外只暴露稳定 UUID；表间关联用目标资源 UUID，不建数据库外键也不让 ORM 生成外键，关联一致性由 application 事务保证，查询索引显式定义。表结构通过有版本记录的 Go/GORM 迁移命令执行，禁止 API 启动时 `AutoMigrate`。
- 请求/响应 DTO 放在所属领域 `dto.go` 或紧邻 handler 文件，命名表达业务（如 `CreateActionInput`、`ActionView`），不用 `map[string]any` 承载稳定业务模型。导出类型/函数/包需有准确注释，面向用户的文案用中文，标识符与字段保持英文；配置键使用中性能力名（如 `objectStorage`、`database`）。

## 前端架构与代码拆分

- 严格遵守 `app -> pages -> widgets -> features -> entities -> shared` 单向依赖（由 ESLint 校验）；低层不得反向依赖高层，跨界面的稳定纯逻辑下沉到对应 `entities/<domain>/lib` 或 `shared/lib`。
- `app` 放壳层与顶层路由分发，`pages` 只读路由参数并编排 widget，不直接堆砌业务流程；`App.tsx` 不应持续膨胀，新增页面路由参数或返回链路逻辑优先抽离独立 helper/hook。
- **文件与组件拆分红线**：单文件超过 ~350 行或组件 props 超过 15 个时，新增功能前先拆分——算法/几何/动效/文本处理等无 DOM 依赖逻辑抽成纯 `.ts` 模块并配单测，视图按独立业务区块拆分，不要为了行数机械切碎同一事务流程。
- HTTP 请求统一走 `shared/api/client.ts`，领域请求放 `entities` 或 `features` 的 `api/`；认证态由 `features/auth/model/auth-store.ts` 管理，服务端业务事实由 TanStack Query 管理（透传 `AbortSignal`、按领域失效/更新缓存），不复制远端数据到全局 store；隐藏页面用 `enabled: active` 避免无效请求，切换 Tab 保留已提交条件、分页与滚动位置。
- 显式返回 JSX 统一使用 `return (`（与左括号同行），JSX 下一行缩进，结束 `)` 单独一行；固定尺寸 UI 组件（头像、图标按钮、缩略图等）在组件内用明确尺寸映射，不与 `size-fit` / `w-fit` 混用；Tailwind 全局 reset 放 `@layer base`。
- **React StrictMode 与动效铁律**：凡使用 `requestAnimationFrame`、`setTimeout`、`IntersectionObserver` 或 `ResizeObserver` 配合 `ref` 驱动的动效，cleanup 必须同步复位控制 ref（例如 `cancelAnimationFrame` 后立刻置 `rafRef.current = null`），且严禁在多轴弹簧/状态推进中用 `||` 短路导致后续轴漏步，保证开发模式 StrictMode 二次挂载 100% 幂等。

## 全站 UI 与交互不变量

为避免跨迭代风格漂移，新增或改造页面必须遵循以下全站共识：

- **配色与主题**：全站统一单套「学术靛蓝」语义色板（明/暗主题通过 CSS 变量切换），不额外引入多套配色方案；重构结构时不同时混入无审批的视觉改版。
- **导航与操作控件**：二级详情页与写作页统一使用左侧外挂图标 `BackButton`（对齐 `-left-[42px]` / `right-full mr-2.5`）与 `66px` 顶栏基线；主新建操作统一使用 `.pill-action-button`；列表排序下拉严格限制为 **2 个四字选项**；标题长度上限与上表保持一致。
- **视口锁定与滚动条**：一级列表页（我的/主页、发现、关注、设置）与写作/图谱工作台在桌面端锁定视口（`h-dvh` + `overflow-y-clip`），顶栏与筛选区固定、仅内容区内部滚动；整页列表滚动容器使用 `.list-scroll`（防滚动条压字且不撑宽页面），卡片/弹窗内部滚动使用 `.thin-scroll`。
- **视角与空态规范**：本人视角空白模块保留冷启动引导；第三方访客视角下无数据的展示模块直接隐藏，全空主页合并渲染唯一第三人称落位态；所有列表 Tab 必须区分「加载中 / 加载失败可重试 / 空数据」，不得将接口报错误显为空状态。
- **交互与语义细节**：源码不手写 `aria-*`、`role` 与 SVG `focusable`，状态样式用 `data-*`，图标按钮提示用 `title` 或 `Tooltip`；保留原生 HTML 语义、表单 `label`、图片 `alt`、键盘 `tabIndex` 与焦点返回；列表内正文、用户资料、图链接、缩略图各司其职，避免嵌套按钮与点击冒泡误跳。

## 验证与测试

- **反脆弱测试原则**：优先测试可观察行为、业务边界与纯逻辑模块（排序、过滤、权限、视角空态、光标/弹簧纯算法）；**禁止**在测试中硬编码大段易变的 Tailwind utility class 字符串，定位元素优先使用可见文案或稳定 `data-*` 属性。
- **后端验证**：改动后至少运行 `gofmt -w <改动文件>`、`go test ./...`、`go vet ./...`；涉及事务、权限、并发时启用 `EXEC_GRAPH_INTEGRATION=1` 跑真实 MySQL/Redis 集成验证。
- **前端分级验证**：
  - 每次前端改动至少运行 `cd frontend && bunx tsc -b --noEmit && bun run lint && bun run build`；
  - 涉及状态管理、共享逻辑、纯算法或组件结构改动时同步运行 `cd frontend && bun run test`（`test:graph` 不能代替全量测试）；
  - 涉及动效、视口滚动、悬浮联动或可见布局变化时，补充真实浏览器实页冒烟验证（确认 0 控制台报错与实际渲染无遮挡/裁切）。
- 提交前运行 `git diff --check`。

## 提交

- Git 提交说明必须使用中文：标题概括本次改动，正文说明原因、影响范围与验证结果；允许使用 `feat:`、`fix:`、`refactor:`、`style:`、`chore:` 前缀，前缀后标题与正文须为中文。
