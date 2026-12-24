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

export type DocType = 'devis' | 'facture';
export type DevisStatus = 'draft' | 'sent' | 'accepted' | 'refused';
export type FactureStatus = 'unpaid' | 'paid';

export interface DocLine {
  id: string;
  /** 'item' = priced line, 'title' = section heading */
  kind: 'item' | 'title';
  designation: string;
  unit: string;
  qty: number;
  unitPrice: number;
}

export interface Doc {
  id: string;
  type: DocType;
  number: string;
  /** ISO date */
  date: string;
  /** devis: valid until, facture: due date (ISO) */
  dueDate: string;
  clientId?: string;
  projectId?: string;
  title: string;
  lines: DocLine[];
  /** VAT rate in percent */
  tvaRate: number;
  status: DevisStatus | FactureStatus;
  notes: string;
  /** facture: the devis it was created from; devis: the facture created from it */
  linkedId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface CatalogItem {
  id: string;
  /** binding to a plan quantity, if any */
  key?: string;
  designation: string;
  unit: string;
  price: number;
}

export interface Company {
  name: string;
  address: string;
  postalCode: string;
  city: string;
  phone: string;
  email: string;
  siret: string;
  tvaNumber: string;
  iban: string;
  bic: string;
}

export interface Settings {
  company: Company;
  defaultTva: number;
  devisValidityDays: number;
  paymentDays: number;
  /** French mention printed on devis */
  devisFooter: string;
  /** French mention printed on factures */
  factureFooter: string;
  catalog: CatalogItem[];
}

export interface AppData {
  version: 1;
  projects: Project[];
  clients: Client[];
  documents: Doc[];
  settings: Settings;
  /** last used sequence per `${prefix}-${year}` */
  counters: Record<string, number>;
  currentProjectId?: string;
}
