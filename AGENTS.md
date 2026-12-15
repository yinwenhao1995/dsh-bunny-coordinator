# dsh-bunny-coordinator

DSH 插件:多工作线协调(Task spaces + Assignment 队列)。

## 去哪里找什么

| 找什么 | 去哪里 |
|---|---|
| 插件入口与组装 | `src/index.js` |
| 纯类型与状态机 | `src/domain/` |
| 持久化(JSON 仓库) | `src/store/` |
| 业务服务 | `src/service/` |
| 模型可调用的工具 | `src/tools/` |
| 斜杠命令 | `src/commands/` |
| 提示词片段 | `src/prompt/` |
| 日志 | `src/logger.js` |
| 单元测试 | `test/unit/` |
| 集成测试 | `test/integration/` |
| 测试辅助(临时目录等) | `test/helpers/` |
| 插件详情说明 | `docs/DETAIL.md` |
| 功能覆盖 / 验证 / 使用 / 交付报告 | `docs/COVERAGE.md` `docs/VERIFICATION.md` `docs/USAGE.md` `docs/REPORT.md` |
| 当前规模与状态快照 | `docs/STATUS.md` |

## 约定

- 纯 ESM JavaScript,无构建步骤;Node 22+。
- 领域逻辑不依赖 DSH API,便于单测。
- 运行数据写在插件数据目录,不写进会话日志。
- `PROJECT-CARDS.md` 由 Deep PTC 维护,不要手改。