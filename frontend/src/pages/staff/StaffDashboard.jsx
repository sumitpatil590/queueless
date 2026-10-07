import { useEffect, useState } from 'react'
import { api } from '../../api'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { usePolling } from '../../hooks/usePolling'
import { ConfirmDialog, EmptyState, ErrorBox, PageHeader, Spinner, Stat, StatusBadge, fmtMin } from '../../components/ui'

function Elapsed({ since }) {
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(id) }, [])
  if (!since) return null
  const s = Math.max(0, Math.floor((Date.now() - new Date(since).getTime()) / 1000))
  return <span>{String(Math.floor(s / 60)).padStart(2, '0')}:{String(s % 60).padStart(2, '0')}</span>
}

export default function StaffDashboard() {
  const { user } = useAuth()
  const toast = useToast()
  const isAdmin = user.role === 'admin'
  const [serviceId, setServiceId] = useState('')
  const [busy, setBusy] = useState(null)
  const [confirmSkip, setConfirmSkip] = useState(false)

  const list = usePolling(() => api.get('/services'), { interval: 30000, enabled: isAdmin })
  useEffect(() => { if (isAdmin && !serviceId && list.data?.length) setServiceId(list.data[0].id) }, [isAdmin, serviceId, list.data])

  const ready = !isAdmin || Boolean(serviceId)
  const qs = isAdmin ? `?service_id=${serviceId}` : ''
  const { data, error, loading, reload, setData } = usePolling(() => api.get(`/staff/queue${qs}`), { interval: 3000, enabled: ready, deps: [serviceId] })

  const act = async (name, label) => {
    setBusy(name)
    try {
      const res = await api.post(`/staff/${name}${qs}`)
      setData(res.queue)
      toast.success(res.message)
    } catch (e) {
      toast.error(e.message)
      reload()
    } finally {
      setBusy(null)
      setConfirmSkip(false)
    }
    return label
  }

  const picker = isAdmin && (
    <select className="input !w-auto" value={serviceId} onChange={(e) => setServiceId(e.target.value)} aria-label="Service">
      {(list.data || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
    </select>
  )

  if (!ready) return <div className="mx-auto max-w-5xl px-4 py-8"><PageHeader title="Service desk" actions={picker} />{list.loading ? <Spinner /> : <EmptyState title="No services" text="Create a service in the admin panel first." />}</div>
  if (loading && !data) return <Spinner label="Loading queue..." className="min-h-[50vh]" />
  if (error && !data) {
    return <div className="mx-auto max-w-3xl px-4 py-8"><PageHeader title="Service desk" actions={picker} /><ErrorBox error={error} onRetry={reload} /></div>
  }

  const { service, serving, waiting, skipped } = data
  const paused = service.paused
  const working = Boolean(busy)

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <PageHeader
        title={service.name}
        subtitle={service.location || 'Service desk'}
        actions={<div className="flex items-center gap-3">{picker}<StatusBadge status={service.status} /></div>}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="People waiting" value={service.waiting} />
        <Stat label="Served today" value={service.served_today} />
        <Stat label="Avg service time" value={fmtMin(service.avg_service_minutes)} />
        <Stat label="Queue status" value={paused ? 'Paused' : service.active ? 'Open' : 'Closed'} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <section className="panel-light p-5 sm:p-6 lg:col-span-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-navy-700/60">Currently serving</p>
          {serving ? (
            <>
              <p className="mt-1 text-6xl font-extrabold text-brand-600">{serving.token}</p>
              <p className="mt-1 font-semibold">{serving.name}</p>
              <p className="text-sm text-navy-700/70">Waited {fmtMin(serving.waited_minutes)} · with you for <Elapsed since={serving.called_at} /></p>
            </>
          ) : (
            <p className="mt-3 text-sm text-navy-700/70">{paused ? 'Queue is paused.' : waiting.length ? 'Nobody at the counter. Press Serve next.' : 'No one is waiting.'}</p>
          )}

          <div className="mt-6 grid grid-cols-2 gap-2">
            <button className="btn-primary col-span-2 !py-3 text-base" onClick={() => act('serve-next')} disabled={working || paused || (!serving && !waiting.length)}>
              {busy === 'serve-next' ? 'Calling...' : serving ? 'Finish & serve next' : 'Serve next'}
            </button>
            <button className="btn rounded-xl border border-navy-900/20 bg-white text-navy-900 hover:bg-navy-900/5" onClick={() => setConfirmSkip(true)} disabled={working || !serving}>Skip</button>
            <button className="btn rounded-xl border border-navy-900/20 bg-white text-navy-900 hover:bg-navy-900/5" onClick={() => act('recall')} disabled={working || (!serving && !skipped.length)} title={serving ? 'Notify the current student again' : 'Bring back the last skipped student'}>
              {serving ? 'Re-call' : 'Recall'}
            </button>
            <button className={`btn col-span-2 rounded-xl ${paused ? 'bg-emerald-600 text-white hover:bg-emerald-500' : 'bg-amber-100 text-amber-900 hover:bg-amber-200'}`} onClick={() => act(paused ? 'resume' : 'pause')} disabled={working}>
              {paused ? 'Resume queue' : 'Pause queue'}
            </button>
          </div>
          {skipped.length > 0 && <p className="mt-4 text-xs text-navy-700/70">Skipped today: {skipped.map((s) => s.token).join(', ')}</p>}
        </section>

        <section className="lg:col-span-3">
          <h2 className="mb-3 text-lg font-bold">Waiting queue <span className="muted text-sm font-medium">({waiting.length})</span></h2>
          {!waiting.length ? (
            <EmptyState title="Queue is empty" text="New students will appear here as they join." />
          ) : (
            <ol className="glass divide-y divide-white/10">
              {waiting.map((w) => (
                <li key={w.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-bold">{w.position}</span>
                  <div className="min-w-0 flex-1"><p className="truncate font-semibold">{w.name}</p><p className="muted text-xs">Waiting {fmtMin(w.waited_minutes)}</p></div>
                  <span className="text-lg font-extrabold">{w.token}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmSkip}
        busy={working}
        danger
        title="Skip this student?"
        message={serving ? `${serving.token} (${serving.name}) will be marked as skipped and notified. You can recall them later today.` : ''}
        confirmLabel="Skip"
        onConfirm={() => act('skip')}
        onCancel={() => setConfirmSkip(false)}
      />
    </div>
  )
}
