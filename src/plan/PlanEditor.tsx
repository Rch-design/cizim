import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useApp } from '../data/store';
import { saveProject } from '../data/entities';
import { createDevisFromPlan } from '../data/documents';
import { navigate } from '../lib/router';
import { fmNum, num } from '../lib/format';
import { computeQuantities } from './calc';
import { cm, len, match, wt } from './geometry';
import {
  addRoom,
  applyDimension,
  createModel,
  deleteRoom,
  recordHistory,
  setThickness,
  setWallType,
  toggleMerge,
  undo,
  type PlanModel,
} from './model';
import { PlanCanvas, type DimensionEdit } from './PlanCanvas';
import { planSvgStandalone } from './render';
import { SlopeCalculator } from './SlopeCalculator';
import type { OpeningKind, PlateType, Project, Side, WallType } from './types';
import { Modal } from '../ui/Modal';

type Tab = 'draw' | 'qty' | 'slope';

export function PlanEditor({ project }: { project: Project }) {
  const clients = useApp((s) => s.clients);
  const modelRef = useRef<PlanModel | null>(null);
  if (!modelRef.current || modelRef.current.p.id !== project.id) modelRef.current = createModel(project);
  const m = modelRef.current;
  const p = m.p;
  const [version, bump] = useReducer((x: number) => x + 1, 0);
  const [tab, setTab] = useState<Tab>('draw');
  const [dim, setDim] = useState<DimensionEdit | null>(null);
  const [err, setErr] = useState('');
  const [devisOpen, setDevisOpen] = useState(false);

  /** Re-render and, when no drag is in progress, persist + record undo. */
  const run = (commit = true) => {
    if (commit && !m.drag) {
      recordHistory(m);
      saveProject(structuredClone(p));
    }
    bump();
  };

  const q = useMemo(() => computeQuantities(p.R, p), [version, p]); // eslint-disable-line react-hooks/exhaustive-deps
  const room = p.R[m.c] || p.R[0];
  const sel = m.sel;
  const near = sel ? match(p.R, room, sel) : [];
  const isJoined = near.some(([r]) => !!room.g && room.g === r.g);

  const setField = <K extends keyof Project>(k: K, v: Project[K]) => {
    p[k] = v;
    run();
  };

  return (
    <div className="plan-page">
      <div className="no-print">
        <div className="page-head">
          <button className="btn ghost" onClick={() => navigate('/plans')}>
            ← Planlar
          </button>
          <input
            className="title-input"
            value={p.name}
            placeholder="Proje adı"
            maxLength={60}
            onChange={(e) => setField('name', e.target.value)}
          />
        </div>
        <div className="segmented">
          <button aria-pressed={tab === 'draw'} onClick={() => setTab('draw')}>
            Çizim
          </button>
          <button aria-pressed={tab === 'qty'} onClick={() => setTab('qty')}>
            Metraj ve malzeme
          </button>
          <button aria-pressed={tab === 'slope'} onClick={() => setTab('slope')}>
            Çatı katı
          </button>
        </div>

        {tab === 'draw' && (
          <div className="plan-layout">
            <div className="plan-main">
              <div className="toolbar">
                <button className="btn" onClick={() => (addRoom(m), run())}>
                  + Oda ekle
                </button>
                <button className="btn" disabled={p.R.length < 2} onClick={() => (deleteRoom(m), run())}>
                  Odayı sil
                </button>
                <button
                  className="btn"
                  aria-pressed={m.pen}
                  onClick={() => {
                    m.pen = !m.pen;
                    bump();
                  }}
                >
                  ✎ Kalem {m.pen ? 'açık' : 'kapalı'}
                </button>
                <button className="btn" disabled={!m.hist.length} onClick={() => (undo(m), run())}>
                  ↶ Geri al
                </button>
                <span className="spacer" />
                <button className="btn icon" aria-label="Küçült" onClick={() => ((m.z = Math.max(0.5, m.z / 1.3)), bump())}>
                  −
                </button>
                <button className="btn" onClick={() => ((m.z = 1), (m.px = m.py = 0), bump())}>
                  Sığdır
                </button>
                <button className="btn icon" aria-label="Büyüt" onClick={() => ((m.z = Math.min(6, m.z * 1.3)), bump())}>
                  +
                </button>
              </div>
              <PlanCanvas
                m={m}
                version={version}
                onChange={(commit) => run(commit)}
                onDimension={(d) => setDim(d)}
              />
              <p className="hint">
                Odayı taşımak için içinden, boyutunu değiştirmek için duvarından sürükle. Bir ölçüye dokunarak cm
                cinsinden yeni değer yazabilirsin. Kapı ve pencereler duvar boyunca sürüklenebilir. Fare tekerleği veya iki
                parmakla yakınlaştır.
              </p>
              {q.overlap && <p className="warn">Uyarı: bazı odalar üst üste biniyor, hesap fazla çıkar.</p>}
            </div>

            <aside className="plan-side">
              <section className="card">
                <h3>Proje</h3>
                <div className="grid2">
                  <label>
                    Müşteri
                    <select value={p.clientId || ''} onChange={(e) => setField('clientId', e.target.value || undefined)}>
                      <option value="">— Seçilmedi —</option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name || 'Adsız müşteri'}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Tavan yüksekliği (m)
                    <input
                      type="number"
                      step="0.01"
                      value={p.h}
                      onChange={(e) => setField('h', Math.max(0, num(e.target.value)))}
                    />
                  </label>
                </div>
                <label>
                  Şantiye adresi
                  <input value={p.address || ''} onChange={(e) => setField('address', e.target.value)} />
                </label>
              </section>

              <QuantitySummary q={q} onDevis={() => setDevisOpen(true)} onPrint={() => window.print()} />

              <section className="card">
                <h3>Seçili oda</h3>
                <div className="grid3">
                  <label>
                    Oda adı
                    <input value={room.n} onChange={(e) => ((room.n = e.target.value), run())} />
                  </label>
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
                <h4>Seçili duvar {sel ? `(${sel})` : ''}</h4>
                {!sel && <p className="hint">Ayarlamak için plan üzerinde bir duvara dokun.</p>}
                <div className="grid2">
                  <label>
                    Duvar tipi
                    <select
                      disabled={!sel}
                      value={sel ? wt(p.R, room, sel) : ''}
                      onChange={(e) => (setWallType(m, e.target.value as WallType), run())}
                    >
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
                      defaultValue={sel ? cm(p.R, room, sel) : ''}
                      onBlur={(e) => (setThickness(m, num(e.target.value)), run())}
                    />
                  </label>
                </div>
                <button className="btn block" disabled={!near.length} onClick={() => (toggleMerge(m), run())}>
                  {isJoined ? 'Odaları ayır' : 'Odaları birleştir'}
                </button>
              </section>

              <OpeningsPanel m={m} run={run} err={err} setErr={setErr} />
            </aside>
          </div>
        )}

        {tab === 'qty' && <QuantityDetails m={m} q={q} run={run} onDevis={() => setDevisOpen(true)} />}
        {tab === 'slope' && <SlopeCalculator waste={p.f} plateLength={p.pb} />}
      </div>

      <PlanPrint project={p} q={q} />

      {dim && (
        <Modal title="Yeni ölçü" onClose={() => setDim(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyDimension(m, dim, dim.value);
              setDim(null);
              run();
            }}
          >
            <label>
              Ölçü (cm)
              <input
                autoFocus
                type="number"
                inputMode="numeric"
                value={dim.value}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setDim({ ...dim, value: num(e.target.value) })}
              />
            </label>
            <div className="row-end">
              <button type="button" className="btn ghost" onClick={() => setDim(null)}>
                Vazgeç
              </button>
              <button className="btn primary">Uygula</button>
            </div>
          </form>
        </Modal>
      )}
      {devisOpen && <DevisFromPlanDialog project={p} onClose={() => setDevisOpen(false)} />}
    </div>
  );
}

function QuantitySummary({
  q,
  onDevis,
  onPrint,
}: {
  q: ReturnType<typeof computeQuantities>;
  onDevis: () => void;
  onPrint: () => void;
}) {
  return (
    <section className="card qty-card">
      <h3>Metraj</h3>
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
      <p className="hint">
        {q.rooms} oda · zemin {fmNum(q.floor)} m² · kaplanacak duvar (net, tüm yüzler) {fmNum(q.wallNet)} m²
      </p>
      <div className="row-end">
        <button className="btn ghost" onClick={onPrint}>
          Planı yazdır
        </button>
        <button className="btn primary" onClick={onDevis}>
          Bu plandan devis oluştur
        </button>
      </div>
    </section>
  );
}

function OpeningsPanel({
  m,
  run,
  err,
  setErr,
}: {
  m: PlanModel;
  run: (commit?: boolean) => void;
  err: string;
  setErr: (s: string) => void;
}) {
  const room = m.p.R[m.c] || m.p.R[0];
  const [t, setT] = useState<OpeningKind>('Kapı');
  const [side, setSide] = useState<Side>('A');
  const [dir, setDir] = useState(0);
  const [w, setW] = useState(0.9);
  const [h, setH] = useState(2.1);
  useEffect(() => {
    if (m.sel) setSide(m.sel);
  }, [m.sel]);
  const sideValue = side;

  const add = () => {
    const used = room.o.filter((a) => a.s === sideValue).reduce((s, a) => s + a.w, 0);
    if (w > 0 && h > 0 && h <= m.p.h && used + w <= len(room, sideValue)) {
      room.o.push({ t, s: sideValue, w, h, r: dir });
      setErr('');
      run();
    } else setErr('Sığmıyor: duvarın uzunluğunu ve yüksekliğini kontrol et.');
  };

  return (
    <section className="card">
      <h3>Kapı ve pencere</h3>
      <div className="grid3">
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
        <label>
          Duvar
          <select value={sideValue} onChange={(e) => setSide(e.target.value as Side)}>
            {(['A', 'B', 'C', 'D'] as Side[]).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Kapı yönü
          <select value={dir} disabled={t !== 'Kapı'} onChange={(e) => setDir(+e.target.value)}>
            <option value={0}>Sola açılır</option>
            <option value={1}>Sağa açılır</option>
          </select>
        </label>
        <label>
          Genişlik (m)
          <input type="number" step="0.01" value={w} onChange={(e) => setW(num(e.target.value))} />
        </label>
        <label>
          Yükseklik (m)
          <input type="number" step="0.01" value={h} onChange={(e) => setH(num(e.target.value))} />
        </label>
        <div className="field-btn">
          <button className="btn primary" onClick={add}>
            Ekle
          </button>
        </div>
      </div>
      {err && <p className="warn">{err}</p>}
      <ul className="list">
        {room.o.map((o, i) => (
          <li key={i}>
            <span>
              {o.t}, {o.s} duvarı: {fmNum(o.w)} × {fmNum(o.h)} m
            </span>
            <span className="row">
              {o.t === 'Kapı' && (
                <button className="btn small" onClick={() => ((o.r = o.r ? 0 : 1), run())}>
                  Yönü çevir
                </button>
              )}
              <button className="btn small danger" onClick={() => (room.o.splice(i, 1), run())}>
                Sil
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function QuantityDetails({
  m,
  q,
  run,
  onDevis,
}: {
  m: PlanModel;
  q: ReturnType<typeof computeQuantities>;
  run: () => void;
  onDevis: () => void;
}) {
  const p = m.p;
  const setN = (k: 'pb' | 'sp' | 'f') => (e: React.ChangeEvent<HTMLInputElement>) => {
    p[k] = Math.max(0, num(e.target.value));
    run();
  };
  const setB = (k: 'mur' | 'pla' | 'iso') => (e: React.ChangeEvent<HTMLInputElement>) => {
    p[k] = e.target.checked;
    run();
  };
  return (
    <div className="qty-layout">
      <section className="card">
        <h3>Alan</h3>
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
            <tr>
              <td>Kaplanacak duvar (net, tüm yüzler)</td>
              <td>{fmNum(q.wallNet)} m²</td>
            </tr>
            <tr>
              <td>Doublage (net)</td>
              <td>{fmNum(q.doublage)} m²</td>
            </tr>
            <tr>
              <td>Cloison (net, tek yüz ölçüsü)</td>
              <td>{fmNum(q.cloison)} m²</td>
            </tr>
            <tr>
              <td>Tavan</td>
              <td>{fmNum(q.ceiling)} m²</td>
            </tr>
            <tr>
              <td>Yalıtım (net)</td>
              <td>{fmNum(q.isolation)} m²</td>
            </tr>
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
      </section>
      <section className="card">
        <h3>Malzeme listesi</h3>
        <div className="grid3">
          <label>
            Plaka boyu (m)
            <input type="number" step="0.1" value={p.pb} onChange={setN('pb')} />
          </label>
          <label>
            Profil aralığı (m)
            <input type="number" step="0.05" value={p.sp} onChange={setN('sp')} />
          </label>
          <label>
            Fire (%)
            <input type="number" value={p.f} onChange={setN('f')} />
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
        <p className="hint">
          Miktarlar tahminidir: BA13 plaka 1,20 m, profiller 3 m. Vida, askı, bant ve derz alçısı ortalama katsayılarla
          hesaplanır. Sipariş vermeden önce şantiyeye göre kontrol et.
        </p>
        <div className="row-end">
          <button className="btn ghost" onClick={() => window.print()}>
            Yazdır (PDF)
          </button>
          <button className="btn primary" onClick={onDevis}>
            Bu plandan devis oluştur
          </button>
        </div>
      </section>
    </div>
  );
}

function DevisFromPlanDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const clients = useApp((s) => s.clients);
  const [clientId, setClientId] = useState(project.clientId || '');
  const [prestations, setPrestations] = useState(true);
  const [fournitures, setFournitures] = useState(false);
  return (
    <Modal title="Plandan devis oluştur" onClose={onClose}>
      <label>
        Müşteri
        <select value={clientId} onChange={(e) => setClientId(e.target.value)}>
          <option value="">— Sonra seçilecek —</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name || 'Adsız müşteri'}
            </option>
          ))}
        </select>
      </label>
      <div className="checks col">
        <label>
          <input type="checkbox" checked={prestations} onChange={(e) => setPrestations(e.target.checked)} /> İşçilik +
          malzeme satırları (m² bazında: doublage, cloison, tavan, yalıtım)
        </label>
        <label>
          <input type="checkbox" checked={fournitures} onChange={(e) => setFournitures(e.target.checked)} /> Ayrıntılı
          malzeme listesi (adet bazında fourniture satırları)
        </label>
      </div>
      <p className="hint">Birim fiyatlar Ayarlar &gt; Fiyat listesi’nden alınır. Satırları sonra düzenleyebilirsin.</p>
      <div className="row-end">
        <button className="btn ghost" onClick={onClose}>
          Vazgeç
        </button>
        <button
          className="btn primary"
          disabled={!prestations && !fournitures}
          onClick={() => {
            const d = createDevisFromPlan(project, { prestations, fournitures }, clientId || undefined);
            onClose();
            navigate('/doc/' + d.id);
          }}
        >
          Devis oluştur
        </button>
      </div>
    </Modal>
  );
}

function PlanPrint({ project, q }: { project: Project; q: ReturnType<typeof computeQuantities> }) {
  const svg = useMemo(
    () => planSvgStandalone(project.R, project.K, project.name),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q],
  );
  return (
    <div className="print-only plan-print">
      <div dangerouslySetInnerHTML={{ __html: svg }} />
      <h2>Metraj</h2>
      <table className="kv">
        <tbody>
          <tr>
            <td>Doublage (net)</td>
            <td>{fmNum(q.doublage)} m²</td>
          </tr>
          <tr>
            <td>Cloison (net)</td>
            <td>{fmNum(q.cloison)} m²</td>
          </tr>
          <tr>
            <td>Tavan</td>
            <td>{fmNum(q.ceiling)} m²</td>
          </tr>
          <tr>
            <td>Yalıtım</td>
            <td>{fmNum(q.isolation)} m²</td>
          </tr>
        </tbody>
      </table>
      <h2>Malzeme listesi</h2>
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
    </div>
  );
}
