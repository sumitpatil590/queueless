import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, serviceImage } from '../../api'
import { useToast } from '../../context/ToastContext'
import { usePolling } from '../../hooks/usePolling'
import { ConfirmDialog, EmptyState, ErrorBox, PageHeader, Spinner, StatusBadge } from '../../components/ui'

export function TokenCard({ entry, onLeave }) {
  const serving = entry.status === 'serving'
  const img = serviceImage(entry.service.image)
  return (
    <article className="panel-light overflow-hidden">
      {img && <img src={img} alt="" className="h-28 w-full object-cover sm:h-36" loading="lazy" />}
      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold">{entry.service.name}</h2>
            {entry.service.location && <p className="text-xs text-navy-700/70">{entry.service.location}</p>}
          </div>
          <StatusBadge status={serving ? 'serving' : 'waiting'} />
        </div>

        {serving ? (
          <div className="mt-4 rounded-xl bg-emerald-100 p-4 text-emerald-900" role="alert">
            <p className="text-lg font-extrabold">It's your turn!</p>
            <p className="text-sm">Please go to {entry.service.location || 'the counter'} now and show token {entry.token}.</p>
          </div>
        ) : entry.service.status === 'paused' ? (
          <div className="mt-4 rounded-xl bg-amber-100 p-3 text-sm text-amber-900">Staff paused this queue. Your place is saved.</div>
        ) : null}

        <div className="mt-5 text-center">
          <p className="text-xs font-semibold uppercase tracking-wide text-navy-700/60">Your token</p>
          <p className="text-6xl font-extrabold tracking-tight text-brand-600 sm:text-7xl">{entry.token}</p>
        </div>

        <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-navy-900/5 p-3"><dt className="text-[11px] font-medium text-navy-700/70">Position</dt><dd className="text-xl font-extrabold">{serving ? 'Now' : `#${entry.position}`}</dd></div>
          <div className="rounded-xl bg-navy-900/5 p-3"><dt className="text-[11px] font-medium text-navy-700/70">People ahead</dt><dd className="text-xl font-extrabold">{serving ? 0 : entry.people_ahead}</dd></div>
          <div className="rounded-xl bg-navy-900/5 p-3"><dt className="text-[11px] font-medium text-navy-700/70">Est. wait</dt><dd className="text-xl font-extrabold">{serving ? '0' : entry.estimated_wait_minutes}<span className="text-xs font-semibold"> min</span></dd></div>
        </dl>

        <div className="mt-4 flex items-center justify-between rounded-xl bg-navy-900 px-4 py-3 text-white">
          <span className="text-sm text-white/70">Now serving</span>
          <span className="text-xl font-extrabold tracking-wide">{entry.now_serving || '-'}</span>
        </div>

        {!serving && (
          <button onClick={() => onLeave(entry)} className="mt-4 w-full rounded-xl border border-red-300 px-4 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-50">Leave queue</button>
        )}
      </div>
    </article>
  )
}

export default function Queue() {
  const toast = useToast()
  const { data, error, loading, reload } = usePolling(() => api.get('/queue/my'), { interval: 3000 })
  const [leaving, setLeaving] = useState(null)
  const [busy, setBusy] = useState(false)

  const confirmLeave = async () => {
    setBusy(true)
    try {
      await api.post('/queue/leave', { entry_id: leaving.id })
      toast.success(`You left the ${leaving.service.name} queue.`)
      setLeaving(null)
      reload()
    } catch (e) {
      toast.error(e.message)
      setLeaving(null)
      reload()
    } finally { setBusy(false) }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <PageHeader title="My queue" subtitle="Live position and wait time - this page updates automatically." />
      {loading && !data ? <Spinner label="Loading your queue..." /> : error && !data ? <ErrorBox error={error} onRetry={reload} /> : !data?.length ? (
        <EmptyState title="You're not in any queue" text="Pick a service and join - you'll get a token and live updates here." action={<Link to="/services" className="btn-primary">Browse services</Link>} />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {data.map((e) => <TokenCard key={e.id} entry={e} onLeave={setLeaving} />)}
        </div>
      )}
      <ConfirmDialog
        open={Boolean(leaving)}
        danger
        busy={busy}
        title="Leave this queue?"
        message={leaving ? `You'll lose your place (token ${leaving.token}) at ${leaving.service.name}. Rejoining puts you at the back of the line.` : ''}
        confirmLabel="Yes, leave queue"
        onConfirm={confirmLeave}
        onCancel={() => setLeaving(null)}
      />
    </div>
  )
}
