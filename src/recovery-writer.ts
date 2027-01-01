import type { Deck } from "./types";
import { isSmallRecovery } from "./recovery-encoding";

// A trailing-only debounce never runs during continuous typing, dragging or
// drawing. Bound the wait and coalesce edits while a large write is in flight.
const IDLE_DELAY = 350;
const MAX_INTERVAL = 1000;
const SMALL_INTERVAL = 50;

export function createRecoveryWriter(
  write: (deck: Deck) => Promise<void>,
  saved: () => void,
  failed: (error: unknown) => void,
) {
  let pending: Deck | undefined;
  let retry: Deck | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let writing: Promise<void> | undefined, disposed = false;
  let lastStart = -Infinity, due = Infinity;
  let dirty = false, documentId: string | undefined;

  function arm() {
    clearTimeout(timer);
    if (!writing && pending && !disposed)
      timer = setTimeout(flush, Math.max(0, due - performance.now()));
  }

  async function persist(snapshot: Deck) {
    try {
      await write(snapshot);
      if (!disposed && !pending) saved();
    } catch (error) {
      if (!disposed && !pending) {
        // Retry transient failures on the next explicit flush, never in a
        // timer loop. A later edit supersedes this snapshot.
        retry = snapshot;
        failed(error);
      }
    }
  }

  async function flush(): Promise<boolean> {
    const waiting = !!writing;
    // Another waiting caller may have taken the queued edit while we were
    // suspended. Wait for that write as well, even if pending is now empty.
    while (writing) await writing;
    if (disposed) return false;
    clearTimeout(timer);
    const snapshot = pending ?? (waiting ? undefined : retry);
    if (!snapshot) return !retry;
    pending = retry = undefined;
    lastStart = performance.now();
    writing = persist(snapshot);
    try {
      await writing;
      return !retry;
    } finally {
      writing = undefined;
      arm();
    }
  }

  return {
    schedule(deck: Deck, changed: boolean) {
      if (disposed) return;
      const now = performance.now();
      const firstEdit = changed && (!dirty || documentId !== deck.id);
      dirty = changed;
      documentId = deck.id;
      // Don't postpone the first dirty snapshot when more events arrive.
      const interval = changed && isSmallRecovery(deck) ? SMALL_INTERVAL : MAX_INTERVAL;
      const deadline = changed ? Math.min(now + IDLE_DELAY, lastStart + interval) : now + IDLE_DELAY;
      due = firstEdit || (pending && due <= now) ? 0 : deadline;
      pending = deck;
      retry = undefined;
      arm();
    },
    flush,
    dispose() {
      clearTimeout(timer);
      pending = retry = undefined;
      disposed = true;
    },
  };
}
