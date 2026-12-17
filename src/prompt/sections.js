/**
 * Prompt text for the coordinator. Kept as one stable section so DSH appends
 * an update only when it changes, and so a compaction rebuilds it.
 */
/**
 * 提示词片段（模块级说明）：作为 DSH 系统提示中的一个稳定段落注册，内容不变时不重复
 * 追加，压缩（compaction）后也能重建。
 */

/** 段落名：DSH 按名字而非位置寻址命名段落。 */
export const SECTION_NAME = 'bunny-coordinator';

/** Stable name and order: named sections are addressed by name, not position. */
/** 段落顺序号：越小越靠前；500 让本段排在靠后的位置。 */
export const SECTION_ORDER = 500;

/** Cheap, non-throwing: it runs on every request. */
/**
 * 生成段落正文：协调者的职责、委派任务的边界、任务报告只是声明、等待用户时不代答。
 * 纯函数、不抛错，每次请求都会调用。
 * @returns {string}
 */
export function sectionText() {
  return [
    '<bunny-coordinator>',
    'You coordinate work through task spaces (worklines). Group related work with bunny_space_* and delegate it with bunny_assignment_*.',
    'A delegated task runs in its own session: it has full tools but cannot dispatch further coordination tasks.',
    'A task report is a claim, not proof. Check it against its done criteria before recording a conclusion.',
    'When a task waits for the user, do not answer on their behalf.',
    '</bunny-coordinator>',
  ].join('\n');
}

/**
 * Registers the section when the host has a system-prompt service.
 * Returns the disposer, or undefined when the service is absent.
 *
 * @param {{ systemPrompt?: { section: (input: unknown) => (() => void) | void } }} ctx
 */
/**
 * 注册该段落并返回释放函数；宿主没有 systemPrompt 服务时返回 undefined，插件照常工作。
 * @param {{ systemPrompt?: { section: (input: unknown) => (() => void) | void } }} ctx
 * @returns {(() => void) | undefined}
 */
export function registerPromptSection(ctx) {
  if (!ctx.systemPrompt?.section) return undefined;
  return ctx.systemPrompt.section({
    name: SECTION_NAME,
    order: SECTION_ORDER,
    text: sectionText,
    retirement: 'The bunny-coordinator instructions no longer apply.',
  });
}