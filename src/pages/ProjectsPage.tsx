import { useMemo, useState } from 'react';
import { useApp } from '../data/store';
import { createProject, deleteProject, duplicateProject } from '../data/entities';
import { navigate } from '../lib/router';
import { fmNum, trDate } from '../lib/format';
import { computeQuantities } from '../plan/calc';

export function ProjectsPage() {
  const projects = useApp((s) => s.projects);
  const clients = useApp((s) => s.clients);
  const [confirm, setConfirm] = useState<string | null>(null);
  const sorted = useMemo(() => [...projects].sort((a, b) => b.updatedAt - a.updatedAt), [projects]);
  const clientName = (id?: string) => clients.find((c) => c.id === id)?.name;

  return (
    <div>
      <div className="page-head">
        <h1>Planlar</h1>
        <button
          className="btn primary"
          onClick={() => {
            const p = createProject({ name: 'Yeni proje' });
            navigate('/plans/' + p.id);
          }}
        >
          + Yeni plan
        </button>
      </div>
      {!sorted.length && (
        <div className="empty card">
          <p>Henüz plan yok. Odaları çizerek metrajı hesapla, sonra tek tıkla devis oluştur.</p>
          <button
            className="btn primary"
            onClick={() => navigate('/plans/' + createProject({ name: 'Yeni proje' }).id)}
          >
            İlk planı çiz
          </button>
        </div>
      )}
      <div className="cards">
        {sorted.map((p) => {
          const q = computeQuantities(p.R, p);
          return (
            <article key={p.id} className="card item-card" onClick={() => navigate('/plans/' + p.id)}>
              <div>
                <h3>{p.name || 'Adsız proje'}</h3>
                <p className="muted">
                  {clientName(p.clientId) || 'Müşteri seçilmedi'} · {p.R.length} oda · {trDate(p.updatedAt)}
                </p>
                <p className="muted small">
                  Duvar {fmNum(q.doublage + q.cloison)} m² · Tavan {fmNum(q.ceiling)} m²
                </p>
              </div>
              <div className="row" onClick={(e) => e.stopPropagation()}>
                <button className="btn small" onClick={() => navigate('/plans/' + p.id)}>
                  Aç
                </button>
                <button className="btn small" onClick={() => duplicateProject(p.id)}>
                  Kopyala
                </button>
                <button
                  className="btn small danger"
                  onClick={() => {
                    if (confirm !== p.id) return setConfirm(p.id);
                    deleteProject(p.id);
                    setConfirm(null);
                  }}
                >
                  {confirm === p.id ? 'Emin misin?' : 'Sil'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
      <p className="hint">Veriler yalnızca bu cihazın tarayıcısında saklanır. Ayarlar sayfasından ara sıra yedek indir.</p>
    </div>
  );
}
