# 阶段 3：Web 面板设计（未实现）

## 目标

在会话侧栏显示工作线（Space）与任务（Assignment）的实时状态，并允许切换当前工作线，对应 Bunny 的 `/space` 面板与 `/library` 交付物视图。

## Host 侧

1. `ctx.sessionProjections.register({ key, stateVersion, stateSchema, init, apply, wire })`：
   - `apply(state, event)` 只读已有事件，保持纯函数，不认识的 event 原样返回。
   - `wire.view` 返回要送到客户端的摘要（空间 id/名称、任务 id/状态/排队位置），客户端不再自行折叠事件。
2. 插件数据（Space/Assignment JSON）不进会话日志；投影只负责会话相关部分，例如当前会话关联的 Space。
3. 在 `conversation.session.panel.section` 注册 slot。

## Client 侧

1. `package.json` 的 `dsh.client` 声明 `platform: "web"` 与 `inject` 的服务。
2. `client.js` 用 `ctx.slots.inject(slotName, () => ctx.slots.register({ name, id, order, inject }, Component))` 注册。
3. 组件用 `useProjection(key)` 读取 Host 投影，只渲染，不折叠事件。
4. 样式只用 `--dsw-alias-*` 主题变量，类名加插件前缀。

## 为什么现在没做

- 当前会话没有可在虚拟 DSH 中驱动界面的工具（`virtual_dsh` 的 `ui` 不可用），无法验证 slot 注册、props 与渲染。
- 未验证的客户端代码容易在真实渲染时整块崩溃，违反“没有验证证据不声称完成”。
- Host 侧的数据接口已经就绪（Space/Assignment 仓库、摘要渲染），接面板时不需要改领域层。

## 下一步

在有 UI 验证条件时：先装一个只读面板（列表），在虚拟 DSH 里截图确认，再加切换工作线与交付物视图。