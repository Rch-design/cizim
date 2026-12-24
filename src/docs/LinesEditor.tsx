import { useState } from 'react';
import { lineFromCatalog, lineTotal, newLine } from '../data/documents';
import type { CatalogItem, DocLine } from '../data/types';
import { money, num } from '../lib/format';

interface Props {
  lines: DocLine[];
  catalog: CatalogItem[];
  onChange: (lines: DocLine[]) => void;
}

export function LinesEditor({ lines, catalog, onChange }: Props) {
  const [pick, setPick] = useState('');
  const set = (id: string, patch: Partial<DocLine>) => onChange(lines.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= lines.length) return;
    const next = [...lines];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <div className="lines-editor">
      <div className="lines-head">
        <span>Açıklama (Fransızca)</span>
        <span>Miktar</span>
        <span>Birim</span>
        <span>Birim fiyat HT</span>
        <span>Toplam HT</span>
        <span />
      </div>
      {lines.map((l, i) => (
        <div key={l.id} className={'line-row' + (l.kind === 'title' ? ' is-title' : '')}>
          <textarea
            className="designation"
            rows={l.kind === 'title' ? 1 : Math.min(6, Math.max(2, Math.ceil(l.designation.length / 42)))}
            placeholder={l.kind === 'title' ? 'Bölüm başlığı' : 'Désignation'}
            value={l.designation}
            onChange={(e) => set(l.id, { designation: e.target.value })}
          />
          {l.kind === 'item' && (
            <>
              <label className="cell">
                <span>Miktar</span>
                <input type="number" step="0.01" value={l.qty} onChange={(e) => set(l.id, { qty: num(e.target.value) })} />
              </label>
              <label className="cell">
                <span>Birim</span>
                <input value={l.unit} onChange={(e) => set(l.id, { unit: e.target.value })} />
              </label>
              <label className="cell">
                <span>Birim fiyat HT</span>
                <input
                  type="number"
                  step="0.01"
                  value={l.unitPrice}
                  onChange={(e) => set(l.id, { unitPrice: num(e.target.value) })}
                />
              </label>
              <div className="cell total">
                <span>Toplam HT</span>
                <b>{money(lineTotal(l))}</b>
              </div>
            </>
          )}
          <div className="line-actions">
            <button className="btn small icon" aria-label="Yukarı" onClick={() => move(i, -1)}>
              ↑
            </button>
            <button className="btn small icon" aria-label="Aşağı" onClick={() => move(i, 1)}>
              ↓
            </button>
            <button
              className="btn small icon danger"
              aria-label="Satırı sil"
              onClick={() => onChange(lines.filter((x) => x.id !== l.id))}
            >
              ✕
            </button>
          </div>
        </div>
      ))}
      <div className="lines-add">
        <button className="btn" onClick={() => onChange([...lines, newLine()])}>
          + Satır
        </button>
        <button className="btn" onClick={() => onChange([...lines, newLine({ kind: 'title', unit: '', qty: 0 })])}>
          + Başlık
        </button>
        <select
          value={pick}
          onChange={(e) => {
            const c = catalog.find((x) => x.id === e.target.value);
            if (c) onChange([...lines, lineFromCatalog(c)]);
            setPick('');
          }}
        >
          <option value="">+ Fiyat listesinden ekle…</option>
          {catalog.map((c) => (
            <option key={c.id} value={c.id}>
              {c.designation.slice(0, 70)} — {money(c.price)}/{c.unit}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
