# 交付报告：dsh-bunny-coordinator

把 MiniMax Code 里 Bunny 的多工作线协调模型做成 DSH 插件。参考实现是公开仓库 [MiniMax-AI/minimax-code](https://github.com/MiniMax-AI/minimax-code)。

## 已完成

- **工作线（Space）**：创建、列出、改名/改目标、关联会话、`context.md` 简报读写（带 revision 的乐观并发）。
- **任务（Assignment）**：派发到独立会话、追加指令、标记等待/恢复、评审、汇总（含交付物）、重试、取消、停止、按工作线过滤、读事件历史。
- **并发队列**：默认 20 个同时执行，可配置；超出按先来后到；等待用户的任务不占槽位。
- **协调者支持**：状态块、增量摘要、回合预算计数规则与自查工具、工作状态账本、长期记忆、Markdown 导出、备份恢复、分级文件日志。
- **辅助子代理**：`explore`（只读调查）与 `verify`（核验说法），不占任务队列。
- **DSH 集成**：Cordis Host 插件、工具与命令注册、系统提示片段。

## 验证

- `npm test`：**79/79 通过**（单元 + 集成）。
- 虚拟 DSH：目录形态与 `.tgz` 形态都成功加载，`dsh.log` 无插件错误。

## 未完成

- **Web 面板**（阶段 3）：当前会话没有可驱动界面的验证工具，未实现，设计见 `docs/PHASE-3-PLAN.md`。
- **真实会话中的工具调用**：虚拟 DSH 只验证了加载，没有在会话里由模型实际调用 `bunny_*` 工具。
- **回合预算的自动拦截**：计数规则与 `bunny_round_step/reset` 自查工具可用，但自动拦截需要宿主 step 事件契约，尚未接入。
- **Web 面板的界面验证**：需要能驱动页面的虚拟 DSH 环境。

## 安装

在 DSH 的插件管理里添加本地目录：

```text
D:\DSH  local\workspace\dsh-bunny-coordinator
```

或使用打包产物 `dist/local-bunny-coordinator-0.1.0.tgz`。

## 数据位置

默认在当前工作目录的 `.bunny-coordinator/`（JSON 文档），可用插件配置 `dataDir` 改变。