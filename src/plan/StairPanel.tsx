import { fmNum, num } from '../lib/format';
import { LockBox } from './panels';
import { addStair, deleteStair, type PlanModel } from './model';
import { viewBox } from './render';
import { stairCalc } from './stairs';
import type { Side, Stair } from './types';

type Run = (commit?: boolean) => void;

const DIRS: [Side, string][] = [
  ['A', 'Yukarı ↑'],
  ['B', 'Sağa →'],
  ['C', 'Aşağı ↓'],
  ['D', 'Sola ←'],
];

/** Number input in cm that writes metres (or cm) back on blur, like the other plan panels. */
function CmField({
  label,
  value,
  onSet,
  k,
  placeholder,
}: {
  label: string;
  value: number | undefined;
  onSet: (cm: number) => void;
  k: string;
  placeholder?: string;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        inputMode="numeric"
        key={k}
        defaultValue={value === undefined ? '' : Math.round(value * 10) / 10}
        placeholder={placeholder}
        onBlur={(e) => onSet(e.target.value === '' ? NaN : num(e.target.value))}
      />
    </label>
  );
}

export function StairPanel({ m, run, version }: { m: PlanModel; run: Run; version: number }) {
  const S = m.p.S || [];
  const z = S.find((s) => s.id === m.selS);
  const add = () => {
    // where the user is looking; on phones the panel sheet covers the lower part of the plan
    const vb = m.base && viewBox(m.base, m.z, m.px, m.py);
    addStair(m, vb ? [vb[0] + vb[2] / 2, vb[1] + vb[3] * (window.matchMedia('(max-width: 860px)').matches ? 0.28 : 0.5)] : undefined);
    run();
  };
  return (
    <div>
      <p className="hint top">Plandaki merdivene dokunarak seç, basılı tutup sürükleyerek taşı.</p>
      <button className="btn block" onClick={add}>
        + Merdiven ekle
      </button>
      {S.length > 1 && (
        <div className="chips">
          {S.map((s, i) => (
            <button key={s.id} className="btn small" aria-pressed={s.id === m.selS} onClick={() => ((m.selS = s.id), run(false))}>
              Merdiven {i + 1}
            </button>
          ))}
        </div>
      )}
      {z ? (
        <LockBox obj={z} what="merdiven" run={run}>
          <StairForm key={z.id} z={z} m={m} run={run} version={version} />
        </LockBox>
      ) : (
        S.length > 0 && <p className="hint">Düzenlemek için bir merdiven seç.</p>
      )}
    </div>
  );
}

function StairForm({ z, m, run, version }: { z: Stair; m: PlanModel; run: Run; version: number }) {
  const c = stairCalc(z);
  const k = (f: string) => f + version;
  const setM = (f: 'wd' | 'rn' | 'H', min: number) => (v: number) => {
    if (v / 100 >= min) z[f] = v / 100;
    run();
  };
  const ok = (b: boolean) => (b ? 'ok' : 'bad');
  return (
    <div className="stair-form">
      <div className="grid2">
        <CmField label="Genişlik (cm)" k={k('wd')} value={z.wd * 100} onSet={setM('wd', 0.5)} />
        <CmField label="Yatay boy (cm)" k={k('rn')} value={z.rn * 100} onSet={setM('rn', 0.5)} />
        <CmField label="Kat yüksekliği (cm)" k={k('H')} value={z.H * 100} onSet={setM('H', 0.5)} />
        <label>
          Çıkış yönü
          <select
            value={z.dir}
            onChange={(e) => {
              z.dir = e.target.value as Side;
              run();
            }}
          >
            {DIRS.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="hint">Kat yüksekliği: alt kat döşemesinden üst kat döşemesine.</p>

      <div className="kpis stair-kpis">
        <div className={ok(c.riserOk)}>
          <span>Rıht (basamak yüksekliği)</span>
          <b>
            {c.n} × {fmNum(c.riser * 100)} cm
          </b>
        </div>
        <div className={ok(c.goingOk)}>
          <span>Basamak derinliği</span>
          <b>
            {c.n - 1} × {fmNum(c.going * 100)} cm
          </b>
        </div>
        <div className={ok(c.blondelOk)}>
          <span>Blondel (2h + g)</span>
          <b>{fmNum(c.blondel * 100)} cm</b>
        </div>
        <div>
          <span>Eğim</span>
          <b>{fmNum(c.angle)}°</b>
        </div>
      </div>
      {!(c.riserOk && c.goingOk && c.blondelOk) && (
        <div className="warn-box">
          <p>Rahat bir merdiven için 2h + g değeri 60–65 cm, rıht 16–20 cm, basamak derinliği en az 22 cm olmalı.</p>
          <button className="btn small" onClick={() => ((z.rn = Math.round(c.idealRun * 100) / 100), run())}>
            Yatay boyu {Math.round(c.idealRun * 100)} cm yap
          </button>
        </div>
      )}

      <h4>Merdiven boşluğu (trémie)</h4>
      <label className="check">
        <input type="checkbox" checked={z.tr} onChange={(e) => ((z.tr = e.target.checked), run())} /> Tavanda merdiven boşluğu var
      </label>
      {z.tr && (
        <>
          <div className="grid2">
            <CmField
              label="Boşluk boyu (cm)"
              k={k('tl')}
              value={z.tl === undefined ? undefined : z.tl * 100}
              placeholder={`otomatik: ${Math.round(c.tremieMin * 100)}`}
              onSet={(v) => {
                z.tl = Number.isFinite(v) && v > 0 ? v / 100 : undefined;
                run();
              }}
            />
            <CmField
              label="Döşeme kalınlığı (cm)"
              k={k('e')}
              value={z.e}
              onSet={(v) => {
                if (v >= 0) z.e = v;
                run();
              }}
            />
            <CmField
              label="Kenar kaplama yüksekliği (cm)"
              k={k('trH')}
              value={z.trH}
              onSet={(v) => {
                if (v >= 0) z.trH = v;
                run();
              }}
            />
          </div>
          <p className={z.tl !== undefined && z.tl < c.tremieMin - 0.005 ? 'warn' : 'hint'}>
            2 m baş yüksekliği için boşluk en az {Math.round(c.tremieMin * 100)} cm olmalı.
            {z.tl !== undefined && (
              <>
                {' '}
                <button className="link" onClick={() => ((z.tl = undefined), run())}>
                  Otomatiğe dön
                </button>
              </>
            )}
          </p>
        </>
      )}

      <h4>Merdiven altı</h4>
      <label className="check">
        <input type="checkbox" checked={z.soffit} onChange={(e) => ((z.soffit = e.target.checked), run())} /> Altı alçıpan kaplanacak (rampant)
      </label>
      <label>
        Yan kapatma (üçgen duvar)
        <select value={z.side} onChange={(e) => ((z.side = +e.target.value as 0 | 1 | 2), run())}>
          <option value={0}>Yok</option>
          <option value={1}>Bir yan</option>
          <option value={2}>İki yan</option>
        </select>
      </label>

      <table className="kv">
        <tbody>
          {z.tr && (
            <>
              <tr>
                <td>Boşluk alanı (tavandan düşülür)</td>
                <td>{fmNum(z.wd * c.tremie)} m²</td>
              </tr>
              <tr>
                <td>Boşluk kenar kaplaması</td>
                <td>{fmNum((2 * (z.wd + c.tremie) * z.trH) / 100)} m²</td>
              </tr>
            </>
          )}
          {z.soffit && (
            <tr>
              <td>Merdiven altı (rampant)</td>
              <td>{fmNum(z.wd * c.flight)} m²</td>
            </tr>
          )}
          {z.side > 0 && (
            <tr>
              <td>Yan kapatma</td>
              <td>{fmNum((z.side * z.rn * z.H) / 2)} m²</td>
            </tr>
          )}
        </tbody>
      </table>
      <button className="btn block danger" onClick={() => (deleteStair(m, z.id), run())}>
        Merdiveni sil
      </button>
    </div>
  );
}
