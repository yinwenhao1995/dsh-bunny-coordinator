# 使用指南

下面是最常见的几条流程。工具名都以 `bunny_` 开头，参数在各自 schema 里有说明。

## 1. 开一条工作线并派发任务

```text
bunny_space_create { name: 'Bunny 协调器', goal: '把多工作线收进一个入口' }
bunny_assignment_create {
  space_id: '<上一步返回的 id>',
  title: '梳理派发流程',
  content: '读源码,画出派发到回传的流程,给出文件路径。',
  done_when: ['流程分段清楚', '每条结论有路径'],
  user_words: '<用户原话>',
  priority: 5
}
```

派发是免费动作：它不占并发槽位之外的任何预算。任务在有空槽时立即运行，否则排队。

## 2. 看进度

- `bunny_assignment_list`：所有任务及状态；可加 `space_id` 只看一条工作线。
- `bunny_assignment_events { assignment_id }`：单个任务的事件历史和回传的报告正文。
- `bunny_assignment_digest { advance: true }`：自上次以来的变化，并推进基线。
- `bunny_state_view`：一段紧凑的状态块。
- `/tasks` 与 `/tasks <id>`：同一信息的命令入口。

## 3. 任务等待用户时

```text
bunny_assignment_wait { assignment_id: '<id>', state: 'waiting_answer' }
```

等待中的任务不占并发槽位，其他任务可以继续跑。用户答复后用 `bunny_assignment_resume` 把它放回队列。

## 4. 核验并收尾

```text
bunny_assignment_review { assignment_id: '<id>', verdict: 'pass', notes: '逐条核对了完成标准' }
bunny_assignment_summary {
  assignment_id: '<id>',
  summary: '结论与证据',
  deliverables: ['D:/work/report.md']
}
```

开启 `requireVerdict` 时，没有 `pass` 评审的汇总会被拒绝。失败的评审是返工请求，可用 `bunny_assignment_send` 把意见发回原任务。

## 5. 维护数据

- `bunny_backup { action: 'create' }` / `'list'` / `'restore', id }`：备份与恢复。
- `bunny_health`：检查数据目录里的 JSON 是否都能解析。
- `bunny_export { file_path }`：导出成一份 Markdown。
- `bunny_working_state_add` / `_list` / `_close`：跨事项的约定与未决问题。
- `bunny_memory_add` / `_list`：关于用户与工作方式的长期事实。

## 6. 并发与依赖

- 默认最多 20 个任务同时执行（`maxActive` 可配置）。
- `priority` 越高越先启动；同优先级按入队时间。
- `depends_on` 指向的任务未结束前不会启动；依赖被取消则不再阻塞。

## 7. 回合预算

`bunny_round_step { tools_used: [...] }` 报告一步并读回预算判断（第 3 轮提醒、第 6 轮阻止）。派发任务、写账本等不计数。`bunny_round_reset` 在新回合开始时清零。