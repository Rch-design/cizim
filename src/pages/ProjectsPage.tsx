import { useMemo, useState } from 'react';
import { useApp } from '../data/store';
import { backupJson, createProject, deleteProject, duplicateProject, mergeBackup } from '../data/entities';
import { navigate } from '../lib/router';
import { fmNum, trDate } from '../lib/format';
import { computeQuantities } from '../plan/calc';

export function ProjectsPage() {
  const projects = useApp((s) => s.projects);
  const clients = useApp((s) => s.clients);
  const [confirm, setConfirm] = useState<string | null>(null);
  const sorted = useMemo(() => [...projects].sort((a, b) => b.updatedAt - a.updatedAt), [projects]);
  const [msg, setMsg] = useState('');
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([backupJson()], { type: 'application/json' }));
    a.download = `cizim-yedek-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setMsg('Yedek indirildi.');
  };
  const restore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const r = mergeBackup(JSON.parse(await file.text()));
      setMsg(`Yedekten ${r.projects} plan ve ${r.clients} müşteri eklendi. Mevcut kayıtlar korunur.`);
    } catch {
      setMsg('Bu dosya okunamadı. Çizim yedeği (.json) seç.');
    }
  };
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
          <p>Henüz plan yok. Odaları çiz, metraj ve malzeme listesi otomatik hesaplansın.</p>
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
          const q = computeQuantities(p.R, p, p.W, p.S);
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
      <section className="card backup">
        <h3>Yedekleme</h3>
        <p className="hint">Planlar ve müşteriler yalnızca bu cihazın tarayıcısında saklanır. Ara sıra yedek indir.</p>
        <div className="row">
          <button className="btn" onClick={download}>
            Yedek indir
          </button>
          <label className="btn file-btn">
            Yedekten geri yükle
            <input type="file" accept=".json,application/json" onChange={restore} />
          </label>
        </div>
        {msg && <p className="ok">{msg}</p>}
      </section>
    </div>
  );
}
