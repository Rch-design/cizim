import { DEFAULT_PLAN_SETTINGS, defaultRooms, type Project } from '../plan/types';
import { uid } from '../lib/format';
import { getState, setState } from './store';
import type { Client } from './types';

export function createClient(p: Partial<Client> = {}): Client {
  const c: Client = {
    id: uid('c'),
    name: '',
    address: '',
    postalCode: '',
    city: '',
    email: '',
    phone: '',
    createdAt: Date.now(),
    ...p,
  };
  setState((s) => ({ ...s, clients: [c, ...s.clients] }));
  return c;
}

export function updateClient(id: string, patch: Partial<Client>) {
  setState((s) => ({ ...s, clients: s.clients.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
}

export function deleteClient(id: string) {
  setState((s) => ({
    ...s,
    clients: s.clients.filter((c) => c.id !== id),
    projects: s.projects.map((p) => (p.clientId === id ? { ...p, clientId: undefined } : p)),
  }));
}

export function createProject(p: Partial<Project> = {}): Project {
  const pr: Project = {
    id: uid('p'),
    name: '',
    ...DEFAULT_PLAN_SETTINGS,
    R: defaultRooms(),
    K: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...p,
  };
  setState((s) => ({ ...s, projects: [pr, ...s.projects], currentProjectId: pr.id }));
  return pr;
}

export function saveProject(pr: Project) {
  setState((s) => ({
    ...s,
    projects: s.projects.map((p) => (p.id === pr.id ? { ...pr, updatedAt: Date.now() } : p)),
  }));
}

export function deleteProject(id: string) {
  setState((s) => ({
    ...s,
    projects: s.projects.filter((p) => p.id !== id),
    currentProjectId: s.currentProjectId === id ? undefined : s.currentProjectId,
  }));
}

export function duplicateProject(id: string): Project | undefined {
  const src = getState().projects.find((p) => p.id === id);
  if (!src) return undefined;
  const copy = structuredClone(src);
  return createProject({ ...copy, id: uid('p'), name: (src.name || 'Adsız proje') + ' (kopya)', createdAt: Date.now() });
}
