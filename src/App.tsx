import { useApp } from './data/store';
import { useRoute } from './lib/router';
import { PlanEditor } from './plan/PlanEditor';
import { ProjectsPage } from './pages/ProjectsPage';
import { ClientsPage } from './pages/ClientsPage';

const NAV = [
  { path: 'plans', label: 'Planlar', icon: '▦' },
  { path: 'clients', label: 'Müşteriler', icon: '☺' },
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
    default:
      active = 'plans';
      page = <ProjectsPage />;
  }

  return (
    <div className={'app' + (section === 'plans' && id ? ' is-editor' : '')}>
      <header className="topbar no-print">
        <a className="brand" href="#/plans">
          <span className="logo">P</span>
          <span>
            <b>Çizim</b> · Placo plan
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
