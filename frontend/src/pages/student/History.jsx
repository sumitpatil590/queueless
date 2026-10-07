import { Link } from 'react-router-dom'
import { api } from '../../api'
import { usePolling } from '../../hooks/usePolling'
import { DataList, EmptyState, ErrorBox, PageHeader, Spinner, StatusBadge, fmtDate, fmtMin } from '../../components/ui'

export default function History() {
  const { data, error, loading, reload } = usePolling(() => api.get('/queue/history'), { interval: 10000 })
  const columns = [
    { key: 'service', label: 'Service', primary: true },
    { key: 'date', label: 'Date', render: (r) => fmtDate(r.date) },
    { key: 'wait', label: 'Wait time', render: (r) => fmtMin(r.wait_minutes) },
    { key: 'token', label: 'Token', render: (r) => <span className="font-bold">{r.token}</span> },
    { key: 'outcome', label: 'Outcome', render: (r) => <StatusBadge status={r.outcome} /> },
  ]
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <PageHeader title="Queue history" subtitle="Every visit you've made, saved to your account." />
      {loading && !data ? <Spinner label="Loading history..." /> : error && !data ? <ErrorBox error={error} onRetry={reload} /> : !data?.length ? (
        <EmptyState title="No visits yet" text="Completed visits show up here after staff serve you." action={<Link to="/services" className="btn-primary">Join a queue</Link>} />
      ) : (
        <DataList rows={data} columns={columns} />
      )}
    </div>
  )
}
