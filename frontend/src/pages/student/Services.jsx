import { useNavigate } from 'react-router-dom'
import { api } from '../../api'
import { useAuth } from '../../context/AuthContext'
import { usePolling } from '../../hooks/usePolling'
import { useJoin } from '../../hooks/useJoin'
import ServiceCard from '../../components/ServiceCard'
import { EmptyState, ErrorBox, PageHeader, Spinner } from '../../components/ui'

export default function Services() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const isStudent = user?.role === 'student'
  const services = usePolling(() => api.get('/services'), { interval: 4000 })
  const mine = usePolling(() => api.get('/queue/my'), { interval: 4000, enabled: isStudent })
  const { join, joiningId } = useJoin(() => { services.reload(); mine.reload() })

  const inQueue = new Set((mine.data || []).map((e) => e.service.id))

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <PageHeader title="Campus services" subtitle="Live waiting times, updated every few seconds. Join from anywhere on campus." />
      {services.loading && !services.data ? (
        <Spinner label="Loading services..." />
      ) : services.error && !services.data ? (
        <ErrorBox error={services.error} onRetry={services.reload} />
      ) : !services.data?.length ? (
        <EmptyState title="No services yet" text="An administrator hasn't added any services." />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {services.data.map((s) => (
            <ServiceCard key={s.id} service={s} inQueue={inQueue.has(s.id)} onJoin={join} onView={() => navigate('/queue')} joining={joiningId === s.id} />
          ))}
        </div>
      )}
    </div>
  )
}
