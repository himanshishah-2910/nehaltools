'use client';
import { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import Icon from './Icon';

// ---------- toast ----------
const ToastCtx = createContext(() => {});
export function ToastProvider({ children }) {
  const [list, setList] = useState([]);
  const push = useCallback((msg, type = 'info') => {
    const id = Math.random();
    setList((l) => [...l, { id, msg, type }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), type === 'err' ? 6000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts no-print">{list.map((t) => <div key={t.id} className={'toast ' + t.type}>{t.msg}</div>)}</div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

// ---------- basics ----------
export function Btn({ icon, children, kind = '', size = '', busy, className = '', ...p }) {
  return (
    <button className={`btn ${kind} ${size} ${className}`} {...p} disabled={busy || p.disabled}>
      {busy ? <span className="spinner" /> : icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  );
}

export function Card({ title, actions, children, flush, className = '', style }) {
  return (
    <div className={'card ' + className} style={style}>
      {(title || actions) && (
        <div className="card-h">
          {typeof title === 'string' ? <h3>{title}</h3> : title}
          <div className="grow" />
          {actions}
        </div>
      )}
      <div className={'card-b' + (flush ? ' flush' : '')}>{children}</div>
    </div>
  );
}

export function Stat({ label, value, sub, tone = 'blue', onClick }) {
  return (
    <div className={`card stat tone-${tone}`} onClick={onClick} style={onClick ? { cursor: 'pointer' } : null}>
      <div className="lbl">{label}</div>
      <div className="val">{value}</div>
      {sub && <div className="sub">{sub}</div>}
    </div>
  );
}

export const Badge = ({ tone = '', children }) => <span className={'badge ' + tone}>{children}</span>;

export function Field({ label, hint, children, style, className = '' }) {
  return (
    <label className={'field ' + className} style={style}>
      <span>{label} {hint && <em className="hint">{hint}</em>}</span>
      {children}
    </label>
  );
}

export function Input({ value, onChange, ...p }) {
  return <input className="input" value={value ?? ''} onChange={(e) => onChange?.(e.target.value)} {...p} />;
}
export function Num({ value, onChange, ...p }) {
  return <input className="input num" type="number" step="any" value={value ?? ''} onChange={(e) => onChange?.(e.target.value === '' ? '' : Number(e.target.value))} {...p} />;
}
export function Select({ value, onChange, options, placeholder, ...p }) {
  return (
    <select className="select" value={value ?? ''} onChange={(e) => onChange?.(e.target.value)} {...p}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
    </select>
  );
}
export function Textarea({ value, onChange, ...p }) {
  return <textarea className="textarea" value={value ?? ''} onChange={(e) => onChange?.(e.target.value)} {...p} />;
}
export function Check({ checked, onChange, label }) {
  return <label className="check"><input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
}
export function SearchBox({ value, onChange, placeholder = 'Search…', style }) {
  return (
    <div className="search" style={style}>
      <Icon name="search" />
      <input className="input" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <button key={t.key} className={value === t.key ? 'on' : ''} onClick={() => onChange(t.key)}>
          {t.icon && <Icon name={t.icon} size={15} />}{t.label}{t.count !== undefined && <span className="cnt">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
export function Seg({ options, value, onChange }) {
  return (
    <div className="seg">
      {options.map((o) => {
        const v = typeof o === 'string' ? o : o.value;
        return <button key={v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{typeof o === 'string' ? o : o.label}</button>;
      })}
    </div>
  );
}

export function Modal({ title, onClose, children, footer, size = '' }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={'modal ' + size}>
        <div className="modal-h"><h3>{title}</h3><div className="grow" /><button className="btn ghost icon" onClick={onClose}><Icon name="x" /></button></div>
        <div className="modal-b">{children}</div>
        {footer && <div className="modal-f">{footer}</div>}
      </div>
    </div>
  );
}

export function FileDrop({ accept, onFiles, multiple, title = 'Drop file here or click to choose', sub, busy }) {
  const ref = useRef();
  const [over, setOver] = useState(false);
  return (
    <div
      className={'drop' + (over ? ' over' : '')}
      onClick={() => !busy && ref.current.click()}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) onFiles([...e.dataTransfer.files]); }}
    >
      <input ref={ref} type="file" accept={accept} multiple={multiple} hidden onChange={(e) => { onFiles([...e.target.files]); e.target.value = ''; }} />
      {busy ? <span className="spinner" /> : <Icon name="upload" size={26} style={{ color: '#7b8696' }} />}
      <b style={{ marginTop: 8 }}>{busy ? 'Working…' : title}</b>
      {sub && <span className="muted small">{sub}</span>}
    </div>
  );
}

export const Empty = ({ children = 'Nothing here yet', icon = 'inbox' }) => (
  <div className="empty"><Icon name={icon} size={30} /><div style={{ marginTop: 8 }}>{children}</div></div>
);

export const Spinner = () => <span className="spinner" />;

// ---------- data table ----------
// columns: [{key, label, render?(row), num?, sort?:fn|false, width, className}]
export function DataTable({ columns, rows, pageSize = 50, onRowClick, rowClass, footer, selected, onSelect, empty = 'No records', initialSort, maxHeight }) {
  const [sort, setSort] = useState(initialSort || null);
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [rows.length]);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    const get = col?.sortValue || ((r) => r[sort.key]);
    return [...rows].sort((a, b) => {
      const x = get(a), y = get(b);
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), undefined, { numeric: true });
      return sort.dir === 'asc' ? r : -r;
    });
  }, [rows, sort, columns]);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const view = sorted.slice(page * pageSize, page * pageSize + pageSize);
  const allSel = onSelect && view.length && view.every((r) => selected?.has(r.id));
  return (
    <div>
      <div className="tbl-wrap" style={maxHeight ? { maxHeight } : null}>
        <table className="tbl">
          <thead>
            <tr>
              {onSelect && (
                <th style={{ width: 30 }}>
                  <input type="checkbox" checked={!!allSel} onChange={(e) => { const s = new Set(selected); view.forEach((r) => (e.target.checked ? s.add(r.id) : s.delete(r.id))); onSelect(s); }} />
                </th>
              )}
              {columns.map((c) => (
                <th key={c.key} className={(c.num ? 'num ' : '') + (c.sort !== false ? 'sortable' : '')} style={{ width: c.width }}
                  onClick={() => c.sort !== false && setSort((s) => ({ key: c.key, dir: s?.key === c.key && s.dir === 'asc' ? 'desc' : 'asc' }))}>
                  {c.label}{sort?.key === c.key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.map((r, i) => (
              <tr key={r.id ?? i} className={(rowClass?.(r) || '') + (onRowClick ? ' click' : '') + (selected?.has(r.id) ? ' sel' : '')} onClick={() => onRowClick?.(r)}>
                {onSelect && (
                  <td onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" checked={!!selected?.has(r.id)} onChange={(e) => { const s = new Set(selected); e.target.checked ? s.add(r.id) : s.delete(r.id); onSelect(s); }} />
                  </td>
                )}
                {columns.map((c) => <td key={c.key} className={(c.num ? 'num ' : '') + (c.className || '')}>{c.render ? c.render(r) : r[c.key]}</td>)}
              </tr>
            ))}
            {!view.length && <tr><td colSpan={columns.length + (onSelect ? 1 : 0)}><div className="empty">{empty}</div></td></tr>}
          </tbody>
          {footer && <tfoot>{footer}</tfoot>}
        </table>
      </div>
      {pages > 1 && (
        <div className="pager">
          <span>{sorted.length} records</span><div className="grow" />
          <Btn size="xs" onClick={() => setPage(0)} disabled={page === 0}>«</Btn>
          <Btn size="xs" onClick={() => setPage((p) => p - 1)} disabled={page === 0}>‹</Btn>
          <span>Page {page + 1} / {pages}</span>
          <Btn size="xs" onClick={() => setPage((p) => p + 1)} disabled={page >= pages - 1}>›</Btn>
          <Btn size="xs" onClick={() => setPage(pages - 1)} disabled={page >= pages - 1}>»</Btn>
        </div>
      )}
    </div>
  );
}

export function useConfirm() {
  return (msg) => (typeof window !== 'undefined' ? window.confirm(msg) : false);
}

// simple data loader hook
export function useLoad(fn, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const run = useCallback(async () => {
    setLoading(true);
    try { setData(await fn()); setError(null); } catch (e) { setError(e.message); }
    setLoading(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { run(); }, [run]);
  return { data, error, loading, reload: run, setData };
}
