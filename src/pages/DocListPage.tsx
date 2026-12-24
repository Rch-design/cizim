import { useMemo, useState } from 'react';
import { useApp } from '../data/store';
import { computeTotals, createDoc, STATUS_LABEL } from '../data/documents';
import type { DocType } from '../data/types';
import { money, trDate } from '../lib/format';
import { navigate } from '../lib/router';

export function DocListPage({ type }: { type: DocType }) {
  const documents = useApp((s) => s.documents);
  const clients = useApp((s) => s.clients);
  const [status, setStatus] = useState('all');
  const docs = useMemo(
    () =>
      documents
        .filter((d) => d.type === type && (status === 'all' || d.status === status))
        .sort((a, b) => b.number.localeCompare(a.number)),
    [documents, type, status],
  );
  const statuses = type === 'devis' ? ['draft', 'sent', 'accepted', 'refused'] : ['unpaid', 'paid'];
  const total = docs.reduce((t, d) => t + computeTotals(d).ttc, 0);
  const clientName = (id?: string) => clients.find((c) => c.id === id)?.name || '—';

  return (
    <div>
      <div className="page-head">
        <h1>{type === 'devis' ? 'Devisler (teklifler)' : 'Faturalar'}</h1>
        <button className="btn primary" onClick={() => navigate('/doc/' + createDoc(type).id)}>
          + {type === 'devis' ? 'Yeni devis' : 'Yeni fatura'}
        </button>
      </div>
      <div className="filters">
        <button className="chip" aria-pressed={status === 'all'} onClick={() => setStatus('all')}>
          Tümü
        </button>
        {statuses.map((s) => (
          <button key={s} className="chip" aria-pressed={status === s} onClick={() => setStatus(s)}>
            {STATUS_LABEL[s]}
          </button>
        ))}
        <span className="spacer" />
        <span className="muted">
          {docs.length} belge · Toplam TTC <b>{money(total)}</b>
        </span>
      </div>
      {!docs.length && (
        <div className="empty card">
          {type === 'devis'
            ? 'Henüz devis yok. Bir plandan “Bu plandan devis oluştur” ile ya da boş bir devisle başla.'
            : 'Henüz fatura yok. Bir devisi “Faturaya dönüştür” ile faturalayabilirsin.'}
        </div>
      )}
      <div className="table-wrap">
        {!!docs.length && (
          <table className="doc-table">
            <thead>
              <tr>
                <th>Numara</th>
                <th>Tarih</th>
                <th>Müşteri</th>
                <th>Konu</th>
                <th>Durum</th>
                <th className="num">HT</th>
                <th className="num">TTC</th>
              </tr>
            </thead>
            <tbody>
              {docs.map((d) => {
                const t = computeTotals(d);
                return (
                  <tr key={d.id} onClick={() => navigate('/doc/' + d.id)}>
                    <td data-label="Numara">
                      <b>{d.number}</b>
                    </td>
                    <td data-label="Tarih">{trDate(d.date)}</td>
                    <td data-label="Müşteri">{clientName(d.clientId)}</td>
                    <td data-label="Konu">{d.title || '—'}</td>
                    <td data-label="Durum">
                      <span className={'badge ' + d.status}>{STATUS_LABEL[d.status]}</span>
                    </td>
                    <td data-label="HT" className="num">
                      {money(t.ht)}
                    </td>
                    <td data-label="TTC" className="num">
                      <b>{money(t.ttc)}</b>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
