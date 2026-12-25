import { useSyncExternalStore } from 'react';

// Leica DISTO "Bluetooth Smart" GATT profile (D1, D110, D2, D510, D810, X3, X4, S910 …).
// The distance characteristic notifies a little-endian float32 in metres after each measurement.
const SERVICE = '3ab10100-f831-4395-b29d-570977d5bf94';
const DISTANCE = '3ab10101-f831-4395-b29d-570977d5bf94';

/* Minimal Web Bluetooth typings: the DOM lib that ships with TypeScript has none. */
interface BtCharacteristic extends EventTarget {
  value?: DataView;
  startNotifications(): Promise<BtCharacteristic>;
}
interface BtServer {
  connected: boolean;
  connect(): Promise<BtServer>;
  disconnect(): void;
  getPrimaryService(uuid: string): Promise<{ getCharacteristic(uuid: string): Promise<BtCharacteristic> }>;
}
interface BtDevice extends EventTarget {
  name?: string;
  gatt?: BtServer;
}
interface Bluetooth {
  requestDevice(o: { filters: object[]; optionalServices: string[] }): Promise<BtDevice>;
}

export type DistoStatus = 'off' | 'connecting' | 'on' | 'error';

export interface DistoState {
  status: DistoStatus;
  device: string;
  /** last distance (m) */
  last: number | null;
  /** short message for the UI */
  msg: string;
  /** increments on every measurement, so the UI can flash */
  seq: number;
}

let state: DistoState = { status: 'off', device: '', last: null, msg: '', seq: 0 };
let device: BtDevice | null = null;
const subs = new Set<() => void>();
const set = (p: Partial<DistoState>) => {
  state = { ...state, ...p };
  subs.forEach((f) => f());
};

export const useDisto = () =>
  useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => state,
  );

const bluetooth = () => (navigator as Navigator & { bluetooth?: Bluetooth }).bluetooth;
export const distoSupported = () => !!bluetooth() && window.isSecureContext;

export async function connectDisto() {
  const bt = bluetooth();
  if (!bt) return;
  set({ status: 'connecting', msg: '' });
  try {
    device = await bt.requestDevice({
      filters: [{ namePrefix: 'DISTO' }, { services: [SERVICE] }],
      optionalServices: [SERVICE],
    });
    device.addEventListener('gattserverdisconnected', () =>
      set({ status: 'off', msg: 'Lazer metre bağlantısı koptu.' }),
    );
    const server = await device.gatt!.connect();
    const ch = await (await server.getPrimaryService(SERVICE)).getCharacteristic(DISTANCE);
    ch.addEventListener('characteristicvaluechanged', () => {
      if (ch.value && ch.value.byteLength >= 4) onMeasure(ch.value.getFloat32(0, true));
    });
    await ch.startNotifications();
    set({ status: 'on', device: device.name || 'DISTO', msg: '' });
  } catch (e) {
    const cancelled = e instanceof DOMException && e.name === 'NotFoundError';
    set({ status: cancelled ? 'off' : 'error', msg: cancelled ? '' : 'Bağlanamadı: ' + (e as Error).message });
  }
}

export function disconnectDisto() {
  device?.gatt?.disconnect();
  device = null;
  set({ status: 'off', msg: '' });
}

/* The number field the user tapped last; a DISTO press does not move focus, so it stays the target. */
let target: HTMLInputElement | null = null;
document.addEventListener('focusin', (e) => {
  const el = e.target;
  if (el instanceof HTMLInputElement && el.type === 'number') target = el;
});

const labelOf = (el: HTMLInputElement) => el.closest('label')?.textContent?.trim() || '';

function writeInto(el: HTMLInputElement, metres: number) {
  const label = labelOf(el);
  const inMetres = /\(m\)/.test(label);
  const v = inMetres ? +metres.toFixed(3) : Math.round(metres * 1000) / 10;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, String(v));
  el.dispatchEvent(new Event('input', { bubbles: true }));
  // fields that save on blur
  el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  // panels re-render their fields after a save; keep the cursor in the same field for the next shot
  setTimeout(() => {
    if (el.isConnected) return;
    const again = [...document.querySelectorAll('label')]
      .find((l) => l.textContent?.trim() === label)
      ?.querySelector<HTMLInputElement>('input[type=number]');
    again?.focus();
  }, 60);
  return label;
}

function onMeasure(metres: number) {
  if (!Number.isFinite(metres) || metres <= 0) return;
  const el = target && target.isConnected && !target.disabled ? target : null;
  const where = el ? writeInto(el, metres) : '';
  set({
    last: metres,
    seq: state.seq + 1,
    msg: where ? `${where.split('(')[0].trim()} alanına yazıldı` : 'Yazmak için önce bir ölçü kutusuna dokun',
  });
}
