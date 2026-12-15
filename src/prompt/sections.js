/**
 * Prompt text for the coordinator. Kept as one stable section so DSH appends
 * an update only when it changes, and so a compaction rebuilds it.
 */

export const SECTION_NAME = 'bunny-coordinator';

/** Stable name and order: named sections are addressed by name, not position. */
export const SECTION_ORDER = 500;

/** Cheap, non-throwing: it runs on every request. */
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
export function registerPromptSection(ctx) {
  if (!ctx.systemPrompt?.section) return undefined;
  return ctx.systemPrompt.section({
    name: SECTION_NAME,
    order: SECTION_ORDER,
    text: sectionText,
    retirement: 'The bunny-coordinator instructions no longer apply.',
  });
}