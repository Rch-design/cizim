import { DEFAULT_PLAN_SETTINGS, type Project } from '../plan/types';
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

/** The client with this name (case-insensitive), created when there is none. Empty name gives undefined. */
export function findOrCreateClient(name: string): Client | undefined {
  const n = name.trim().replace(/\s+/g, ' ');
  if (!n) return undefined;
  const key = n.toLocaleLowerCase('tr');
  return getState().clients.find((c) => c.name.trim().toLocaleLowerCase('tr') === key) || createClient({ name: n });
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
    R: [],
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

/** Downloadable JSON backup of all plans and clients. */
export function backupJson(): string {
  const { projects, clients } = getState();
  return JSON.stringify({ app: 'cizim', version: 1, projects, clients }, null, 2);
}

/** Adds plans and clients from a backup; existing ones (same id) are kept, never overwritten. */
export function mergeBackup(raw: unknown): { projects: number; clients: number } {
  const v = raw as Partial<{ projects: Project[]; clients: Client[] }>;
  if (!v || (!Array.isArray(v.projects) && !Array.isArray(v.clients))) throw new Error('format');
  const s = getState();
  const pIds = new Set(s.projects.map((p) => p.id));
  const cIds = new Set(s.clients.map((c) => c.id));
  const projects = (v.projects || []).filter((p) => p && p.id && Array.isArray(p.R) && !pIds.has(p.id));
  const clients = (v.clients || []).filter((c) => c && c.id && !cIds.has(c.id));
  setState((st) => ({ ...st, projects: [...projects, ...st.projects], clients: [...clients, ...st.clients] }));
  return { projects: projects.length, clients: clients.length };
}
