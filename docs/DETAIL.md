# Bunny 协调器（dsh-bunny-coordinator）

把 MiniMax Code 里 Bunny 的多工作线协调模型搬进 DSH：一个协调者，多条独立任务会话，一个带并发上限的队列。

## 功能

- **工作线（Space）**：按事项分组，带目标、关联项目和 `context.md` 简报；简报用 revision 做乐观并发，过期写入会被拒绝并返回当前内容。
- **任务（Assignment）**：派发到独立会话执行，可追加指令、标记等待用户、恢复、评审、汇总、取消或停止。
- **并发队列**：默认最多 20 个任务同时执行（可配置），超出的按先来后到排队；等待用户的任务不占槽位。
- **评审门**：可要求任务完成前必须有一条 `pass` 评审结论。
- **工作状态账本**：记录跨事项的纠正、约束、未决问题与上下文缺口；关闭或取代保留历史。
- **长期记忆**：记录关于用户与其工作方式的持久事实。
- **增量摘要**：只把自上次以来任务板的变化送给协调者。
- **回合预算**：规则层按 Bunny 的计数方式限制主对话轮次（派发任务不计数）。

## 工具

| 工具 | 作用 |
|---|---|
| `bunny_space_list` / `_create` / `_update` | 工作线的增删改查 |
| `bunny_space_context_read` / `_write` | 读写简报 |
| `bunny_space_link_session` | 把会话归属到工作线 |
| `bunny_space_archive` | 归档或恢复工作线（不删除数据） |
| `bunny_assignment_create` | 派发任务 |
| `bunny_assignment_send` | 追加指令 |
| `bunny_assignment_summary` | 记录结论并完成 |
| `bunny_assignment_review` | 评审结果（pass / fail） |
| `bunny_assignment_wait` / `_resume` | 标记等待用户 / 恢复排队 |
| `bunny_assignment_cancel` / `_stop` | 取消 / 停止当前轮 |
| `bunny_assignment_retry` | 重新排队失败或停止的任务 |
| `bunny_assignment_list` / `_events` | 查看任务与事件历史 |
| `bunny_assignment_digest` | 自上次以来的变化 |
| `bunny_state_view` | 协调者状态块 |
| `bunny_working_state_add` / `_list` / `_close` | 工作状态账本 |
| `bunny_memory_add` / `_list` | 长期记忆 |
| `bunny_round_step` / `_reset` | 回合预算自查 |
| `bunny_export` | 导出全部状态为 Markdown |
| `bunny_backup` | 备份、列出、恢复插件数据 |

## 命令

- `/space [space id]`：列出工作线，或查看某个工作线及其简报。
- `/tasks [assignment id]`：列出任务，或查看某个任务的事件与回传内容。

## 数据

插件数据默认写在当前工作目录的 `.bunny-coordinator/` 下（JSON 文档），可用配置 `dataDir` 改到别处。数据不进会话日志，备份在 `.bunny-coordinator/backups/`。

## 限制

- 需要 DSH 提供 `tools`、`commands`、`agents`、`systemPrompt` 服务。
- Web 面板尚未实现（见 `docs/PHASE-3-PLAN.md`）。
- 单元与集成测试共 61 项通过；在虚拟 DSH 中已验证可加载（目录与 `.tgz` 两种形态），真实会话中的工具调用尚待验证。