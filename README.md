# dsh-bunny-coordinator

在 DSH 中实现 MiniMax Code Bunny 式的多工作线协调：一个协调者，多条独立任务会话，一个带并发上限的队列。

设计参考公开仓库 [MiniMax-AI/minimax-code](https://github.com/MiniMax-AI/minimax-code) 中的 Bunny 实现。

## 能力

- **工作线（Space）**：按事项分组，带目标、项目、关联会话与 `context.md` 简报；简报写入需要 revision，避免覆盖别人的编辑。
- **任务（Assignment）**：派发到独立会话执行，可追加指令、标记等待用户、恢复、评审、汇总（含交付物）、重试、取消、停止。
- **并发队列**：默认 20 个任务同时执行，可配置；超出按优先级与先来后到排队；等待用户的任务不占槽位；支持任务依赖。
- **协调者支持**：状态块、增量摘要、回合预算规则与自查工具、工作状态账本、长期记忆、Markdown 导出、备份与恢复。

## 安装

两种方式任选：

1. **本地目录**（开发时推荐）：在 DSH 的插件管理里选择添加本地目录 `D:\DSH  local\workspace\dsh-bunny-coordinator`。
2. **打包产物**：使用 `dist/local-bunny-coordinator-0.1.0.tgz`。

插件依赖 DSH 提供 `tools`、`commands`、`agents`、`systemPrompt` 四个服务。

## 配置

在 `cordis.patch.yml` 的插件行里配置：

| 键 | 默认 | 说明 |
|---|---|---|
| `dataDir` | `.bunny-coordinator` | 插件数据（JSON）与日志目录 |
| `maxActive` | `20` | 同时执行的任务上限 |
| `taskModel` | 宿主默认 | 派发会话使用的 `{ provider, model, reasoningEffort? }` |
| `requireVerdict` | `false` | 任务完成前是否必须有一条 `pass` 评审 |
| `roundBudget` | `true` | 是否启用回合预算规则 |
| `logLevel` | `info` | `debug` / `info` / `warn` / `error` |
| `coordinatorSessionId` | 无 | helper 完成后回报给哪个会话；不设则只返回启动信息 |

## 工具与命令

- 工具：`bunny_space_*`、`bunny_assignment_*`、`bunny_working_state_*`、`bunny_memory_*`、`bunny_state_view`、`bunny_round_step` / `_reset`、`bunny_export`、`bunny_backup`。
- 命令：`/space [space id]`、`/tasks [assignment id]`。

完整清单见 [docs/DETAIL.md](docs/DETAIL.md)。

## 开发

纯 ESM JavaScript，无构建步骤，需要 Node 22+。

```text
npm test          # 单元 + 集成测试（文件间串行，避免并行下的偶发失败）
npm run test:unit # 只跑单元测试
npm pack --pack-destination dist
```

## 文档

- [功能覆盖清单](docs/COVERAGE.md)
- [验证记录](docs/VERIFICATION.md)
- [交付报告](docs/REPORT.md)
- [阶段 3 设计](docs/PHASE-3-PLAN.md)

## 相关仓库

- [MiniMax-AI/minimax-code](https://github.com/MiniMax-AI/minimax-code)：Bunny 多工作线协调的参考实现。本项目只参考其设计，不是它的 fork。

## 状态

阶段 1 已完成；阶段 2 大部分完成；阶段 3（Web 面板）受验证环境限制未做。