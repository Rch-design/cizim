import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useApp } from '../data/store';
import { saveProject } from '../data/entities';
import { navigate } from '../lib/router';
import { fmNum } from '../lib/format';
import { computeQuantities, type PlanQuantities } from './calc';
import {
  addRoom,
  applyDimension,
  createModel,
  canDelete,
  copySelection,
  deleteSelection,
  duplicateSelection,
  pasteClip,
  recordHistory,
  selection,
  separateAt,
  setFreeWallAngle,
  setFreeWallLength,
  rotateStair,
  toggleLock,
  undo,
  type PlanModel,
} from './model';
import { PlanCanvas, type DimensionEdit } from './PlanCanvas';
import { OpeningsPanel, ProjectPanel, QuantityPanel, RoomPanel, StairRows, WallPanel } from './panels';
import { planSvgStandalone } from './render';
import { wallAngle, wallLength } from './walls';
import { DistoButton, DistoStatusBar } from './DistoControls';
import { SlopeCalculator } from './SlopeCalculator';
import { StairPanel } from './StairPanel';
import { SaveDialog } from './SaveDialog';
import type { Project, Pt } from './types';
import { NumInput } from '../ui/NumInput';
import { Modal } from '../ui/Modal';

type PanelKey = 'project' | 'qty' | 'room' | 'wall' | 'openings' | 'stair' | 'slope';

const PANELS: { key: PanelKey; label: string; icon: string }[] = [
  { key: 'project', label: 'Proje', icon: '☰' },
  { key: 'qty', label: 'Metraj', icon: '∑' },
  { key: 'room', label: 'Oda', icon: '▢' },
  { key: 'wall', label: 'Duvar', icon: '▥' },
  { key: 'openings', label: 'Kapı / Pencere', icon: '◫' },
  { key: 'stair', label: 'Merdiven', icon: '⊟' },
  { key: 'slope', label: 'Çatı katı', icon: '△' },
];

export function PlanEditor({ project }: { project: Project }) {
  const clients = useApp((s) => s.clients);
  const modelRef = useRef<PlanModel | null>(null);
  if (!modelRef.current || modelRef.current.p.id !== project.id) modelRef.current = createModel(project);
  const m = modelRef.current;
  const p = m.p;
  const [version, bump] = useReducer((x: number) => x + 1, 0);
  const [panel, setPanel] = useState<PanelKey | null>(null);
  const [dim, setDim] = useState<DimensionEdit | null>(null);
  const [joint, setJoint] = useState<Pt | null>(null);
  const [note, setNote] = useState('');
  const [wlen, setWlen] = useState<{ id: string; value: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [ang, setAng] = useState<{ id: string; deg: number; free: boolean } | null>(null);
  const noteTimer = useRef(0);

  /** Re-render and, when no drag is in progress, persist + record undo. */
  const run = (commit = true) => {
    if (commit && !m.drag) {
      recordHistory(m);
      saveProject(structuredClone(p));
    }
    bump();
  };

  const flash = (t: string) => {
    setNote(t);
    window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(''), 1800);
  };
  const actions = {
    copy: () => copySelection(m) && (flash('Kopyalandı'), bump()),
    paste: () => pasteClip(m) && (run(), flash('Yapıştırıldı')),
    duplicate: () => duplicateSelection(m) && (run(), flash('Çoğaltıldı')),
    remove: () =>
      canDelete(m) ? (deleteSelection(m), run(), flash('Silindi')) : selection(m)?.v.lk && flash('Kilitli: önce kilidi aç'),
    angle: () => {
      const w = (p.W || []).find((x) => x.id === m.selW);
      if (w) setAng({ id: w.id, deg: wallAngle(w), free: !!w.fa });
    },
    rotate: () => m.selS && (rotateStair(m, m.selS), run()),
    lock: () => toggleLock(m) && (run(), flash(selection(m)?.v.lk ? 'Kilitlendi' : 'Kilit açıldı')),
  };

  const togglePen = (on = !m.pen) => {
    m.pen = on;
    m.penStart = null;
    m.penHover = null;
    m.sel = null;
    m.selW = null;
    m.selS = null;
    bump();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if (e.key === 'Escape') {
        if (m.penStart) {
          m.penStart = null;
          bump();
        } else if (m.pen) togglePen(false);
      } else if (typing || m.pen || document.querySelector('.modal')) {
        return;
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        actions.remove();
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'z') {
          e.preventDefault();
          if (m.hist.length) (undo(m), run());
        } else if (k === 'c' && !window.getSelection()?.toString()) actions.copy();
        else if (k === 'v') actions.paste();
        else if (k === 'd') {
          e.preventDefault();
          actions.duplicate();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const q = useMemo(() => computeQuantities(p.R, p, p.W, p.S), [version, p]); // eslint-disable-line react-hooks/exhaustive-deps

  const content: Record<PanelKey, React.ReactNode> = {
    project: <ProjectPanel m={m} run={run} clients={clients} />,
    qty: <QuantityPanel m={m} q={q} run={run} />,
    room: <RoomPanel m={m} run={run} version={version} />,
    wall: <WallPanel m={m} run={run} version={version} />,
    openings: <OpeningsPanel m={m} run={run} />,
    stair: <StairPanel m={m} run={run} version={version} />,
    slope: <SlopeCalculator waste={p.f} plateLength={p.pb} />,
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
            onChange={(e) => {
              p.name = e.target.value;
              run();
            }}
          />
          <button className="btn primary save-btn" onClick={() => setSaving(true)} title="Plan adı ve müşteriyle kaydet">
            💾 Kaydet
          </button>
          <span className="qty-chip" title="Metraj özeti">
            Duvar <b>{fmNum(q.doublage + q.cloison)} m²</b> · Tavan <b>{fmNum(q.ceiling)} m²</b>
          </span>
        </div>

        <div className={'plan-shell' + (panel ? ' has-panel' : '')}>
          <div className="plan-main">
            <div className="toolbar">
              <button className="btn" onClick={() => (addRoom(m), run())}>
                + Oda
              </button>
              <button className="btn" aria-pressed={m.pen} onClick={() => togglePen()}>
                ✎ Kalem
              </button>
              <DistoButton />
              <button className="btn" disabled={!m.hist.length} onClick={() => (undo(m), run())} title="Geri al (Ctrl+Z)">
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

            {!m.pen && <SelectionBar m={m} note={note} actions={actions} />}
            <DistoStatusBar />

            {m.pen && (
              <div className="pen-bar">
                <label>
                  Duvar kalınlığı (cm)
                  <NumInput
                    step="0.5"
                    min="1"
                    value={m.penTh}
                    onValue={(v) => {
                      m.penTh = Math.max(0, v);
                      bump();
                    }}
                  />
                </label>
                <button
                  className="btn small"
                  aria-pressed={!m.free}
                  onClick={() => ((m.free = !m.free), bump())}
                  title={m.free ? 'Şu an her açıda çizer; dokun: sadece yatay/dikey' : 'Şu an sadece yatay/dikey çizer; dokun: serbest açı'}
                >
                  {m.free ? '∠ Serbest açı' : '📐 90°'}
                </button>
                <span className="pen-help">
                  {m.penStart
                    ? 'Bitiş noktasına tıkla. Bir duvarın üstüne gelirse otomatik birleşir. Esc: iptal'
                    : 'Başlangıç noktasına tıkla (veya basılı tutup sürükle). Mevcut duvarı taşımak için üstüne basılı tut, titreyince sürükle.'}
                </span>
                <button className="btn small" onClick={() => togglePen(false)}>
                  Bitir
                </button>
              </div>
            )}

            <PlanCanvas
              m={m}
              version={version}
              onChange={(commit) => run(commit)}
              onDimension={(d) => setDim(d)}
              onJoint={(pt) => setJoint(pt)}
              onStair={() => setPanel('stair')}
              onGrab={() => flash('Taşıma modu: sürükle')}
              onLock={(on, tried) => flash(tried ? 'Kilitli: önce kilidi aç' : on ? 'Kilitlendi' : 'Kilit açıldı')}
              onWallLength={(id) => {
                const w = (p.W || []).find((x) => x.id === id);
                if (w) setWlen({ id, value: Math.round(wallLength(w) * 100) });
              }}
            />
            {q.overlap && <p className="warn">Uyarı: bazı odalar üst üste biniyor, hesap fazla çıkar.</p>}
          </div>

          {panel && (
            <section className="side-panel" aria-label={PANELS.find((x) => x.key === panel)!.label}>
              <div className="side-panel-head">
                <h3>{PANELS.find((x) => x.key === panel)!.label}</h3>
                <button className="btn ghost icon small" aria-label="Kapat" onClick={() => setPanel(null)}>
                  ✕
                </button>
              </div>
              {content[panel]}
            </section>
          )}

          <nav className="side-rail" aria-label="Paneller">
            {PANELS.map((t) => (
              <button
                key={t.key}
                aria-pressed={panel === t.key}
                onClick={() => setPanel(panel === t.key ? null : t.key)}
                title={t.label}
              >
                <span className="ico">{t.icon}</span>
                <span>{t.label}</span>
              </button>
            ))}
          </nav>
        </div>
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
              <NumInput
                autoFocus
                value={dim.value}
                onFocus={(e) => e.target.select()}
                onValue={(v) => setDim({ ...dim, value: v })}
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

      {saving && (
        <SaveDialog
          p={p}
          clients={clients}
          onClose={() => setSaving(false)}
          onSave={(msg) => {
            setSaving(false);
            run();
            flash(msg);
          }}
        />
      )}
      {ang && (
        <Modal title="Duvar açısı" onClose={() => setAng(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const w = (p.W || []).find((x) => x.id === ang.id);
              if (w) {
                setFreeWallAngle(m, ang.id, ang.deg);
                w.fa = ang.free || undefined;
              }
              setAng(null);
              run();
              flash(`Açı ${ang.deg}°`);
            }}
          >
            <label>
              Açı (derece)
              <NumInput autoFocus value={ang.deg} onFocus={(e) => e.target.select()} onValue={(v) => setAng({ ...ang, deg: v })} />
            </label>
            <div className="chips">
              {[0, 90, 180, 270, 45, 135].map((d) => (
                <button type="button" key={d} className="btn small" aria-pressed={ang.deg === d} onClick={() => setAng({ ...ang, deg: d })}>
                  {d}°
                </button>
              ))}
            </div>
            <label className="check">
              <input type="checkbox" checked={ang.free} onChange={(e) => setAng({ ...ang, free: e.target.checked })} />
              Serbest açı: ucu sürüklerken duvar dönebilsin
            </label>
            <p className="hint">0° sağa, 90° yukarı. Başlangıç ucu yerinde kalır, duvar onun etrafında döner. Serbest açı kapalıyken duvar yönünü korur.</p>
            <div className="row-end">
              <button type="button" className="btn ghost" onClick={() => setAng(null)}>
                Vazgeç
              </button>
              <button className="btn primary">Uygula</button>
            </div>
          </form>
        </Modal>
      )}
      {wlen && (
        <Modal title="Duvar uzunluğu" onClose={() => setWlen(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (wlen.value > 0) setFreeWallLength(m, wlen.id, wlen.value / 100);
              setWlen(null);
              run();
            }}
          >
            <label>
              Uzunluk (cm)
              <NumInput autoFocus value={wlen.value} onFocus={(e) => e.target.select()} onValue={(v) => setWlen({ ...wlen, value: v })} />
            </label>
            <p className="hint">Başlangıç ucu yerinde kalır, bitiş ucu uzar veya kısalır.</p>
            <div className="row-end">
              <button type="button" className="btn ghost" onClick={() => setWlen(null)}>
                Vazgeç
              </button>
              <button className="btn primary">Uygula</button>
            </div>
          </form>
        </Modal>
      )}

      {joint && (
        <Modal title="Birleşim" onClose={() => setJoint(null)}>
          <p>İki duvarı ayırmak istiyor musunuz?</p>
          <div className="row-end">
            <button className="btn ghost" onClick={() => setJoint(null)}>
              Hayır
            </button>
            <button
              className="btn primary"
              autoFocus
              onClick={() => {
                separateAt(m, joint);
                setJoint(null);
                run();
              }}
            >
              Evet, ayır
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function PlanPrint({ project, q }: { project: Project; q: PlanQuantities }) {
  const svg = useMemo(
    () => planSvgStandalone(project.R, project.K, project.W || [], project.S || [], project.name),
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
          <StairRows q={q} />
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

function SelectionBar({
  m,
  note,
  actions,
}: {
  m: PlanModel;
  note: string;
  actions: Record<'copy' | 'paste' | 'duplicate' | 'remove' | 'lock' | 'angle' | 'rotate', () => unknown>;
}) {
  const s = selection(m);
  const name = !s
    ? '—'
    : s.k === 'room'
      ? s.v.n || 'Oda'
      : s.k === 'wall'
        ? `Duvar ${Math.round(wallLength(s.v) * 100)} cm`
        : `Merdiven ${Math.round(s.v.wd * 100)} × ${Math.round(s.v.rn * 100)} cm`;
  const clip = m.clip ? (m.clip.k === 'room' ? 'oda' : m.clip.k === 'wall' ? 'duvar' : 'merdiven') : '';
  return (
    <div className="sel-bar" role="toolbar" aria-label="Seçili nesne">
      <span className="sel-name">
        Seçili: <b>{name}</b>
      </span>
      <button className="btn small" disabled={!s} onClick={actions.copy} title="Kopyala (Ctrl+C)">
        ⧉ Kopyala
      </button>
      <button className="btn small" disabled={!clip} onClick={actions.paste} title={clip ? `Yapıştır: ${clip} (Ctrl+V)` : 'Önce bir şey kopyala'}>
        ⎘ Yapıştır
      </button>
      <button className="btn small" disabled={!s} onClick={actions.duplicate} title="Çoğalt (Ctrl+D)">
        ⊕ Çoğalt
      </button>
      {s?.k === 'wall' && (
        <button className="btn small" disabled={!!s.v.lk} onClick={actions.angle} title="Duvarın açısını değiştir">
          ∠ {Math.round(wallAngle(s.v))}°{s.v.fa ? ' serbest' : ''}
        </button>
      )}
      {s?.k === 'stair' && (
        <button className="btn small" disabled={!!s.v.lk} onClick={actions.rotate} title="Merdiveni çeyrek tur döndür">
          ⟳ Döndür {({ A: '↑', B: '→', C: '↓', D: '←' } as const)[s.v.dir]}
        </button>
      )}
      <button className="btn small" disabled={!s} aria-pressed={!!s?.v.lk} onClick={actions.lock} title={s?.v.lk ? 'Kilidi aç' : 'Kilitle: taşınamaz, boyutu değişmez, silinemez'}>
        {s?.v.lk ? '🔒 Kilitli' : '🔓 Kilitle'}
      </button>
      <button className="btn small danger" disabled={!canDelete(m)} onClick={actions.remove} title="Sil (Delete)">
        ✕ Sil
      </button>
      {note && (
        <span className="sel-note" role="status">
          {note}
        </span>
      )}
    </div>
  );
}
