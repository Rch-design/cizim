import { useApp } from './data/store';
import { useRoute } from './lib/router';
import { PlanEditor } from './plan/PlanEditor';
import { ProjectsPage } from './pages/ProjectsPage';
import { ClientsPage } from './pages/ClientsPage';
import { DocListPage } from './pages/DocListPage';
import { SettingsPage } from './pages/SettingsPage';
import { DocEditor } from './docs/DocEditor';

const NAV = [
  { path: 'plans', label: 'Planlar', icon: '▦' },
  { path: 'devis', label: 'Devisler', icon: '✎' },
  { path: 'factures', label: 'Faturalar', icon: '€' },
  { path: 'clients', label: 'Müşteriler', icon: '☺' },
  { path: 'settings', label: 'Ayarlar', icon: '⚙' },
];

function NotFound({ text }: { text: string }) {
  return (
    <div className="empty card">
      <p>{text}</p>
      <a className="btn" href="#/plans">
        Planlara dön
      </a>
    </div>
  );
}

export function App() {
  const [section, id] = useRoute();
  const projects = useApp((s) => s.projects);
  const documents = useApp((s) => s.documents);

  let active = section;
  let page: React.ReactNode;
  switch (section) {
    case 'plans': {
      if (id) {
        const p = projects.find((x) => x.id === id);
        page = p ? <PlanEditor key={p.id} project={p} /> : <NotFound text="Plan bulunamadı." />;
      } else page = <ProjectsPage />;
      break;
    }
    case 'clients':
      page = <ClientsPage />;
      break;
    case 'devis':
      page = <DocListPage key="devis" type="devis" />;
      break;
    case 'factures':
      page = <DocListPage key="factures" type="facture" />;
      break;
    case 'doc': {
      const d = documents.find((x) => x.id === id);
      active = d?.type === 'facture' ? 'factures' : 'devis';
      page = d ? <DocEditor key={d.id} doc={d} /> : <NotFound text="Belge bulunamadı." />;
      break;
    }
    case 'settings':
      page = <SettingsPage />;
      break;
    default:
      active = 'plans';
      page = <ProjectsPage />;
  }

  return (
    <div className="app">
      <header className="topbar no-print">
        <a className="brand" href="#/plans">
          <span className="logo">P</span>
          <span>
            Placo <b>Devis & Facture</b>
          </span>
        </a>
        <nav className="topnav">
          {NAV.map((n) => (
            <a key={n.path} href={'#/' + n.path} aria-current={active === n.path ? 'page' : undefined}>
              {n.label}
            </a>
          ))}
        </nav>
      </header>
      <main className="content">{page}</main>
      <nav className="bottomnav no-print">
        {NAV.map((n) => (
          <a key={n.path} href={'#/' + n.path} aria-current={active === n.path ? 'page' : undefined}>
            <span className="ico">{n.icon}</span>
            <span>{n.label}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}
