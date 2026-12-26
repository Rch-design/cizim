import { useEffect, useState, type ReactNode } from 'react';
import type { Client } from '../data/types';
import { findOrCreateClient } from '../data/entities';
import { fmNum, num } from '../lib/format';
import type { PlanQuantities } from './calc';
import { cm, len, match, wt } from './geometry';
import { deleteFreeWall, setFreeWallLength, setThickness, setWallType, toggleMerge, type PlanModel } from './model';
import type { OpeningKind, PlateType, Project, Side, WallType } from './types';
import { NumInput } from '../ui/NumInput';
import { openSpan, wallLength } from './walls';

type Run = (commit?: boolean) => void;

export function ProjectPanel({ m, run, clients }: { m: PlanModel; run: Run; clients: Client[] }) {
  const p = m.p;
  const set = <K extends keyof Project>(k: K, v: Project[K]) => {
    p[k] = v;
    run();
  };
  return (
    <div>
      <label>
        Müşteri adı
        <input
          key={p.clientId || 'none'}
          list="panel-clients"
          defaultValue={clients.find((c) => c.id === p.clientId)?.name || ''}
          placeholder="Yaz veya listeden seç"
          onBlur={(e) => set('clientId', findOrCreateClient(e.target.value)?.id)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        <datalist id="panel-clients">{clients.map((c) => c.name && <option key={c.id} value={c.name} />)}</datalist>
      </label>
      <p className="hint">Listede olmayan bir ad yazarsan yeni müşteri olarak eklenir. Plan her değişiklikte bu cihaza otomatik kaydedilir.</p>
      <label>
        Şantiye adresi
        <input value={p.address || ''} onChange={(e) => set('address', e.target.value)} />
      </label>
      <label>
        Tavan yüksekliği (m)
        <NumInput step="0.01" value={p.h} onValue={(v) => set('h', Math.max(0, v))} />
      </label>
    </div>
  );
}

export function RoomPanel({ m, run, version }: { m: PlanModel; run: Run; version: number }) {
  const room = m.p.R[m.c] || m.p.R[0];
  if (!room) return <NoRoom />;
  return (
    <div>
      <p className="hint top">Plandaki bir odaya dokunarak seç.</p>
      <LockBox obj={room} what="oda" run={run}>
        <label>
          Oda adı
          <input value={room.n} onChange={(e) => ((room.n = e.target.value), run())} />
        </label>
        <div className="grid2">
          <label>
            En (m)
            <input
              type="number"
              step="0.05"
              key={'w' + version}
              defaultValue={room.w}
              onBlur={(e) => {
                const v = num(e.target.value);
                if (v >= 0.6) room.w = v;
                run();
              }}
            />
          </label>
          <label>
            Boy (m)
            <input
              type="number"
              step="0.05"
              key={'l' + version}
              defaultValue={room.l}
              onBlur={(e) => {
                const v = num(e.target.value);
                if (v >= 0.6) room.l = v;
                run();
              }}
            />
          </label>
        </div>
        <label>
          Odanın plakası
          <select value={room.pl || 'std'} onChange={(e) => ((room.pl = e.target.value as PlateType), run())}>
            <option value="std">Standart</option>
            <option value="hyd">Hydro (yeşil)</option>
            <option value="feu">Yangın (pembe)</option>
          </select>
        </label>
      </LockBox>
    </div>
  );
}

export function WallPanel({ m, run, version }: { m: PlanModel; run: Run; version: number }) {
  const R = m.p.R;
  const free = (m.p.W || []).find((w) => w.id === m.selW);
  if (free)
    return (
      <div>
        <h4>Kalemle çizilen duvar</h4>
        <LockBox obj={free} what="duvar" run={run}>
          <div className="grid2">
            <label>
              Uzunluk (cm)
              <input
                type="number"
                key={'fl' + version}
                defaultValue={Math.round(wallLength(free) * 100)}
                onBlur={(e) => (setFreeWallLength(m, free.id, num(e.target.value) / 100), run())}
              />
            </label>
            <label>
              Kalınlık (cm)
              <input
                type="number"
                step="0.5"
                key={'ft' + version}
                defaultValue={free.th}
                onBlur={(e) => {
                  const v = num(e.target.value);
                  if (v > 0) free.th = v;
                  run();
                }}
              />
            </label>
          </div>
          <label>
            Duvar tipi
            <select value={free.ty} onChange={(e) => ((free.ty = e.target.value as 'clo' | 'dbl'), run())}>
              <option value="clo">Cloison (iki yüz)</option>
              <option value="dbl">Doublage (tek yüz)</option>
            </select>
          </label>
          <p className="hint">
            Başlangıç: {free.ja ? 'birleşik' : 'serbest'} · Bitiş: {free.jb ? 'birleşik' : 'serbest'}. Planda turuncu uçları basılı tutup sürükleyerek
            uzat veya döndür, duvarı gövdesinden basılı tutup sürükleyerek taşı, ölçü yazısına dokunarak cm yaz. Birleşimi kaldırmak için birleşim
            noktasına dokun.
          </p>
          <button className="btn block danger" onClick={() => (deleteFreeWall(m, free.id), run())}>
            Duvarı sil
          </button>
        </LockBox>
      </div>
    );

  const room = R[m.c] || R[0];
  if (!room) return <p className="hint top">Plandaki bir duvara dokun. Kalemle duvar çizebilir veya + Oda ile oda ekleyebilirsin.</p>;
  const sel = m.sel;
  const near = sel ? match(R, room, sel) : [];
  const isJoined = near.some(([r]) => !!room.g && room.g === r.g);
  return (
    <div>
      {!sel && <p className="hint top">Ayarlamak için plan üzerinde bir duvara dokun.</p>}
      {sel && (
        <h4>
          {room.n} · {sel} duvarı
        </h4>
      )}
      <LockBox obj={room} what="oda" run={run}>
        <div className="grid2">
          <label>
            Duvar tipi
            <select disabled={!sel} value={sel ? wt(R, room, sel) : ''} onChange={(e) => (setWallType(m, e.target.value as WallType), run())}>
              {!sel && <option value="" />}
              <option value="dbl">Doublage</option>
              <option value="clo">Cloison (iki yüz)</option>
              <option value="none">Dokunulmayacak</option>
            </select>
          </label>
          <label>
            Kalınlık (cm)
            <input
              type="number"
              step="0.5"
              disabled={!sel}
              key={'th' + version}
              defaultValue={sel ? cm(R, room, sel) : ''}
              onBlur={(e) => (setThickness(m, num(e.target.value)), run())}
            />
          </label>
        </div>
        <button className="btn block" disabled={!near.length} onClick={() => (toggleMerge(m), run())}>
          {isJoined ? 'Odaları ayır' : 'Odaları birleştir'}
        </button>
      </LockBox>
    </div>
  );
}

export function OpeningsPanel({ m, run }: { m: PlanModel; run: Run }) {
  const room = m.p.R[m.c] || m.p.R[0];
  const W = m.p.W || [];
  const wall = W.find((q) => q.id === m.selW);
  const [t, setT] = useState<OpeningKind>('Kapı');
  const [side, setSide] = useState<Side>('A');
  const [dir, setDir] = useState(0);
  const [w, setW] = useState(0.9);
  const [h, setH] = useState(2.1);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (m.sel) setSide(m.sel);
  }, [m.sel]);

  if (!room && !wall) return <NoRoom />;
  const add = () => {
    const list = wall ? wall.o || [] : room.o.filter((a) => a.s === side);
    const [a, b] = wall ? openSpan(m.p.R, W, wall) : [0, len(room, side)];
    const used = list.reduce((s, o) => s + o.w, 0);
    if (w > 0 && h > 0 && h <= m.p.h && used + w <= b - a + 1e-6) {
      if (wall) (wall.o = wall.o || []).push({ t, w, h, r: dir });
      else room.o.push({ t, s: side, w, h, r: dir });
      setErr('');
      run();
    } else setErr('Sığmıyor: duvarın uzunluğunu ve yüksekliğini kontrol et.');
  };
  const items = wall ? (wall.o || []).map((o) => ({ o, label: '' })) : room.o.map((o) => ({ o, label: `, ${o.s} duvarı` }));
  const remove = (i: number) => {
    if (wall) {
      wall.o!.splice(i, 1);
      if (!wall.o!.length) delete wall.o;
    } else room.o.splice(i, 1);
    run();
  };

  return (
    <div>
      <p className="hint top">
        {wall ? `Seçili kalem duvarı: ${Math.round(wallLength(wall) * 100)} cm` : `Seçili oda: ${room.n}`}
        {wall ? ' · yerini değiştirmek için kapıya basılı tutup duvar boyunca sürükle' : ' · kalem duvarına eklemek için önce plandaki duvara dokun'}
      </p>
      <LockBox obj={wall || room} what={wall ? 'duvar' : 'oda'} run={run}>
        <div className="grid2">
          <label>
            Tür
            <select
              value={t}
              onChange={(e) => {
                const v = e.target.value as OpeningKind;
                setT(v);
                setW(v === 'Kapı' ? 0.9 : 1.2);
                setH(v === 'Kapı' ? 2.1 : 1.2);
              }}
            >
              <option value="Kapı">Kapı</option>
              <option value="Pencere">Pencere</option>
            </select>
          </label>
          {!wall && (
            <label>
              Duvar
              <select value={side} onChange={(e) => setSide(e.target.value as Side)}>
                {(['A', 'B', 'C', 'D'] as Side[]).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Genişlik (m)
            <NumInput step="0.01" value={w} onValue={setW} />
          </label>
          <label>
            Yükseklik (m)
            <NumInput step="0.01" value={h} onValue={setH} />
          </label>
          <label>
            Kapı yönü
            <select value={dir} disabled={t !== 'Kapı'} onChange={(e) => setDir(+e.target.value)}>
              <option value={0}>Sola açılır</option>
              <option value={1}>Sağa açılır</option>
            </select>
          </label>
          <div className="field-btn">
            <button className="btn primary" onClick={add}>
              Ekle
            </button>
          </div>
        </div>
        {err && <p className="warn">{err}</p>}
        <ul className="list">
          {items.map(({ o, label }, i) => (
            <li key={i}>
              <span>
                {o.t}
                {label}: {fmNum(o.w)} × {fmNum(o.h)} m
              </span>
              <span className="row">
                {o.t === 'Kapı' && (
                  <button className="btn small" onClick={() => ((o.r = o.r ? 0 : 1), run())}>
                    Yönü çevir
                  </button>
                )}
                <button className="btn small danger" onClick={() => remove(i)}>
                  Sil
                </button>
              </span>
            </li>
          ))}
        </ul>
      </LockBox>
    </div>
  );
}

export function QuantityPanel({ m, q, run }: { m: PlanModel; q: PlanQuantities; run: Run }) {
  const p = m.p;
  const setN = (k: 'pb' | 'sp' | 'f') => (v: number) => {
    p[k] = Math.max(0, v);
    run();
  };
  const setB = (k: 'mur' | 'pla' | 'iso') => (e: React.ChangeEvent<HTMLInputElement>) => {
    p[k] = e.target.checked;
    run();
  };
  return (
    <div>
      <div className="kpis">
        <div>
          <span>Doublage</span>
          <b>{fmNum(q.doublage)} m²</b>
        </div>
        <div>
          <span>Cloison</span>
          <b>{fmNum(q.cloison)} m²</b>
        </div>
        <div>
          <span>Tavan</span>
          <b>{fmNum(q.ceiling)} m²</b>
        </div>
        <div>
          <span>Yalıtım</span>
          <b>{fmNum(q.isolation)} m²</b>
        </div>
      </div>
      <table className="kv">
        <tbody>
          <tr>
            <td>Oda sayısı</td>
            <td>{q.rooms}</td>
          </tr>
          <tr>
            <td>Zemin alanı</td>
            <td>{fmNum(q.floor)} m²</td>
          </tr>
          {q.areas.map((a, i) => (
            <tr key={i}>
              <td>Kapalı alan {i + 1} (kalem duvarlarıyla)</td>
              <td>{fmNum(a)} m²</td>
            </tr>
          ))}
          <tr>
            <td>Kaplanacak duvar (net, tüm yüzler)</td>
            <td>{fmNum(q.wallNet)} m²</td>
          </tr>
          <StairRows q={q} />
          {q.plates.hyd > 0.01 && (
            <tr>
              <td>Hydro plaka yüzeyi</td>
              <td>{fmNum(q.plates.hyd)} m²</td>
            </tr>
          )}
          {q.plates.feu > 0.01 && (
            <tr>
              <td>Yangın plaka yüzeyi</td>
              <td>{fmNum(q.plates.feu)} m²</td>
            </tr>
          )}
        </tbody>
      </table>
      <div className="checks">
        <label>
          <input type="checkbox" checked={p.mur} onChange={setB('mur')} /> Duvar
        </label>
        <label>
          <input type="checkbox" checked={p.pla} onChange={setB('pla')} /> Tavan
        </label>
        <label>
          <input type="checkbox" checked={p.iso} onChange={setB('iso')} /> Yalıtım
        </label>
      </div>
      <h4>Malzeme listesi</h4>
      <div className="grid3">
        <label>
          Plaka boyu (m)
          <NumInput step="0.1" value={p.pb} onValue={setN('pb')} />
        </label>
        <label>
          Profil aralığı (m)
          <NumInput step="0.05" value={p.sp} onValue={setN('sp')} />
        </label>
        <label>
          Fire (%)
          <NumInput value={p.f} onValue={setN('f')} />
        </label>
      </div>
      <table className="kv">
        <tbody>
          {q.materials.map((x) => (
            <tr key={x.key}>
              <td>{x.label}</td>
              <td>
                {fmNum(x.qty)} {x.unit}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint">Miktarlar tahminidir: BA13 plaka 1,20 m, profiller 3 m. Sipariş vermeden önce şantiyeye göre kontrol et.</p>
      <button className="btn block" onClick={() => window.print()}>
        Planı ve metrajı yazdır (PDF)
      </button>
    </div>
  );
}

export function StairRows({ q }: { q: PlanQuantities }) {
  const z = q.stairs;
  if (!z.count) return null;
  return (
    <>
      {z.tremie > 0 && (
        <tr>
          <td>Merdiven boşluğu (tavandan düşüldü)</td>
          <td>{fmNum(z.tremie)} m²</td>
        </tr>
      )}
      {z.lining > 0 && (
        <tr>
          <td>Boşluk kenar kaplaması</td>
          <td>{fmNum(z.lining)} m²</td>
        </tr>
      )}
      {z.soffit > 0 && (
        <tr>
          <td>Merdiven altı (rampant)</td>
          <td>{fmNum(z.soffit)} m²</td>
        </tr>
      )}
      {z.sides > 0 && (
        <tr>
          <td>Merdiven yan kapatma</td>
          <td>{fmNum(z.sides)} m²</td>
        </tr>
      )}
    </>
  );
}

/** Shows a lock notice and disables the editing controls of a locked object. */
export function LockBox({ obj, what, run, children }: { obj: { lk?: boolean }; what: string; run: Run; children: ReactNode }) {
  return (
    <>
      {obj.lk && (
        <div className="lock-note" role="status">
          <span>🔒 Bu {what} kilitli: taşınamaz, boyutu değişmez, silinemez.</span>
          <button className="btn small" onClick={() => ((obj.lk = undefined), run())}>
            Kilidi aç
          </button>
        </div>
      )}
      <fieldset className="lock-fs" disabled={!!obj.lk}>
        {children}
      </fieldset>
    </>
  );
}

function NoRoom() {
  return <p className="hint top">Planda henüz oda yok. Araç çubuğundaki + Oda ile ekle.</p>;
}
