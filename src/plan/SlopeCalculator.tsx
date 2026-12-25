import { useState } from 'react';
import { fmNum, num } from '../lib/format';
import { computeSlope } from './calc';
import { NumInput } from '../ui/NumInput';

/** Attic room (çatı katı) surface calculator, independent from the house plan. */
export function SlopeCalculator({ waste, plateLength }: { waste: number; plateLength: number }) {
  const [v, setV] = useState({ L: 4, W: 3.5, a: 1, b: 2.5, p: 1.8, k: 1 });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLSelectElement>) => setV({ ...v, [k]: num(e.target.value) });
  const setN = (k: keyof typeof v) => (x: number) => setV({ ...v, [k]: x });
  const r = computeSlope(v);
  const m2 = (x: number) => fmNum(x) + ' m²';
  return (
    <div>
      <div className="grid2">
        <label>
          Oda boyu (m)
          <NumInput step="0.01" value={v.L} onValue={setN('L')} />
        </label>
        <label>
          Oda eni (m)
          <NumInput step="0.01" value={v.W} onValue={setN('W')} />
        </label>
        <label>
          Alçak duvar (m)
          <NumInput step="0.01" value={v.a} onValue={setN('a')} />
        </label>
        <label>
          Düz tavan yüksekliği (m)
          <NumInput step="0.01" value={v.b} onValue={setN('b')} />
        </label>
        <label>
          Eğimin yatay mesafesi (m)
          <NumInput step="0.01" value={v.p} onValue={setN('p')} />
        </label>
        <label>
          Eğim
          <select value={v.k} onChange={set('k')}>
            <option value={1}>Tek taraf</option>
            <option value={2}>İki taraf</option>
          </select>
        </label>
      </div>
      <table className="kv">
        <tbody>
          {r.ok ? (
            <>
              <tr><td>Eğim uzunluğu</td><td>{fmNum(r.run)} m</td></tr>
              <tr><td>Eğim açısı</td><td>{fmNum(r.angle)}°</td></tr>
              <tr><td>Eğimli tavan</td><td>{m2(r.oblique)}</td></tr>
              <tr><td>Düz tavan</td><td>{m2(r.flat)}</td></tr>
              <tr><td>Uzun duvarlar</td><td>{m2(r.walls)}</td></tr>
              <tr><td>Üçgenli yan duvarlar</td><td>{m2(r.gable)}</td></tr>
              <tr><td>Toplam</td><td>{m2(r.total)}</td></tr>
              <tr>
                <td>BA13 plaka</td>
                <td>{Math.ceil((r.total * (1 + waste / 100)) / (1.2 * (plateLength || 2.5)))} adet</td>
              </tr>
            </>
          ) : (
            <tr><td>Ölçüleri kontrol et</td><td>Eğim odaya sığmalı</td></tr>
          )}
        </tbody>
      </table>
      <p className="hint">
        Eğim, odanın boyu yönünde uzanır. Fire ve plaka boyu Metraj panelinden alınır. Bu sonuçlar evin malzeme
        listesine eklenmez.
      </p>
    </div>
  );
}
