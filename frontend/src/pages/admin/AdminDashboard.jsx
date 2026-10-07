import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { usePolling } from '../../hooks/usePolling'
import { DailyBars, HourlyBars, LineChart } from '../../components/Charts'
import { ConfirmDialog, DataList, EmptyState, ErrorBox, Modal, PageHeader, Spinner, Stat, StatusBadge, fmtMin } from '../../components/ui'

const TABS = [['overview', 'Overview'], ['analytics', 'Analytics'], ['queues', 'Live queues'], ['services', 'Services'], ['users', 'Users']]
const IMAGES = [['', 'None'], ['canteen', 'Canteen'], ['library', 'Library'], ['student-office', 'Student office'], ['accounts-office', 'Accounts office']]

/* ---------- Overview ---------- */
function Overview() {
  const { data, error, loading, reload } = usePolling(() => api.get('/admin/stats'), { interval: 5000 })
  if (loading && !data) return <Spinner />
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />
  const max = Math.max(1, ...data.daily.map((d) => d.served))
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Total users" value={data.total_users} hint={`${data.total_students} students · ${data.total_staff} staff`} />
        <Stat label="Served today" value={data.served_today} />
        <Stat label="Average wait today" value={fmtMin(data.avg_wait_minutes)} />
        <Stat label="Waiting right now" value={data.waiting_now} hint={`${data.active_services} active services`} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="glass p-5">
          <h2 className="font-bold">Students served - last 7 days</h2>
          <div className="mt-4 flex h-40 gap-2" role="img" aria-label="Bar chart of students served per day">
            {data.daily.map((d) => (
              <div key={d.date} className="flex min-w-0 flex-1 flex-col">
                <span className="text-center text-xs font-semibold">{d.served}</span>
                <div className="flex min-h-0 flex-1 items-end"><div className="w-full rounded-t-md bg-brand-500" style={{ height: `${Math.max(3, (d.served / max) * 100)}%` }} /></div>
                <span className="muted text-center text-[11px]">{d.label}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="glass p-5">
          <h2 className="font-bold">Per service</h2>
          <ul className="mt-3 divide-y divide-white/10 text-sm">
            {data.per_service.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0 truncate font-semibold">{s.name}</span>
                <span className="muted shrink-0">{s.waiting} waiting · {s.served_today} served · ~{fmtMin(s.avg_service_minutes)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}

/* ---------- Analytics ---------- */
function AnalyticsTab() {
  const toast = useToast()
  const [days, setDays] = useState(14)
  const [serviceId, setServiceId] = useState('')
  const [exporting, setExporting] = useState(false)
  const services = usePolling(() => api.get('/admin/services'), { interval: 60000, live: false })
  const qs = `days=${days}${serviceId ? `&service_id=${serviceId}` : ''}`
  const { data, error, loading, reload } = usePolling(() => api.get(`/admin/analytics?${qs}`), { interval: 10000, deps: [days, serviceId] })

  const exportCsv = async () => {
    setExporting(true)
    try { await api.download(`/admin/export/history.csv?${qs}`, `queueless-history-${days}d.csv`); toast.success('Export downloaded.') } catch (e) { toast.error(e.message) } finally { setExporting(false) }
  }

  const columns = [
    { key: 'service', label: 'Service', primary: true },
    { key: 'visits', label: 'Served' },
    { key: 'avg_wait', label: 'Avg wait', render: (r) => fmtMin(r.avg_wait) },
    { key: 'avg_service', label: 'Avg service time', render: (r) => fmtMin(r.avg_service) },
    { key: 'abandon_rate', label: 'Left / skipped', render: (r) => `${r.abandon_rate}%` },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <select className="input !w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period"><option value={7}>Last 7 days</option><option value={14}>Last 14 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select>
        <select className="input !w-auto" value={serviceId} onChange={(e) => setServiceId(e.target.value)} aria-label="Service"><option value="">All services</option>{(services.data || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <button className="btn-ghost ml-auto" onClick={exportCsv} disabled={exporting}>{exporting ? 'Preparing...' : 'Export CSV'}</button>
      </div>

      {loading && !data ? <Spinner /> : error && !data ? <ErrorBox error={error} onRetry={reload} /> : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Stat label="Students served" value={data.kpis.visits} hint={`${data.kpis.total} total visits`} />
            <Stat label="Average wait" value={fmtMin(data.kpis.avg_wait)} />
            <Stat label="Average service time" value={fmtMin(data.kpis.avg_service)} />
            <Stat label="Left or skipped" value={`${data.kpis.abandon_rate}%`} hint={data.kpis.busiest_service ? `Busiest: ${data.kpis.busiest_service}` : undefined} />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="glass p-5"><h2 className="mb-4 font-bold">Visits per day</h2><DailyBars data={data.daily} /></section>
            <section className="glass p-5"><h2 className="mb-4 font-bold">Peak hours</h2><HourlyBars data={data.hourly} /></section>
            <section className="glass p-5 lg:col-span-2"><h2 className="mb-4 font-bold">Average wait per day</h2><LineChart data={data.daily} /></section>
          </div>
          <section>
            <h2 className="mb-3 font-bold">By service</h2>
            {data.per_service.length ? <DataList rows={data.per_service} columns={columns} rowKey="service" /> : <EmptyState title="No visits in this period" text="Completed visits will appear here." />}
          </section>
        </>
      )}
    </div>
  )
}

/* ---------- Live queues ---------- */
function LiveQueues() {
  const { data, error, loading, reload } = usePolling(() => api.get('/admin/queues'), { interval: 3000 })
  if (loading && !data) return <Spinner />
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />
  if (!data.length) return <EmptyState title="No services" text="Add a service in the Services tab." />
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {data.map((s) => (
        <div key={s.id} className="glass p-4">
          <div className="flex items-start justify-between gap-2"><h3 className="font-bold">{s.name}</h3><StatusBadge status={s.status} /></div>
          <p className="mt-3 text-4xl font-extrabold">{s.waiting}<span className="muted ml-1 text-sm font-medium">waiting</span></p>
          <p className="muted mt-1 text-sm">Now serving: <span className="font-bold text-white">{s.now_serving || '-'}</span></p>
          <p className="muted text-sm">Est. wait {s.est_wait_minutes} min · served today {s.served_today}</p>
          <p className="muted mt-2 text-xs">Staff: {s.staff.length ? s.staff.join(', ') : 'none assigned'}</p>
        </div>
      ))}
    </div>
  )
}

/* ---------- Services ---------- */
const emptyService = { name: '', code: '', location: '', description: '', avg_service_minutes: 5, image: '', active: true }

function ServiceForm({ initial, onClose, onSaved }) {
  const toast = useToast()
  const editing = Boolean(initial)
  const [f, setF] = useState(initial ? { ...emptyService, ...initial, image: initial.image || '', avg_service_minutes: initial.default_service_minutes } : emptyService)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  const save = async () => {
    const errs = {}
    if (f.name.trim().length < 2) errs.name = 'Enter a service name.'
    if (!editing && f.code && !/^[A-Za-z]{1,3}$/.test(f.code)) errs.code = 'Use 1-3 letters.'
    const mins = Number(f.avg_service_minutes)
    if (!(mins >= 1 && mins <= 120)) errs.avg = 'Enter 1-120 minutes.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      const body = { name: f.name.trim(), description: f.description, location: f.location, avg_service_minutes: mins, image: f.image || null, active: f.active }
      if (editing) await api.patch(`/admin/services/${initial.id}`, body)
      else await api.post('/admin/services', { ...body, code: f.code || null })
      toast.success(editing ? 'Service updated.' : 'Service added.')
      onSaved()
    } catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }

  return (
    <Modal open onClose={onClose} title={editing ? `Edit ${initial.name}` : 'Add service'} footer={<><button className="btn-ghost" onClick={onClose} disabled={busy}>Cancel</button><button className="btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving...' : 'Save'}</button></>}>
      <div className="space-y-4">
        <div><label className="label">Name</label><input className={`input ${errors.name ? 'input-error' : ''}`} value={f.name} onChange={set('name')} />{errors.name && <p className="field-error">{errors.name}</p>}</div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Token prefix</label><input className={`input uppercase ${errors.code ? 'input-error' : ''}`} maxLength={3} value={f.code} onChange={set('code')} disabled={editing} placeholder="auto" />{errors.code && <p className="field-error">{errors.code}</p>}</div>
          <div><label className="label">Avg. minutes / person</label><input className={`input ${errors.avg ? 'input-error' : ''}`} type="number" min="1" max="120" value={f.avg_service_minutes} onChange={set('avg_service_minutes')} />{errors.avg && <p className="field-error">{errors.avg}</p>}</div>
        </div>
        <div><label className="label">Location</label><input className="input" value={f.location} onChange={set('location')} /></div>
        <div><label className="label">Description</label><textarea className="input" rows={2} maxLength={220} value={f.description} onChange={set('description')} /></div>
        <div><label className="label">Picture</label><select className="input" value={f.image} onChange={set('image')}>{IMAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={set('active')} className="h-4 w-4" /> Active (students can join)</label>
      </div>
    </Modal>
  )
}

function ServicesTab() {
  const toast = useToast()
  const { data, error, loading, reload } = usePolling(() => api.get('/admin/services'), { interval: 5000 })
  const [editing, setEditing] = useState(null) // null | 'new' | service
  const [removing, setRemoving] = useState(null)
  const [busy, setBusy] = useState(false)

  const toggle = async (s) => {
    try { await api.patch(`/admin/services/${s.id}`, { active: !s.active }); toast.success(`${s.name} ${s.active ? 'deactivated' : 'activated'}.`); reload() } catch (e) { toast.error(e.message) }
  }
  const remove = async () => {
    setBusy(true)
    try { await api.del(`/admin/services/${removing.id}`); toast.success(`${removing.name} removed.`); setRemoving(null); reload() } catch (e) { toast.error(e.message); setRemoving(null) } finally { setBusy(false) }
  }

  const columns = [
    { key: 'name', label: 'Service', primary: true, render: (s) => <div><p className="font-bold">{s.name}</p><p className="muted text-xs">Prefix {s.code}{s.location ? ` · ${s.location}` : ''}</p></div> },
    { key: 'status', label: 'Status', render: (s) => <StatusBadge status={s.status} /> },
    { key: 'waiting', label: 'Waiting', render: (s) => s.waiting },
    { key: 'avg', label: 'Avg time', render: (s) => fmtMin(s.avg_service_minutes) },
  ]
  return (
    <div>
      <div className="mb-4 flex justify-end"><button className="btn-primary" onClick={() => setEditing('new')}>Add service</button></div>
      {loading && !data ? <Spinner /> : error && !data ? <ErrorBox error={error} onRetry={reload} /> : !data.length ? <EmptyState title="No services" text="Add your first service." /> : (
        <DataList rows={data} columns={columns} actions={(s) => (
          <>
            <button className="btn-ghost btn-sm" onClick={() => setEditing(s)}>Edit</button>
            <button className="btn-ghost btn-sm" onClick={() => toggle(s)}>{s.active ? 'Deactivate' : 'Activate'}</button>
            <button className="btn-danger btn-sm" onClick={() => setRemoving(s)}>Remove</button>
          </>
        )} />
      )}
      {editing && <ServiceForm initial={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload() }} />}
      <ConfirmDialog open={Boolean(removing)} danger busy={busy} title="Remove service?" message={removing ? `${removing.name} will be deleted permanently. Past history keeps its records. Services with people in the queue can't be removed - deactivate them instead.` : ''} confirmLabel="Remove" onConfirm={remove} onCancel={() => setRemoving(null)} />
    </div>
  )
}

/* ---------- Users ---------- */
function UserForm({ initial, services, onClose, onSaved }) {
  const toast = useToast()
  const editing = Boolean(initial)
  const [f, setF] = useState(initial ? { name: initial.name, email: initial.email, role: initial.role, assigned_service_id: initial.assigned_service_id || '', active: initial.active, password: '' } : { name: '', email: '', role: 'staff', assigned_service_id: '', active: true, password: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  const save = async () => {
    const errs = {}
    if (f.name.trim().length < 2) errs.name = 'Enter a name.'
    if (!editing && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) errs.email = 'Enter a valid email.'
    const pwNeeded = !editing || f.password
    if (pwNeeded && (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password))) errs.password = '8+ characters with a letter and a number.'
    if (f.role === 'staff' && !f.assigned_service_id) errs.service = 'Assign a service to staff.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      const svc = f.role === 'staff' ? f.assigned_service_id : null
      if (editing) {
        const body = { name: f.name.trim(), role: f.role, assigned_service_id: svc, active: f.active }
        if (f.password) body.password = f.password
        await api.patch(`/admin/users/${initial.id}`, body)
      } else {
        await api.post('/admin/users', { name: f.name.trim(), email: f.email.trim(), password: f.password, role: f.role, assigned_service_id: svc })
      }
      toast.success(editing ? 'User updated.' : 'User created.')
      onSaved()
    } catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }

  return (
    <Modal open onClose={onClose} title={editing ? `Edit ${initial.name}` : 'Add user'} footer={<><button className="btn-ghost" onClick={onClose} disabled={busy}>Cancel</button><button className="btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving...' : 'Save'}</button></>}>
      <div className="space-y-4">
        <div><label className="label">Name</label><input className={`input ${errors.name ? 'input-error' : ''}`} value={f.name} onChange={set('name')} />{errors.name && <p className="field-error">{errors.name}</p>}</div>
        <div><label className="label">Email</label><input className={`input ${errors.email ? 'input-error' : ''}`} type="email" value={f.email} onChange={set('email')} disabled={editing} />{errors.email && <p className="field-error">{errors.email}</p>}</div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Role</label><select className="input" value={f.role} onChange={set('role')}><option value="student">Student</option><option value="staff">Staff</option><option value="admin">Admin</option></select></div>
          {f.role === 'staff' && <div><label className="label">Service</label><select className={`input ${errors.service ? 'input-error' : ''}`} value={f.assigned_service_id} onChange={set('assigned_service_id')}><option value="">Select...</option>{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>{errors.service && <p className="field-error">{errors.service}</p>}</div>}
        </div>
        <div><label className="label">{editing ? 'New password (optional)' : 'Password'}</label><input className={`input ${errors.password ? 'input-error' : ''}`} type="password" autoComplete="new-password" value={f.password} onChange={set('password')} />{errors.password && <p className="field-error">{errors.password}</p>}</div>
        {editing && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={set('active')} className="h-4 w-4" /> Account active</label>}
      </div>
    </Modal>
  )
}

function UsersTab() {
  const { user: me } = useAuth()
  const toast = useToast()
  const [role, setRole] = useState('')
  const [q, setQ] = useState('')
  const users = usePolling(() => api.get(`/admin/users?${new URLSearchParams({ ...(role && { role }), ...(q && { q }) })}`), { interval: 8000, deps: [role, q] })
  const services = usePolling(() => api.get('/admin/services'), { interval: 30000 })
  const [editing, setEditing] = useState(null)
  const [removing, setRemoving] = useState(null)
  const [busy, setBusy] = useState(false)

  const remove = async () => {
    setBusy(true)
    try { await api.del(`/admin/users/${removing.id}`); toast.success('User deleted.'); setRemoving(null); users.reload() } catch (e) { toast.error(e.message); setRemoving(null) } finally { setBusy(false) }
  }
  const toggleActive = async (u) => {
    try { await api.patch(`/admin/users/${u.id}`, { active: !u.active }); toast.success(`${u.name} ${u.active ? 'deactivated' : 'activated'}.`); users.reload() } catch (e) { toast.error(e.message) }
  }

  const columns = [
    { key: 'name', label: 'User', primary: true, render: (u) => <div><p className="font-bold">{u.name}</p><p className="muted text-xs">{u.email}</p></div> },
    { key: 'role', label: 'Role', render: (u) => <span className="badge bg-white/10 capitalize">{u.role}</span> },
    { key: 'service', label: 'Service', render: (u) => u.assigned_service_name || '-' },
    { key: 'active', label: 'Status', render: (u) => <StatusBadge status={u.active ? 'open' : 'closed'} label={u.active ? 'Active' : 'Inactive'} /> },
  ]
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input className="input !w-auto min-w-0 flex-1 sm:flex-none sm:w-64" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
        <select className="input !w-auto" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filter by role"><option value="">All roles</option><option value="student">Students</option><option value="staff">Staff</option><option value="admin">Admins</option></select>
        <button className="btn-primary ml-auto" onClick={() => setEditing('new')}>Add user</button>
      </div>
      {users.loading && !users.data ? <Spinner /> : users.error && !users.data ? <ErrorBox error={users.error} onRetry={users.reload} /> : !users.data.length ? <EmptyState title="No users found" text="Try a different search or filter." /> : (
        <DataList rows={users.data} columns={columns} actions={(u) => (
          <>
            <button className="btn-ghost btn-sm" onClick={() => setEditing(u)}>Edit</button>
            {u.id !== me.id && <button className="btn-ghost btn-sm" onClick={() => toggleActive(u)}>{u.active ? 'Deactivate' : 'Activate'}</button>}
            {u.id !== me.id && <button className="btn-danger btn-sm" onClick={() => setRemoving(u)}>Delete</button>}
          </>
        )} />
      )}
      {editing && <UserForm initial={editing === 'new' ? null : editing} services={services.data || []} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); users.reload() }} />}
      <ConfirmDialog open={Boolean(removing)} danger busy={busy} title="Delete user?" message={removing ? `${removing.name} will be removed and taken out of any queue. Their past history stays in the records.` : ''} confirmLabel="Delete" onConfirm={remove} onCancel={() => setRemoving(null)} />
    </div>
  )
}

/* ---------- Page ---------- */
export default function AdminDashboard() {
  const [tab, setTab] = useState('overview')
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <PageHeader title="Administration" subtitle="Manage services, people and see how queues are performing." actions={<Link to="/staff" className="btn-ghost">Open service desk</Link>} />
      <div className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-white/10 bg-navy-950/50 p-1 backdrop-blur-md" role="tablist">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`shrink-0 flex-1 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === id ? 'bg-brand-600 text-white' : 'text-white/70 hover:bg-white/10'}`}>{label}</button>
        ))}
      </div>
      {tab === 'overview' && <Overview />}
      {tab === 'analytics' && <AnalyticsTab />}
      {tab === 'queues' && <LiveQueues />}
      {tab === 'services' && <ServicesTab />}
      {tab === 'users' && <UsersTab />}
    </div>
  )
}
