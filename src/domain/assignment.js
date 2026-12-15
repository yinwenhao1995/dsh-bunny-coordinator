import { EXECUTING_STATES, TERMINAL_STATES, WAITING_STATES } from './contracts.js';

/** A task holds a slot only while it executes; waiting for the user does not. */
export function holdsSlot(state) {
  return EXECUTING_STATES.has(state);
}

/** Whether a task may start now: queued, and a slot is free. */
export function canStart(state, occupied, limit) {
  return state === 'queued' && occupied < limit;
}

/**
 * The one queue order: priority first, then arrival, then id for determinism.
 * Listing and starting must agree, or the board lies about what runs next.
 *
 * @param {{ priority?: number, queuedAtMs: number, id: string }} a
 * @param {{ priority?: number, queuedAtMs: number, id: string }} b
 */
export function compareQueueOrder(a, b) {
  return (b.priority ?? 0) - (a.priority ?? 0) || a.queuedAtMs - b.queuedAtMs || a.id.localeCompare(b.id);
}

export function nextQueued(assignments) {
  // A task whose dependency is still open waits, even if it is the oldest.
  const open = new Set(
    assignments.filter((item) => !TERMINAL_STATES.has(item.state)).map((item) => item.id),
  );
  return assignments
    .filter((item) => item.state === 'queued')
    .filter((item) => !(item.dependsOn ?? []).some((id) => open.has(id)))
    .sort(compareQueueOrder)[0];
}

/** Occupied slots: executing tasks only. */
export function occupiedCount(assignments) {
  return assignments.filter((item) => holdsSlot(item.state)).length;
}

/**
 * The only legal transitions. Anything else is a bug or a stale write.
 * @param {string} from
 * @param {string} to
 */
export function canTransition(from, to) {
  if (from === to) return true;
  if (TERMINAL_STATES.has(from)) return false;
  // A task that waited for the user goes back to the queue, not straight to running.
  if (to === 'queued') return from === 'queued' || WAITING_STATES.has(from);
  if (to === 'running') return from === 'queued' || WAITING_STATES.has(from);
  if (WAITING_STATES.has(to)) return from === 'running';
  if (TERMINAL_STATES.has(to)) return true;
  return false;
}

/** @param {string} from @param {string} to */
export function assertTransition(from, to) {
  if (!canTransition(from, to)) throw new Error(`illegal assignment transition: ${from} -> ${to}`);
}