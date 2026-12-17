/**
 * 委派任务的生命周期服务。
 *
 * 所属模块：service。
 * 职责：创建、追加、复核、汇总、等待、恢复、重试、取消与停止任务，并维护并发队列。
 * 真正的会话工作由宿主注入的 dispatcher 完成，因此本服务不依赖 DSH 内部实现、可单测。
 * 副作用：经由 repo 持久化；经由 dispatcher 启动/引导/停止会话；通过 onChange 通知调用方。
 */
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
/**
 * 任务服务：所有变更类操作都经过 serialize 串行化，保证"检查-写入-启动"不会被并发打乱；
 * 每次写入后通过 onChange 通知调用方，并自动尝试启动队列中可运行的任务。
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
  /**
   * @param {{
   *   repo: import('../store/assignment.repo.js').AssignmentRepo,
   *   spaces: import('../store/space.repo.js').SpaceRepo,
   *   dispatcher: Dispatcher,
   *   limit?: number,
   *   now?: () => number,
   *   onChange?: (task: import('../domain/contracts.js').Assignment) => void,
   *   requireVerdict?: boolean
   * }} options limit 默认 20；requireVerdict 为真时只有复核通过才能完成。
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
  /**
   * 创建任务并立即尝试启动：校验空间存在、标题与内容非空、完成标准非空，
   * 并提前确认依赖的任务都真实存在（否则该依赖永远无法满足）。
   * @param {{ spaceId: string, title: string, content: string, doneWhen: string[], userWords: string, assignerSessionId: string }} input
   * @returns {Promise<{ task: import('../domain/contracts.js').Assignment, position: number }>} position 为排队位置，已启动时为 0。
   */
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
  /**
   * 追加工作：执行中的任务就地引导；排队/等待中的任务把内容并入指令；已结束的任务重新入队。
   * 已取消的任务不能复活。
   * @param {string} id @param {string} content @param {{ nextTurn?: boolean }} [options]
   * @returns {Promise<import('../domain/contracts.js').Assignment>}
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
  /**
   * 记录一次对结果的复核，不改变任务自身状态；完成闸门只读这里。
   * @param {string} id @param {'pass' | 'fail'} verdict @param {string} [notes]
   * @returns {Promise<import('../domain/contracts.js').Assignment>}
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
  /**
   * 记录结论并完成任务：开启闸门时必须已有通过的复核；状态迁移非法时抛错。
   * 完成后立即尝试启动下一个排队任务。
   * @param {string} id @param {string} summary @param {string[]} [deliverables] 用户应该打开的文件
   * @returns {Promise<import('../domain/contracts.js').Assignment>}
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
  /**
   * 把执行中的任务标记为等待用户；它不再占槽，排队任务可以在此期间启动。
   * @param {string} id @param {'waiting_approval' | 'waiting_answer'} state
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
  /**
   * 把等待中的任务放回队列，有空槽就立刻启动。
   * @param {string} id
   */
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
  /**
   * 失败或停止的任务重新入队，并清空结束时间；有空槽就启动。
   * @param {string} id
   */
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
  /**
   * 永久取消：执行中先停止会话，然后写入 canceled。已完成或已取消的任务拒绝再次取消。
   * @param {string} id
   */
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
  /**
   * 停止执行中任务的本轮：取消会话并记为 stopped（任务仍可 retry）。
   * @param {string} id
   */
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
  /**
   * 手动推动队列：在锁内尽可能启动排队任务。
   * @returns {Promise<Array<import('../domain/contracts.js').Assignment>>} 本次启动的任务
   */
  tick() {
    return this.serialize(() => this.drain());
  }

  /** Starts queued tasks while slots are free; safe to call inside the lock. */
  /**
   * 反复取下一个可启动任务并启动，直到队列为空或槽位用尽。
   * 可在锁内调用；每次重新读取列表，因此依赖关系与优先级变化都会被看到。
   * @returns {Promise<Array<import('../domain/contracts.js').Assignment>>}
   */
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
  /**
   * 有空槽就启动该任务，否则原样返回（它已经排在队列里）。
   * @param {import('../domain/contracts.js').Assignment} task
   */
  async admit(task) {
    const tasks = await this.repo.list();
    if (this.queue.isFull(tasks)) return task;
    return this.start(task);
  }

  /** @param {import('../domain/contracts.js').Assignment} task */
  /**
   * 启动单个任务：先校验迁移合法，再派发会话并记录 running。
   * 派发失败时把任务记为 failed 并附上原因，避免它永远停在排队中，然后重新抛出。
   * @param {import('../domain/contracts.js').Assignment} task
   */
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
  /**
   * 写入补丁并通知 onChange；返回写入后的任务。
   * @param {import('../domain/contracts.js').Assignment} task
   * @param {Record<string, unknown>} patch
   */
  async record(task, patch) {
    const updated = await this.repo.update(task.id, patch, this.now());
    this.onChange(updated);
    return updated;
  }

  /** @template T @param {() => Promise<T>} run @returns {Promise<T>} */
  /**
   * 串行执行：所有操作排队在同一条 promise 链上，单个操作失败不会卡住后续操作。
   * @template T @param {() => Promise<T>} run @returns {Promise<T>}
   */
  serialize(run) {
    const result = this.tail.then(run);
    this.tail = result.then(() => undefined, () => undefined);
    return result;
  }
}