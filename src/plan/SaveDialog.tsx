import { useState } from 'react';
import { findOrCreateClient } from '../data/entities';
import type { Client } from '../data/types';
import { Modal } from '../ui/Modal';
import type { Project } from './types';

/** Name the plan, attach a client (typed freely; new names become clients) and save. */
export function SaveDialog({ p, clients, onSave, onClose }: { p: Project; clients: Client[]; onSave: (msg: string) => void; onClose: () => void }) {
  const [name, setName] = useState(p.name === 'Yeni proje' ? '' : p.name);
  const [client, setClient] = useState(clients.find((c) => c.id === p.clientId)?.name || '');
  const [address, setAddress] = useState(p.address || '');
  const known = !!client.trim() && clients.some((c) => c.name.trim().toLocaleLowerCase('tr') === client.trim().toLocaleLowerCase('tr'));
  const save = () => {
    const c = findOrCreateClient(client);
    p.name = name.trim() || p.name || 'Yeni proje';
    p.clientId = c?.id;
    p.address = address.trim();
    onSave(c ? `Kaydedildi: ${p.name} · ${c.name}` : `Kaydedildi: ${p.name}`);
  };
  return (
    <Modal title="Planı kaydet" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label>
          Plan adı
          <input autoFocus value={name} placeholder="Örn. Dupont mutfak" maxLength={60} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Müşteri adı
          <input list="save-clients" value={client} placeholder="Yaz veya listeden seç" onChange={(e) => setClient(e.target.value)} />
          <datalist id="save-clients">
            {clients.map((c) => c.name && <option key={c.id} value={c.name} />)}
          </datalist>
        </label>
        {client.trim() && !known && <p className="hint">“{client.trim()}” yeni müşteri olarak Müşteriler listesine eklenecek.</p>}
        <label>
          Şantiye adresi
          <input value={address} placeholder="İsteğe bağlı" onChange={(e) => setAddress(e.target.value)} />
        </label>
        <div className="row-end">
          <button type="button" className="btn ghost" onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" className="btn primary">
            Kaydet
          </button>
        </div>
      </form>
    </Modal>
  );
}
