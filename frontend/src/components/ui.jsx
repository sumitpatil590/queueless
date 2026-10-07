import { useEffect } from 'react'
import { CloseIcon } from './Icons'

export function Spinner({ label = 'Loading...', className = '' }) {
  return (
    <div className={`flex items-center justify-center gap-3 py-12 text-white/70 ${className}`} role="status">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
      <span className="text-sm">{label}</span>
    </div>
  )
}

export function EmptyState({ title, text, action }) {
  return (
    <div className="glass flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-2xl" aria-hidden="true">&#8987;</div>
      <h3 className="text-lg font-bold">{title}</h3>
      {text && <p className="muted mt-1 max-w-sm text-sm">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function ErrorBox({ error, onRetry }) {
  if (!error) return null
  return (
    <div className="rounded-xl border border-red-400/40 bg-red-950/70 p-4 text-sm text-red-100 backdrop-blur-md" role="alert">
      <p>{error.message || 'Something went wrong.'}</p>
      {onRetry && <button onClick={onRetry} className="btn-ghost btn-sm mt-3">Try again</button>}
    </div>
  )
}

const STATUS = {
  open: ['bg-emerald-400/20 text-emerald-200', 'Open'],
  paused: ['bg-amber-400/20 text-amber-200', 'Paused'],
  closed: ['bg-white/15 text-white/70', 'Closed'],
  waiting: ['bg-brand-500/25 text-brand-300', 'Waiting'],
  serving: ['bg-emerald-400/25 text-emerald-200', 'Your turn'],
  served: ['bg-emerald-400/20 text-emerald-200', 'Served'],
  skipped: ['bg-amber-400/20 text-amber-200', 'Skipped'],
  left: ['bg-white/15 text-white/70', 'Left queue'],
}
export function StatusBadge({ status, label }) {
  const [cls, text] = STATUS[status] || STATUS.closed
  return <span className={`badge ${cls}`}>{label || text}</span>
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="muted mt-1 text-sm sm:text-base">{subtitle}</p>}
      </div>
      {actions}
    </div>
  )
}

export function Stat({ label, value, hint }) {
  return (
    <div className="glass p-4">
      <p className="muted text-xs font-medium">{label}</p>
      <p className="mt-1 text-2xl font-extrabold sm:text-3xl">{value}</p>
      {hint && <p className="muted mt-0.5 text-xs">{hint}</p>}
    </div>
  )
}

export function Modal({ open, onClose, title, children, footer }) {
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button className="absolute inset-0 cursor-default bg-navy-950/70 backdrop-blur-sm" onClick={onClose} aria-label="Close dialog" tabIndex={-1} />
      <div className="glass-strong relative max-h-[92vh] w-full overflow-y-auto rounded-b-none p-5 sm:max-w-lg sm:rounded-2xl sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1 text-white/70 hover:bg-white/10 hover:text-white" aria-label="Close"><CloseIcon className="h-5 w-5" /></button>
        </div>
        {children}
        {footer && <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{footer}</div>}
      </div>
    </div>
  )
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', danger, busy, onConfirm, onCancel }) {
  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onCancel}
      title={title}
      footer={
        <>
          <button className="btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
          <button className={danger ? 'btn-danger' : 'btn-primary'} onClick={onConfirm} disabled={busy}>{busy ? 'Please wait...' : confirmLabel}</button>
        </>
      }
    >
      <p className="muted text-sm">{message}</p>
    </Modal>
  )
}

/**
 * Table on md+ screens, stacked cards on phones.
 * columns: [{ key, label, render?(row), primary? }]; actions?(row) renders buttons.
 */
export function DataList({ rows, columns, actions, rowKey = 'id' }) {
  const primary = columns.find((c) => c.primary) || columns[0]
  const cell = (c, r) => (c.render ? c.render(r) : r[c.key])
  return (
    <>
      <div className="glass hidden overflow-hidden md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-white/5 text-xs text-white/60">
            <tr>
              {columns.map((c) => <th key={c.key} className="px-4 py-3 font-semibold">{c.label}</th>)}
              {actions && <th className="px-4 py-3 text-right font-semibold">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/10">
            {rows.map((r) => (
              <tr key={r[rowKey]} className="hover:bg-white/5">
                {columns.map((c) => <td key={c.key} className="px-4 py-3 align-middle">{cell(c, r)}</td>)}
                {actions && <td className="px-4 py-3 text-right"><div className="flex flex-wrap justify-end gap-2">{actions(r)}</div></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-3 md:hidden">
        {rows.map((r) => (
          <div key={r[rowKey]} className="glass p-4">
            <div className="mb-2 font-bold">{cell(primary, r)}</div>
            <dl className="space-y-1 text-sm">
              {columns.filter((c) => c !== primary).map((c) => (
                <div key={c.key} className="flex justify-between gap-4">
                  <dt className="muted">{c.label}</dt>
                  <dd className="text-right">{cell(c, r)}</dd>
                </div>
              ))}
            </dl>
            {actions && <div className="mt-3 flex flex-wrap gap-2">{actions(r)}</div>}
          </div>
        ))}
      </div>
    </>
  )
}

export const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '-'
export const fmtMin = (m) => (m === null || m === undefined ? '-' : m < 1 ? '<1 min' : `${Math.round(m)} min`)
