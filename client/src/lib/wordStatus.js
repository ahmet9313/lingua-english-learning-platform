// One shared lemma → status map for the whole app.
// Every WordCanvas on screen registers its words here; lookups for unknown lemmas are
// batched into a single request per tick (a manga page with 15 bubbles = 1 request, not 15),
// and a status change repaints every canvas instantly.
import { useSyncExternalStore } from 'react';
import { api } from './api.js';
import { invalidateVocab } from './queryClient.js';

const statuses = new Map(); // lemma → 'learning' | 'known'  (absent = unseen)
const requested = new Set();
let pending = new Set();
let scheduled = false;
let version = 0;
const listeners = new Set();

const bump = () => {
  version++;
  listeners.forEach((fn) => fn());
};
const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

async function flush() {
  scheduled = false;
  const lemmas = [...pending];
  pending = new Set();
  try {
    const { statuses: found } = await api.post('/vocab/words/status-map', { lemmas });
    for (const [lemma, status] of Object.entries(found)) statuses.set(lemma, status);
    if (Object.keys(found).length) bump();
  } catch {
    lemmas.forEach((l) => requested.delete(l)); // retry next time they appear
  }
}

export const wordStatus = {
  get: (lemma) => statuses.get(lemma) || 'unseen',
  /** Make sure the statuses of these lemmas are (being) loaded. */
  ensure(lemmas) {
    for (const lemma of lemmas) {
      if (!lemma || requested.has(lemma)) continue;
      requested.add(lemma);
      pending.add(lemma);
    }
    if (pending.size && !scheduled) {
      scheduled = true;
      setTimeout(flush, 0);
    }
  },
  setLocal(lemma, status) {
    requested.add(lemma);
    if (status === 'unseen') statuses.delete(lemma);
    else statuses.set(lemma, status);
    bump();
  },
  reset() {
    statuses.clear();
    requested.clear();
    pending = new Set();
    bump();
  },
};

/** Re-render when any status changes; read values with wordStatus.get(). */
export const useWordStatusVersion = () => useSyncExternalStore(subscribe, () => version);

/** Optimistic status change (rolls back if the request fails). */
export async function setWordStatus(lemma, status) {
  const previous = wordStatus.get(lemma);
  wordStatus.setLocal(lemma, status);
  try {
    await api.put('/vocab/words/status', { lemma, status });
    invalidateVocab();
  } catch (err) {
    wordStatus.setLocal(lemma, previous);
    throw err;
  }
}
