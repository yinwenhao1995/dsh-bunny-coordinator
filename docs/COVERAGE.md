# Bunny 功能覆盖清单

对照 MiniMax Code 仓库中的 Bunny(0.8.5)与 DSH 的现有能力。状态说明:

- **已做**:本插件已实现并在本地验证。
- **部分**:机制已对齐,但范围更窄。
- **后续**:计划在阶段 2/3 做。
- **不重写**:应当复用 DSH 自身实现,而不是在插件里重造。
- **不做**:DSH 没有对应概念,或对结果没有帮助。

| # | Bunny 能力 | DSH 对应 | 状态 | 原因 |
|---|---|---|---|---|
| 1 | 主对话人格与协作原则(`system-prompt.md`) | `ctx.systemPrompt.section()` | 部分 | 一段协调者提示词已接入;完整人格文本后续 |
| 2 | Space 工作线与 `context.md` 简报 | 插件 JSON 存储 + 命令 | 已做 | `bunny_space_*` 五个工具 + `/space` |
| 3 | 会话归属某个 Space | 插件记录 | 后续 | 需要与 DSH 会话生命周期挂钩 |
| 4 | Assignment 派发(`assignment_create`) | `ctx.agents.create` + `followup` | 已做 | `bunny_assignment_create` |
| 5 | 追加指令(`assignment_send`) | `followup` / 队列 | 已做 | `bunny_assignment_send` |
| 6 | 结论回写(`assignment_summary`) | 插件记录 | 已做 | `bunny_assignment_summary`,可附交付物清单 |
| 7 | 取消 / 停止 | `agent.cancel` | 已做 | `bunny_assignment_cancel` / `_stop` |
| 8 | 并发槽位与 FIFO 排队(20) | 插件 `QueueService` | 已做 | 上限可配置,默认 20;等待态不占位 |
| 9 | 任务报告回传与唤醒 | `ctx.agents.get` + `followup` | 已做 | 轮次结束记录事件,并把报告送回派发它的会话 |
| 10 | 评审门与 verdict(`verdict-*`) | 插件评审记录 + 完成门 | 部分 | `bunny_assignment_review` 已实现;verdict 唤醒回合后续 |
| 11 | 工作状态账本(`working_state`) | 插件存储 + 工具 | 已做 | 新增、取代、关闭、事件去重;提示词注入后续 |
| 12 | 回合预算(3 轮提醒 / 6 轮阻止) | 计数规则 + 自查工具 | 部分 | `bunny_round_step/reset` 可用;自动拦截需宿主 step 钩子 |
| 13 | 增量状态投递(`delivery baseline`) | 插件存储 | 已做 | 基线 + 差异摘要工具 `bunny_assignment_digest` |
| 14 | 记忆管道(`memory/`) | 插件记忆存储 + 工具 | 部分 | `bunny_memory_add/list` 已实现;lint 与自动触发后续 |
| 15 | 分段上下文压缩 | DSH 自身 compaction | 不重写 | 宿主已有,插件不应重造 |
| 16 | 交付物库与 `/library` | Web slot / 产物列表 | 后续 | 阶段 3 |
| 17 | TUI 命令 `/space` `/tasks` | `commands.register` | 已做 | DSH 是 Web GUI,命令语义保留 |
| 18 | `/new-bunny` 新对话片段 | 新会话 | 后续 | 阶段 3 |
| 19 | 模型预设(协调者/任务模型) | Config.taskModel → 派发会话的 agentOptions | 部分 | 任务模型可配置;协调者模型由会话自身决定 |
| 20 | 权限模式(`follow/default/auto/bypass`) | DSH 沙箱与审批 | 不重写 | 复用宿主权限,不另造一套 |
| 21 | 辅助子代理 `explore` / `verifier` | 插件 helper 服务 | 部分 | `bunny_explore` / `bunny_verify` 已实现;独立评审回合后续 |
| 22 | 定时任务与自提醒 | `schedule_create` / `schedule_edit` | 部分 | DSH 已提供,插件只需对接 |
| 23 | 项目注册(`project_list`) | DSH 工作区/项目卡 | 不重写 | 宿主已管理项目 |
| 24 | SQLite 账本、迁移、步快照 | 插件 JSON 存储 | 部分 | 语义对齐,不用 SQLite;阶段 2 加事件表快照 |
| 25 | 备份 / 恢复(`bunny-backups`) | 文件复制 | 已做 | `bunny_backup` 工具:create/list/restore |
| 26 | IM 绑定、消息表情、已读状态 | DSH 无 | 不做 | DSH 没有对应概念 |
| 27 | 遥测(`telemetry/*`) | 无 | 不做 | 对插件结果没有帮助 |

## 阶段划分

- **阶段 1(已完成)**:Space 工作线 + 简报、Assignment 派发/追加/汇总/取消/停止、基础队列、`/space` 与 `/tasks`。
- **阶段 2(基本完成)**:工作状态账本、增量投递、评审门、等待/恢复、记忆管道、备份恢复、回合预算规则与自查、报告回传、辅助子代理(`explore`/`verify`)已完成;自动拦截待宿主 step 契约。
- **阶段 3**:Web 面板与交付物库;需要能验证界面的环境。