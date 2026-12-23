import { ReactNode, useState } from 'react';
import { act } from '../store';
import { Icon, Modal } from '../ui';

export const set = (patch: any) => act({ type: 'SETTINGS_SET', patch });
export const Toggle = ({ label, hint, on, onChange, disabled }: any) => (
  <label className="formrow"><span><b>{label}</b>{hint && <span className="sub" style={{ display: 'block', margin: 0 }}>{hint}</span>}</span>
    <input type="checkbox" checked={!!on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /></label>
);
export const Seg = ({ value, options, onChange }: any) => (
  <div className="seg">{options.map(([v, l]: any) => <button key={v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}</div>
);
export const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <div className="formrow"><span><b>{label}</b>{hint && <span className="sub" style={{ display: 'block', margin: 0 }}>{hint}</span>}</span><span className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>{children}</span></div>
);
export const Card = ({ icon, title, sub, children, right }: { icon?: string; title: string; sub?: string; children?: ReactNode; right?: ReactNode }) => (
  <div className="card"><div className="row between" style={{ alignItems: 'flex-start' }}><h2>{icon && <Icon n={icon} size={17} />} {title}</h2>{right}</div>{sub && <p className="sub">{sub}</p>}{children}</div>
);
export const Select = ({ value, onChange, options, ...rest }: any) => (
  <select value={value} onChange={(e) => onChange(e.target.value)} {...rest}>{options.map(([v, l]: any) => <option key={v} value={v}>{l}</option>)}</select>
);
export const select = Select;

/** A small modal with one text box. */
export function TextPrompt({ title, sub, label, initial = '', max = 60, action = 'Save', type = 'text', onDone, onClose }: any) {
  const [v, setV] = useState(initial);
  return (
    <Modal title={title} sub={sub} icon="edit" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!v.trim()} onClick={() => onDone(v.trim())}>{action}</button></>}>
      <label className="fl">{label}<input autoFocus type={type} value={v} maxLength={max} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && v.trim()) onDone(v.trim()); }} /></label>
    </Modal>
  );
}
export function Confirm({ title, sub, body, action = 'Confirm', danger, onDone, onClose }: any) {
  return (
    <Modal title={title} sub={sub} icon={danger ? 'trash' : 'info'} tone={danger ? 'warn' : 'info'} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className={'btn ' + (danger ? 'danger' : 'primary')} onClick={onDone}>{action}</button></>}>
      {body && <p className="sub" style={{ margin: 0 }}>{body}</p>}</Modal>
  );
}
export function download(name: string, text: string, type = 'application/json') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name.replace(/[^A-Za-z0-9 ._-]/g, '').trim() || 'export'; document.body.appendChild(a); a.click(); a.remove();
}
export function pickFile(accept: string, onText: (text: string, name: string) => void) {
  const i = document.createElement('input'); i.type = 'file'; i.accept = accept;
  i.onchange = () => { const f = i.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => onText(String(r.result), f.name); r.readAsText(f); };
  i.click();
}
