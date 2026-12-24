import { useState } from 'react';
import { getState, replaceState, setState, useApp } from '../data/store';
import { importPrototypeBackup } from '../data/entities';
import { DEFAULT_CATALOG, TVA_RATES } from '../data/defaults';
import type { CatalogItem, Company, Settings } from '../data/types';
import { num, todayISO, uid } from '../lib/format';

const COMPANY_FIELDS: [keyof Company, string][] = [
  ['name', 'Firma adı'],
  ['address', 'Adres'],
  ['postalCode', 'Posta kodu'],
  ['city', 'Şehir'],
  ['phone', 'Telefon'],
  ['email', 'E-posta'],
  ['siret', 'SIRET'],
  ['tvaNumber', 'TVA numarası'],
  ['iban', 'IBAN'],
  ['bic', 'BIC'],
];

const KEY_LABEL: Record<string, string> = {
  doublage: 'Plan: doublage m²',
  cloison: 'Plan: cloison m²',
  plafond: 'Plan: tavan m²',
  isolation: 'Plan: yalıtım m²',
  plusvalue_hyd: 'Plan: hydro plaka m²',
  plusvalue_feu: 'Plan: yangın plaka m²',
};

export function SettingsPage() {
  const settings = useApp((s) => s.settings);
  const [msg, setMsg] = useState('');
  const set = (patch: Partial<Settings>) => setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
  const setCompany = (k: keyof Company, v: string) => set({ company: { ...settings.company, [k]: v } });
  const setItem = (id: string, patch: Partial<CatalogItem>) =>
    set({ catalog: settings.catalog.map((c) => (c.id === id ? { ...c, ...patch } : c)) });

  const download = () => {
    const blob = new Blob([JSON.stringify(getState(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `devis-facture-yedek-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setMsg('Yedek indirildi.');
  };

  const restore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const v = JSON.parse(await file.text());
      if (v && v.version === 1 && Array.isArray(v.documents)) {
        replaceState(v);
        setMsg('Yedek geri yüklendi.');
      } else if (v && v.items) {
        setMsg(importPrototypeBackup(v) + ' plan eski Placo Plan yedeğinden içe aktarıldı.');
      } else throw new Error('format');
    } catch {
      setMsg('Bu dosya okunamadı. Bu uygulamanın veya Placo Plan’ın yedeğini seç.');
    }
  };

  return (
    <div className="settings">
      <h1>Ayarlar</h1>
      <section className="card">
        <h3>Firma bilgileri (belgelerde görünür)</h3>
        <div className="grid2">
          {COMPANY_FIELDS.map(([k, label]) => (
            <label key={k}>
              {label}
              <input value={settings.company[k]} onChange={(e) => setCompany(k, e.target.value)} />
            </label>
          ))}
        </div>
      </section>

      <section className="card">
        <h3>Belge varsayılanları</h3>
        <div className="grid3">
          <label>
            Varsayılan TVA
            <select value={settings.defaultTva} onChange={(e) => set({ defaultTva: +e.target.value })}>
              {TVA_RATES.map((r) => (
                <option key={r} value={r}>
                  %{r.toLocaleString('tr-TR')}
                </option>
              ))}
            </select>
          </label>
          <label>
            Devis geçerliliği (gün)
            <input
              type="number"
              value={settings.devisValidityDays}
              onChange={(e) => set({ devisValidityDays: num(e.target.value) })}
            />
          </label>
          <label>
            Ödeme süresi (gün)
            <input type="number" value={settings.paymentDays} onChange={(e) => set({ paymentDays: num(e.target.value) })} />
          </label>
        </div>
        <label>
          Devis alt notu (Fransızca)
          <textarea rows={2} value={settings.devisFooter} onChange={(e) => set({ devisFooter: e.target.value })} />
        </label>
        <label>
          Fatura alt notu (Fransızca)
          <textarea rows={3} value={settings.factureFooter} onChange={(e) => set({ factureFooter: e.target.value })} />
        </label>
      </section>

      <section className="card">
        <div className="card-head">
          <h3>Fiyat listesi (HT, €)</h3>
          <div className="row">
            <button
              className="btn"
              onClick={() =>
                set({ catalog: [...settings.catalog, { id: uid('c'), designation: '', unit: 'u', price: 0 }] })
              }
            >
              + Kalem
            </button>
            <button className="btn ghost" onClick={() => set({ catalog: DEFAULT_CATALOG })}>
              Varsayılana dön
            </button>
          </div>
        </div>
        <p className="hint">
          “Plan:” etiketli kalemler plandan devis oluştururken otomatik kullanılır. Malzeme kalemleri ayrıntılı malzeme
          listesi seçildiğinde kullanılır.
        </p>
        <div className="catalog">
          {settings.catalog.map((c) => (
            <div key={c.id} className="catalog-row">
              <textarea rows={2} value={c.designation} onChange={(e) => setItem(c.id, { designation: e.target.value })} />
              <label className="cell">
                <span>Birim</span>
                <input value={c.unit} onChange={(e) => setItem(c.id, { unit: e.target.value })} />
              </label>
              <label className="cell">
                <span>Fiyat HT</span>
                <input
                  type="number"
                  step="0.01"
                  value={c.price}
                  onChange={(e) => setItem(c.id, { price: num(e.target.value) })}
                />
              </label>
              <span className="muted small">{c.key ? KEY_LABEL[c.key] || 'Plan: malzeme' : ''}</span>
              <button
                className="btn small icon danger"
                aria-label="Sil"
                onClick={() => set({ catalog: settings.catalog.filter((x) => x.id !== c.id) })}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <h3>Yedekleme</h3>
        <p className="hint">Tüm veriler yalnızca bu tarayıcıda saklanır. Düzenli olarak yedek indir.</p>
        <div className="row">
          <button className="btn primary" onClick={download}>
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
