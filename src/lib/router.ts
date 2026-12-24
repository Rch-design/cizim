import { useSyncExternalStore } from 'react';

const getPath = () => window.location.hash.replace(/^#/, '') || '/plans';

const subscribe = (l: () => void) => {
  window.addEventListener('hashchange', l);
  return () => window.removeEventListener('hashchange', l);
};

/** Current hash route split into segments, e.g. "#/doc/abc" -> ["doc", "abc"]. */
export function useRoute(): string[] {
  const path = useSyncExternalStore(subscribe, getPath);
  return path.split('/').filter(Boolean);
}

export function navigate(path: string) {
  window.location.hash = path;
  window.scrollTo(0, 0);
}
