import { useState } from 'react';
import { useApp } from '../data/store';
import {
  computeTotals,
  convertToFacture,
  deleteDoc,
  duplicateDoc,
  linesFromPlan,
  STATUS_LABEL,
  updateDoc,
} from '../data/documents';
import { TVA_RATES } from '../data/defaults';
import type { Doc } from '../data/types';
import { money } from '../lib/format';
import { navigate } from '../lib/router';
import { ClientForm } from '../pages/ClientsPage';
import { DocumentView } from './DocumentView';
import { LinesEditor } from './LinesEditor';

export function DocEditor({ doc }: { doc: Doc }) {
  const clients = useApp((s) => s.clients);
  const projects = useApp((s) => s.projects);
  const documents = useApp((s) => s.documents);
  const settings = useApp((s) => s.settings);
  const [preview, setPreview] = useState(false);
  const [newClient, setNewClient] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [planPick, setPlanPick] = useState('');

  const isDevis = doc.type === 'devis';
  const client = clients.find((c) => c.id === doc.clientId);
  const linked = documents.find((d) => d.id === doc.linkedId);
  const t = computeTotals(doc);
  const set = (patch: Partial<Doc>) => updateDoc(doc.id, patch);
  const statuses = isDevis ? ['draft', 'sent', 'accepted', 'refused'] : ['unpaid', 'paid'];

  return (
    <div className="doc-page">
      <div className="no-print">
        <div className="page-head wrap">
          <button className="btn ghost" onClick={() => navigate(isDevis ? '/devis' : '/factures')}>
            ← {isDevis ? 'Devisler' : 'Faturalar'}
          </button>
          <h1>
            {isDevis ? 'Devis' : 'Fatura'} {doc.number}
          </h1>
          <select className="status-select" value={doc.status} onChange={(e) => set({ status: e.target.value as Doc['status'] })}>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
          <span className="spacer" />
          <div className="segmented small">
            <button aria-pressed={!preview} onClick={() => setPreview(false)}>
              Düzenle
            </button>
            <button aria-pressed={preview} onClick={() => setPreview(true)}>
              Önizleme
            </button>
          </div>
          <button className="btn" onClick={() => window.print()}>
            Yazdır / PDF
          </button>
          {isDevis &&
            (linked ? (
              <button className="btn primary" onClick={() => navigate('/doc/' + linked.id)}>
                Fatura {linked.number} →
              </button>
            ) : (
              <button
                className="btn primary"
                onClick={() => {
                  const f = convertToFacture(doc.id);
                  if (f) navigate('/doc/' + f.id);
                }}
              >
                Faturaya dönüştür
              </button>
            ))}
          {!isDevis && linked && (
            <button className="btn" onClick={() => navigate('/doc/' + linked.id)}>
              ← Devis {linked.number}
            </button>
          )}
        </div>

        {!preview && (
          <div className="doc-layout">
            <div className="doc-main">
              <section className="card">
                <div className="grid2">
                  <label>
                    Müşteri
                    <div className="row nowrap">
                      <select value={doc.clientId || ''} onChange={(e) => set({ clientId: e.target.value || undefined })}>
                        <option value="">— Seçilmedi —</option>
                        {clients.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name || 'Adsız müşteri'}
                          </option>
                        ))}
                      </select>
                      <button className="btn" onClick={() => setNewClient(true)}>
                        + Yeni
                      </button>
                    </div>
                  </label>
                  <label>
                    Konu (Objet, Fransızca)
                    <input value={doc.title} onChange={(e) => set({ title: e.target.value })} />
                  </label>
                  <label>
                    Tarih
                    <input type="date" value={doc.date} onChange={(e) => set({ date: e.target.value })} />
                  </label>
                  <label>
                    {isDevis ? 'Geçerlilik tarihi' : 'Son ödeme tarihi'}
                    <input type="date" value={doc.dueDate} onChange={(e) => set({ dueDate: e.target.value })} />
                  </label>
                </div>
              </section>

              <section className="card">
                <div className="card-head">
                  <h3>Satırlar</h3>
                  <div className="row nowrap">
                    <select value={planPick} onChange={(e) => setPlanPick(e.target.value)}>
                      <option value="">Plandan satır ekle…</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name || 'Adsız proje'}
                        </option>
                      ))}
                    </select>
                    <button
                      className="btn"
                      disabled={!planPick}
                      onClick={() => {
                        const p = projects.find((x) => x.id === planPick);
                        if (!p) return;
                        set({
                          lines: [...doc.lines, ...linesFromPlan(p, settings.catalog, { prestations: true, fournitures: false })],
                          projectId: doc.projectId || p.id,
                        });
                        setPlanPick('');
                      }}
                    >
                      Ekle
                    </button>
                  </div>
                </div>
                <LinesEditor lines={doc.lines} catalog={settings.catalog} onChange={(lines) => set({ lines })} />
              </section>

              <section className="card">
                <label>
                  Notlar / koşullar (belgede görünür, Fransızca)
                  <textarea rows={3} value={doc.notes} onChange={(e) => set({ notes: e.target.value })} />
                </label>
              </section>
            </div>

            <aside className="doc-side">
              <section className="card totals-card">
                <h3>Toplamlar</h3>
                <label>
                  TVA oranı
                  <select value={doc.tvaRate} onChange={(e) => set({ tvaRate: +e.target.value })}>
                    {TVA_RATES.map((r) => (
                      <option key={r} value={r}>
                        {r === 0 ? '%0 (TVA non applicable)' : `%${r.toLocaleString('tr-TR')}`}
                      </option>
                    ))}
                  </select>
                </label>
                <table className="kv">
                  <tbody>
                    <tr>
                      <td>Toplam HT</td>
                      <td>{money(t.ht)}</td>
                    </tr>
                    <tr>
                      <td>TVA</td>
                      <td>{money(t.tva)}</td>
                    </tr>
                    <tr className="grand">
                      <td>Toplam TTC</td>
                      <td>{money(t.ttc)}</td>
                    </tr>
                  </tbody>
                </table>
                {doc.projectId && (
                  <button className="btn block ghost" onClick={() => navigate('/plans/' + doc.projectId)}>
                    Bağlı planı aç
                  </button>
                )}
                <button
                  className="btn block"
                  onClick={() => {
                    const d = duplicateDoc(doc.id);
                    if (d) navigate('/doc/' + d.id);
                  }}
                >
                  Kopyasını oluştur
                </button>
                <button
                  className="btn block danger"
                  onClick={() => {
                    if (!confirmDelete) return setConfirmDelete(true);
                    deleteDoc(doc.id);
                    navigate(isDevis ? '/devis' : '/factures');
                  }}
                >
                  {confirmDelete ? 'Emin misin? Numara tekrar kullanılmaz' : 'Belgeyi sil'}
                </button>
              </section>
            </aside>
          </div>
        )}
      </div>

      <div className={preview ? 'preview-wrap' : 'print-only'}>
        <DocumentView doc={doc} client={client} settings={settings} linkedNumber={linked?.number} />
      </div>

      {newClient && (
        <ClientForm client={null} onClose={() => setNewClient(false)} onCreated={(c) => set({ clientId: c.id })} />
      )}
    </div>
  );
}
