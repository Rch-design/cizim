import { useSyncExternalStore } from 'react';
import { DEFAULT_SETTINGS } from './defaults';
import type { AppData } from './types';

const KEY = 'devis-facture-v1';

function initial(): AppData {
  return {
    version: 1,
    projects: [],
    clients: [],
    documents: [],
    settings: structuredClone(DEFAULT_SETTINGS),
    counters: {},
  };
}

/** Fills in fields added in later versions so old saves keep working. */
export function normalize(raw: Partial<AppData>): AppData {
  const base = initial();
  const settings = { ...base.settings, ...(raw.settings || {}) };
  settings.company = { ...base.settings.company, ...(raw.settings?.company || {}) };
  if (!Array.isArray(settings.catalog) || !settings.catalog.length) settings.catalog = base.settings.catalog;
  return {
    ...base,
    ...raw,
    version: 1,
    projects: Array.isArray(raw.projects) ? raw.projects : [],
    clients: Array.isArray(raw.clients) ? raw.clients : [],
    documents: Array.isArray(raw.documents) ? raw.documents : [],
    counters: raw.counters || {},
    settings,
  };
}

function load(): AppData {
  try {
    const s = localStorage.getItem(KEY);
    if (s) return normalize(JSON.parse(s));
  } catch {
    /* corrupted storage: start fresh */
  }
  return initial();
}

let state: AppData = load();
const listeners = new Set<() => void>();
let saveTimer: number | undefined;
let dirty = false;

function flush() {
  window.clearTimeout(saveTimer);
  if (!dirty) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    dirty = false;
  } catch (e) {
    console.error('Kaydedilemedi', e);
  }
}

function persist() {
  dirty = true;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(flush, 150);
}

// Only pending changes are flushed, so a stale tab never overwrites newer data from another tab.
window.addEventListener('beforeunload', flush);

window.addEventListener('storage', (e) => {
  if (e.key !== KEY || !e.newValue || dirty) return;
  try {
    state = normalize(JSON.parse(e.newValue));
    listeners.forEach((l) => l());
  } catch {
    /* ignore malformed value */
  }
});

export const getState = () => state;

export function setState(updater: (s: AppData) => AppData) {
  state = updater(state);
  persist();
  listeners.forEach((l) => l());
}

export function replaceState(next: AppData) {
  setState(() => normalize(next));
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useApp<T>(selector: (s: AppData) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state));
}
