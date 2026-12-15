# CONTEXT

## 输入
- 用户请求:在 DSH 中复刻 MiniMax Code Bunny 的多工作线协调能力。
- 参考实现:Bunny 仓库源码(本地副本在 D:\DSH  local\tmp\local-mods\bunny-investigation\src)。

## 做什么
- 提供 Space(工作线)与 Assignment(委派任务)两类能力,以及带并发上限的排队。
- 阶段 1:Space CRUD + 简报、Assignment 派发/追加/汇总、基础队列。

## 输出
- 可安装的 DSH bundle(Host 插件):`package.json` + `cordis.patch.yml` + `src/`。
- 单元测试:`node --test test/unit`。

## 如何检查
- `npm test` 全部通过。
- 在虚拟 DSH 中加载插件,执行 `/space` 与派发命令,观察任务排队与回传。