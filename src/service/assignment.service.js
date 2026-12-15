import { assertTransition } from '../domain/assignment.js';
import { normalizeReview, reviewAllowsCompletion } from '../domain/verdict.js';
import { QueueService } from './queue.service.js';

/**
 * Delegated work: create, steer, conclude, cancel and stop. The actual
 * session work is a dispatcher the host supplies, so this service stays
 * testable and knows nothing about DSH internals.
 *
 * @typedef {{
 *   start(task: import('../domain/contracts.js').Assignment): Promise<{ sessionId: string }>,
 *   steer(task: import('../domain/contracts.js').Assignment, content: string): Promise<void>,
 *   stop(task: import('../domain/contracts.js').Assignment): Promise<void>
 * }} Dispatcher
 */
export class AssignmentService {
  /**
   * @param {{
   *   repo: import('../store/assignment.repo.js').AssignmentRepo,
   *   spaces: import('../store/space.repo.js').SpaceRepo,
   *   dispatcher: Dispatcher,
   *   limit?: number,
   *   now?: () => number,
   *   onChange?: (task: import('../domain/contracts.js').Assignment) => void
   * }} options
   */
  constructor(options) {
    this.repo = options.repo;
    this.spaces = options.spaces;
    this.dispatcher = options.dispatcher;
    this.queue = new QueueService(options.limit ?? 20);
    this.now = options.now ?? (() => Date.now());
    this.onChange = options.onChange ?? (() => {});
    /** When on, a task may only be completed after a passing review. */
    this.requireVerdict = options.requireVerdict ?? false;
    /** Serializes admission so two creates cannot both take the last slot. */
    this.tail = Promise.resolve();
  }

  /** @param {{ spaceId: string, title: string, content: string, doneWhen: string[], userWords: string, assignerSessionId: string }} input */
  create(input) {
    return this.serialize(async () => {
      await this.spaces.get(input.spaceId);
      if (!input.title?.trim() || !input.content?.trim()) throw new Error('title and content must not be empty');
      if (!Array.isArray(input.doneWhen) || input.doneWhen.length === 0) throw new Error('doneWhen must not be empty');
      // A dependency on a missing task would silently never block: reject it now.
      const dependsOn = Array.isArray(input.dependsOn)
        ? input.dependsOn.filter((id) => typeof id === 'string' && id.trim())
        : [];
      for (const id of dependsOn) await this.repo.get(id);
      const task = await this.repo.create({ ...input, dependsOn }, this.now());
      const started = await this.admit(task);
      return {
        task: started,
        position: started.state === 'queued' ? this.queue.position(await this.repo.list(), started.id) : 0,
      };
    });
  }

  /**
   * Follow-up work. A running task is steered in its current turn; a queued or
   * waiting one gets the message when it runs; a finished one starts again.
   * @param {string} id
   * @param {string} content
   * @param {{ nextTurn?: boolean }} [options]
   */
  send(id, content, options = {}) {
    return this.serialize(async () => {
      if (!content?.trim()) throw new Error('content must not be empty');
      const task = await this.repo.get(id);
      if (task.state === 'canceled') throw new Error('a canceled task cannot resume');
      if (task.state === 'running' && !options.nextTurn) {
        await this.dispatcher.steer(task, content);
        return this.record(task, { lastSteeredAtMs: this.now() });
      }
      if (['completed', 'failed', 'stopped'].includes(task.state)) {
        const revived = await this.record(task, { state: 'queued', queuedAtMs: this.now(), endedAtMs: null });
        return this.admit(revived);
      }
      // Not running yet: fold the message into the instructions, so the prompt
      // the task starts with already contains it.
      return this.record(task, { content: `${task.content}\n\n${content}` });
    });
  }

  /**
   * Records a review of a task's result. It never changes the task's own state.
   * @param {string} id
   * @param {'pass' | 'fail'} verdict
   * @param {string} [notes]
   */
  review(id, verdict, notes) {
    return this.serialize(async () => {
      const task = await this.repo.get(id);
      if (task.state === 'canceled') throw new Error('a canceled task cannot be reviewed');
      return this.record(task, { review: normalizeReview({ verdict, notes, atMs: this.now() }) });
    });
  }

  /**
   * @param {string} id
   * @param {string} summary
   * @param {string[]} [deliverables] files the user should open
   */
  summary(id, summary, deliverables = []) {
    return this.serialize(async () => {
      const task = await this.repo.get(id);
      if (this.requireVerdict && !reviewAllowsCompletion(task.review)) {
        throw new Error('this task needs a passing review before it can be completed (bunny_assignment_review)');
      }
      assertTransition(task.state, 'completed');
      const done = await this.record(task, {
        state: 'completed',
        summary,
        deliverables: Array.isArray(deliverables) ? deliverables.filter(Boolean) : [],
        endedAtMs: this.now(),
      });
      await this.drain();
      return done;
    });
  }

  /**
   * Marks a running task as waiting for the user. It stops holding a slot, so
   * queued work can start meanwhile.
   * @param {string} id
   * @param {'waiting_approval' | 'waiting_answer'} state
   */
  wait(id, state) {
    return this.serialize(async () => {
      const task = await this.repo.get(id);
      if (task.state !== 'running') throw new Error(`cannot mark a ${task.state} task as waiting`);
      assertTransition(task.state, state);
      const waited = await this.record(task, { state });
      await this.drain();
      return waited;
    });
  }

  /** Puts a waiting task back in the queue and starts it if a slot is free. @param {string} id */
  resume(id) {
    return this.serialize(async () => {
      const task = await this.repo.get(id);
      if (task.state !== 'waiting_approval' && task.state !== 'waiting_answer') {
        throw new Error(`cannot resume a ${task.state} task`);
      }
      const queued = await this.record(task, { state: 'queued', queuedAtMs: this.now() });
      return this.admit(queued);
    });
  }

  /** Requeues a failed or stopped task and starts it when a slot is free. @param {string} id */
  retry(id) {
    return this.serialize(async () => {
      const task = await this.repo.get(id);
      if (task.state !== 'failed' && task.state !== 'stopped') {
        throw new Error(`cannot retry a ${task.state} task`);
      }
      const queued = await this.record(task, { state: 'queued', queuedAtMs: this.now(), endedAtMs: null });
      return this.admit(queued);
    });
  }

  /** @param {string} id */
  cancel(id) {
    return this.serialize(async () => {
      const task = await this.repo.get(id);
      if (['completed', 'canceled'].includes(task.state)) throw new Error(`cannot cancel a ${task.state} task`);
      if (task.state === 'running') await this.dispatcher.stop(task);
      const canceled = await this.record(task, { state: 'canceled', endedAtMs: this.now() });
      await this.drain();
      return canceled;
    });
  }

  /** @param {string} id */
  stop(id) {
    return this.serialize(async () => {
      const task = await this.repo.get(id);
      if (task.state !== 'running') throw new Error(`cannot stop a ${task.state} task`);
      await this.dispatcher.stop(task);
      const stopped = await this.record(task, { state: 'stopped', endedAtMs: this.now() });
      await this.drain();
      return stopped;
    });
  }

  /** Starts as many queued tasks as there are free slots. */
  tick() {
    return this.serialize(() => this.drain());
  }

  /** Starts queued tasks while slots are free; safe to call inside the lock. */
  async drain() {
    const started = [];
    for (;;) {
      const tasks = await this.repo.list();
      const next = this.queue.next(tasks);
      if (!next) break;
      started.push(await this.start(next));
    }
    return started;
  }

  /** @param {import('../domain/contracts.js').Assignment} task */
  async admit(task) {
    const tasks = await this.repo.list();
    if (this.queue.isFull(tasks)) return task;
    return this.start(task);
  }

  /** @param {import('../domain/contracts.js').Assignment} task */
  async start(task) {
    assertTransition(task.state, 'running');
    let sessionId;
    try {
      ({ sessionId } = await this.dispatcher.start(task));
    } catch (error) {
      // A task whose dispatch failed must not stay queued forever.
      await this.record(task, {
        state: 'failed',
        endedAtMs: this.now(),
        summary: `dispatch failed: ${error?.message ?? error}`,
      });
      throw error;
    }
    return this.record(task, { state: 'running', startedAtMs: this.now(), sessionId });
  }

  /**
   * @param {import('../domain/contracts.js').Assignment} task
   * @param {Record<string, unknown>} patch
   */
  async record(task, patch) {
    const updated = await this.repo.update(task.id, patch, this.now());
    this.onChange(updated);
    return updated;
  }

  /** @template T @param {() => Promise<T>} run @returns {Promise<T>} */
  serialize(run) {
    const result = this.tail.then(run);
    this.tail = result.then(() => undefined, () => undefined);
    return result;
  }
}