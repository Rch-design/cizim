import { useState } from 'react';
import { connectDisto, disconnectDisto, distoSupported, useDisto } from '../lib/disto';
import { fmNum } from '../lib/format';
import { Modal } from '../ui/Modal';

export function DistoButton() {
  const d = useDisto();
  const [help, setHelp] = useState(false);
  const click = () => {
    if (!distoSupported()) setHelp(true);
    else if (d.status === 'on') disconnectDisto();
    else if (d.status !== 'connecting') void connectDisto();
  };
  return (
    <>
      <button
        className="btn"
        aria-pressed={d.status === 'on'}
        onClick={click}
        title={d.status === 'on' ? 'Bağlantıyı kes' : 'Leica DISTO lazer metreyi Bluetooth ile bağla'}
      >
        ⌁ {d.status === 'on' ? d.device : d.status === 'connecting' ? 'Bağlanıyor…' : 'Lazer metre'}
      </button>
      {help && (
        <Modal title="Lazer metre" onClose={() => setHelp(false)}>
          <p>Bu tarayıcı Bluetooth cihazlarına bağlanamıyor.</p>
          <ul className="help-list">
            <li>Android: Chrome ile aç.</li>
            <li>Bilgisayar: Chrome veya Edge ile aç.</li>
            <li>iPhone / iPad: Safari ve Chrome desteklemiyor; App Store'dan ücretsiz “Bluefy” tarayıcısıyla aç.</li>
          </ul>
          <p className="hint">Leica DISTO'nun Bluetooth Smart destekli olması gerekir (D1, D110, D2, D510, D810, X3, X4, S910 gibi).</p>
          <div className="row-end">
            <button className="btn primary" onClick={() => setHelp(false)}>
              Tamam
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

export function DistoStatusBar() {
  const d = useDisto();
  if (d.status !== 'on' && !d.msg) return null;
  return (
    <div className={'disto-bar' + (d.status === 'error' ? ' err' : '')} role="status">
      {d.status === 'on' && d.last === null && <span>Bağlandı. Bir ölçü kutusuna dokun, sonra lazer metrede ölçüm yap.</span>}
      {d.last !== null && (
        <span key={d.seq} className="disto-last">
          Son ölçüm: <b>{fmNum(d.last * 100, 1)} cm</b>
        </span>
      )}
      {d.msg && <span>{d.msg}</span>}
    </div>
  );
}
