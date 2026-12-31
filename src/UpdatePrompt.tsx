import { useEffect, useState } from 'react';
import { Icon, Modal } from './ui';

/** Appears on top of the main screen when a new version is found while the game is open. */
export function UpdatePrompt({ main }: { main: boolean }) {
  const [u, setU] = useState<any>(null);
  const [hidden, setHidden] = useState('');           // the stage ('downloading' or 'ready') the player dismissed for this version
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!main) return;
    let off = () => {};
    try { window.api.updateState?.()?.then?.(setU); const o = window.api.onUpdate?.(setU); if (typeof o === 'function') off = o; } catch {}
    return () => off();
  }, [main]);
  if (!main || !u || !u.latest || u.latest === u.current) return null;
  const stage = u.status === 'ready' ? 'ready' : u.status === 'downloading' ? 'downloading' : '';
  if (!stage || hidden === `${u.latest}:${stage}`) return null;
  const close = () => setHidden(`${u.latest}:${stage}`);
  if (stage === 'downloading') {
    return (
      <Modal title="Update available" icon="up" sub={`DispatchX CAD ${u.latest} is available. It is downloading now and the game carries on as normal.`} onClose={close}
        footer={<button className="btn" onClick={close}>Hide</button>}>
        <div className="upd-bar" role="progressbar" aria-valuenow={u.percent || 0} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${u.percent || 0}%` }} /></div>
        <p className="sub" style={{ margin: '8px 0 0' }}>{u.percent || 0}% downloaded. You will be asked again when it is ready.</p>
      </Modal>);
  }
  return (
    <Modal title="Update ready" icon="up" tone="ok" sub={`DispatchX CAD ${u.latest} is ready to install. You are on ${u.current}.`} onClose={close}
      footer={<><button className="btn" onClick={close}>Later</button><button className="btn primary" disabled={busy} onClick={() => { setBusy(true); window.api.updateInstall(); }}><Icon n="up" size={14} /> Install and restart</button></>}>
      <p className="sub" style={{ margin: 0 }}>Your game is saved first and the game reopens by itself. If you choose Later, the update installs the next time you close the game.</p>
    </Modal>);
}
