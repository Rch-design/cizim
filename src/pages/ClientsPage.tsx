import { useMemo, useState } from 'react';
import { useApp } from '../data/store';
import { createClient, deleteClient, updateClient } from '../data/entities';
import { computeTotals } from '../data/documents';
import type { Client } from '../data/types';
import { money } from '../lib/format';
import { navigate } from '../lib/router';
import { Modal } from '../ui/Modal';

export function ClientsPage() {
  const clients = useApp((s) => s.clients);
  const documents = useApp((s) => s.documents);
  const [editing, setEditing] = useState<Client | 'new' | null>(null);
  const [query, setQuery] = useState('');
  const list = useMemo(() => {
    const ql = query.trim().toLowerCase();
    return [...clients]
      .filter((c) => !ql || [c.name, c.city, c.email, c.phone].join(' ').toLowerCase().includes(ql))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }, [clients, query]);

  return (
    <div>
      <div className="page-head">
        <h1>Müşteriler</h1>
        <button className="btn primary" onClick={() => setEditing('new')}>
          + Yeni müşteri
        </button>
      </div>
      <input className="search" placeholder="Ara: ad, şehir, e-posta…" value={query} onChange={(e) => setQuery(e.target.value)} />
      {!clients.length && <div className="empty card">Henüz müşteri yok.</div>}
      <div className="cards">
        {list.map((c) => {
          const docs = documents.filter((d) => d.clientId === c.id);
          const billed = docs.filter((d) => d.type === 'facture').reduce((t, d) => t + computeTotals(d).ttc, 0);
          return (
            <article key={c.id} className="card item-card" onClick={() => setEditing(c)}>
              <div>
                <h3>{c.name || 'Adsız müşteri'}</h3>
                <p className="muted">
                  {[c.address, [c.postalCode, c.city].filter(Boolean).join(' ')].filter(Boolean).join(', ') || 'Adres yok'}
                </p>
                <p className="muted small">
                  {[c.phone, c.email].filter(Boolean).join(' · ')}
                  {docs.length ? ` · ${docs.length} belge · faturalanan ${money(billed)}` : ''}
                </p>
              </div>
              <div className="row" onClick={(e) => e.stopPropagation()}>
                {docs.map((d) => (
                  <button key={d.id} className="chip" onClick={() => navigate('/doc/' + d.id)}>
                    {d.number}
                  </button>
                ))}
              </div>
            </article>
          );
        })}
      </div>
      {editing && <ClientForm client={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

export function ClientForm({
  client,
  onClose,
  onCreated,
}: {
  client: Client | null;
  onClose: () => void;
  onCreated?: (c: Client) => void;
}) {
  const [v, setV] = useState<Partial<Client>>(client || {});
  const [confirm, setConfirm] = useState(false);
  const f = (k: keyof Client) => ({
    value: (v[k] as string) || '',
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value }),
  });
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (client) updateClient(client.id, v);
    else {
      const created = createClient(v);
      onCreated?.(created);
    }
    onClose();
  };
  return (
    <Modal title={client ? 'Müşteriyi düzenle' : 'Yeni müşteri'} onClose={onClose}>
      <form onSubmit={save}>
        <label>
          Ad soyad / Firma
          <input required autoFocus {...f('name')} />
        </label>
        <label>
          Adres
          <input {...f('address')} />
        </label>
        <div className="grid2">
          <label>
            Posta kodu
            <input {...f('postalCode')} />
          </label>
          <label>
            Şehir
            <input {...f('city')} />
          </label>
          <label>
            Telefon
            <input type="tel" {...f('phone')} />
          </label>
          <label>
            E-posta
            <input type="email" {...f('email')} />
          </label>
        </div>
        <label>
          SIRET (firma ise)
          <input {...f('siret')} />
        </label>
        <label>
          Notlar
          <textarea rows={2} {...f('notes')} />
        </label>
        <div className="row-end">
          {client && (
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                if (!confirm) return setConfirm(true);
                deleteClient(client.id);
                onClose();
              }}
            >
              {confirm ? 'Emin misin?' : 'Sil'}
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn ghost" onClick={onClose}>
            Vazgeç
          </button>
          <button className="btn primary">Kaydet</button>
        </div>
      </form>
    </Modal>
  );
}
