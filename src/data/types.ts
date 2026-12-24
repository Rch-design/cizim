import type { Project } from '../plan/types';

export interface Client {
  id: string;
  name: string;
  address: string;
  postalCode: string;
  city: string;
  email: string;
  phone: string;
  siret?: string;
  notes?: string;
  createdAt: number;
}

export interface AppData {
  version: 1;
  projects: Project[];
  clients: Client[];
  currentProjectId?: string;
}
