import { Link, useNavigate } from 'react-router-dom'
import { api } from '../../api'
import { useAuth } from '../../context/AuthContext'
import { usePolling } from '../../hooks/usePolling'
import { useJoin } from '../../hooks/useJoin'
import ServiceCard from '../../components/ServiceCard'
import { EmptyState, PageHeader, Spinner, Stat, StatusBadge, fmtDate, fmtMin } from '../../components/ui'

export default function Dashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const mine = usePolling(() => api.get('/queue/my'), { interval: 3000 })
  const services = usePolling(() => api.get('/services'), { interval: 5000 })
  const history = usePolling(() => api.get('/queue/history'), { interval: 15000 })
  const { join, joiningId } = useJoin(() => { mine.reload(); services.reload() })

  const inQueue = new Set((mine.data || []).map((e) => e.service.id))
  const visits = (history.data || []).filter((h) => h.outcome === 'served')
  const avgWait = visits.length ? visits.reduce((a, h) => a + h.wait_minutes, 0) / visits.length : null

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <PageHeader title={`Hi, ${user.name.split(' ')[0]}`} subtitle="Here's what's happening with your queues." />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <Stat label="Active queues" value={mine.data ? mine.data.length : '-'} />
        <Stat label="Visits completed" value={history.data ? visits.length : '-'} />
        <div className="col-span-2 lg:col-span-1"><Stat label="Your average wait" value={avgWait === null ? '-' : fmtMin(avgWait)} /></div>
      </div>

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-bold">Your active tokens</h2>
        {mine.loading && !mine.data ? <Spinner /> : !mine.data?.length ? (
          <EmptyState title="No active tokens" text="Join a service below to get a token." />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {mine.data.map((e) => (
              <Link key={e.id} to="/queue" className="panel-light block p-4 transition hover:scale-[1.01]">
                <div className="flex items-center justify-between"><span className="text-sm font-bold">{e.service.name}</span><StatusBadge status={e.status === 'serving' ? 'serving' : 'waiting'} /></div>
                <p className="mt-1 text-4xl font-extrabold text-brand-600">{e.token}</p>
                <p className="text-sm text-navy-700/80">{e.status === 'serving' ? "It's your turn - head to the counter" : `#${e.position} in line · about ${e.estimated_wait_minutes} min`}</p>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">Join a queue</h2><Link to="/services" className="text-sm font-semibold text-brand-300 hover:underline">All services</Link></div>
        {services.loading && !services.data ? <Spinner /> : (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {(services.data || []).map((s) => <ServiceCard key={s.id} service={s} inQueue={inQueue.has(s.id)} onJoin={join} onView={() => navigate('/queue')} joining={joiningId === s.id} />)}
          </div>
        )}
      </section>

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">Recent visits</h2><Link to="/history" className="text-sm font-semibold text-brand-300 hover:underline">Full history</Link></div>
        {!history.data?.length ? <p className="muted text-sm">Nothing yet - your completed visits will appear here.</p> : (
          <ul className="glass divide-y divide-white/10">
            {history.data.slice(0, 3).map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0"><p className="truncate font-semibold">{h.service} · {h.token}</p><p className="muted text-xs">{fmtDate(h.date)}</p></div>
                <div className="flex shrink-0 items-center gap-3"><span className="muted">{fmtMin(h.wait_minutes)}</span><StatusBadge status={h.outcome} /></div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
