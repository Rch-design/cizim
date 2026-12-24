import type { CatalogItem, Settings } from './types';

/** Default price list (HT, €). Designations are in French because they appear on documents. */
export const DEFAULT_CATALOG: CatalogItem[] = [
  {
    id: 'c-doublage',
    key: 'doublage',
    designation:
      'Doublage des murs en plaques de plâtre BA13 sur ossature métallique, bandes et enduit de finition compris',
    unit: 'm²',
    price: 38,
  },
  {
    id: 'c-cloison',
    key: 'cloison',
    designation:
      'Cloison de distribution 72/48 en plaques de plâtre BA13 sur ossature métallique, bandes et enduit compris',
    unit: 'm²',
    price: 45,
  },
  {
    id: 'c-plafond',
    key: 'plafond',
    designation:
      'Plafond en plaques de plâtre BA13 sur ossature (fourrures et suspentes), bandes et enduit compris',
    unit: 'm²',
    price: 48,
  },
  {
    id: 'c-isolation',
    key: 'isolation',
    designation: 'Isolation thermique et acoustique en laine minérale',
    unit: 'm²',
    price: 15,
  },
  { id: 'c-pv-hyd', key: 'plusvalue_hyd', designation: 'Plus-value plaque hydrofuge BA13 H1 (pièces humides)', unit: 'm²', price: 4 },
  { id: 'c-pv-feu', key: 'plusvalue_feu', designation: 'Plus-value plaque BA13 coupe-feu', unit: 'm²', price: 5 },
  { id: 'c-plaque-std', key: 'plaque_std', designation: 'Fourniture plaque de plâtre BA13 standard 1,20 m', unit: 'u', price: 9.5 },
  { id: 'c-plaque-hyd', key: 'plaque_hyd', designation: 'Fourniture plaque de plâtre BA13 hydrofuge 1,20 m', unit: 'u', price: 14 },
  { id: 'c-plaque-feu', key: 'plaque_feu', designation: 'Fourniture plaque de plâtre BA13 feu 1,20 m', unit: 'u', price: 15 },
  { id: 'c-montant', key: 'montant', designation: 'Fourniture montant métallique 48 mm (3 m)', unit: 'u', price: 4.2 },
  { id: 'c-rail', key: 'rail', designation: 'Fourniture rail métallique 48 mm (3 m)', unit: 'u', price: 3.6 },
  { id: 'c-fourrure', key: 'fourrure', designation: 'Fourniture fourrure F530 (3 m)', unit: 'u', price: 3.9 },
  { id: 'c-corniere', key: 'corniere', designation: 'Fourniture cornière de rive (3 m)', unit: 'u', price: 2.6 },
  { id: 'c-suspente', key: 'suspente', designation: 'Fourniture suspente', unit: 'u', price: 0.8 },
  { id: 'c-vis', key: 'vis', designation: 'Fourniture vis TTPC 25 mm', unit: 'u', price: 0.02 },
  { id: 'c-bande', key: 'bande', designation: 'Fourniture bande à joint', unit: 'ml', price: 0.15 },
  { id: 'c-enduit', key: 'enduit', designation: 'Fourniture enduit à joint', unit: 'kg', price: 1.3 },
  { id: 'c-isolant', key: 'isolant', designation: 'Fourniture isolant laine minérale', unit: 'm²', price: 6.5 },
  { id: 'c-mo', designation: "Main d'œuvre plâtrerie", unit: 'h', price: 45 },
  { id: 'c-deplacement', designation: 'Frais de déplacement', unit: 'forfait', price: 50 },
  { id: 'c-evac', designation: 'Évacuation des déchets et nettoyage du chantier', unit: 'forfait', price: 120 },
];

export const DEFAULT_SETTINGS: Settings = {
  company: {
    name: 'Mon entreprise de plâtrerie',
    address: '',
    postalCode: '',
    city: '',
    phone: '',
    email: '',
    siret: '',
    tvaNumber: '',
    iban: '',
    bic: '',
  },
  defaultTva: 0,
  devisValidityDays: 30,
  paymentDays: 30,
  devisFooter:
    'Devis valable 30 jours à compter de sa date d’émission. Acompte de 30 % à la signature. Bon pour accord : date, signature et mention « Bon pour accord ».',
  factureFooter:
    'Paiement à réception de facture, sauf conditions particulières. En cas de retard de paiement, des pénalités au taux de trois fois le taux d’intérêt légal seront appliquées, ainsi qu’une indemnité forfaitaire de 40 € pour frais de recouvrement (art. L441-10 du Code de commerce). Pas d’escompte pour paiement anticipé.',
  catalog: DEFAULT_CATALOG,
};

export const TVA_RATES = [0, 5.5, 10, 20];

/** Legal mention when VAT is 0 % (auto-entrepreneur / franchise en base). */
export const TVA_ZERO_MENTION = 'TVA non applicable, article 293 B du CGI';
