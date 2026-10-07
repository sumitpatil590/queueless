import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { usePolling } from '../hooks/usePolling'
import { useJoin } from '../hooks/useJoin'
import { useAuth } from '../context/AuthContext'
import ServiceCard from '../components/ServiceCard'
import { ChartIcon, CheckInIcon, LiveIcon, Logo, PlugIcon } from '../components/Icons'
import { Spinner } from '../components/ui'

const FEATURES = [
  { icon: CheckInIcon, title: 'Seamless check-in', text: 'Pick a service, tap join and get a token on your phone. No paper slips, no standing in line.' },
  { icon: LiveIcon, title: 'Real-time updates', text: 'Your position, people ahead and estimated wait refresh automatically as staff call students.' },
  { icon: ChartIcon, title: 'Data analytics', text: 'Admins see waiting times, students served and service speed for every counter.' },
  { icon: PlugIcon, title: 'Integration ready', text: 'A clean REST API and role-based access make it easy to connect other campus systems.' },
]

const STEPS = [
  ['Choose a service', 'See live wait times for the canteen, library, student office and accounts.'],
  ['Get your token', 'Join the virtual queue and receive a unique token like C-07 instantly.'],
  ['Go when it\'s your turn', 'We alert you as you get close, so you can use your time instead of losing it.'],
]

function LiveBoard({ services }) {
  return (
    <div className="glass-strong w-full max-w-md p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-bold">Live across campus</h2>
        <span className="badge bg-emerald-400/20 text-emerald-200"><span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" />Live</span>
      </div>
      {!services ? <Spinner label="Connecting..." className="!py-6" /> : !services.length ? <p className="muted text-sm">No services are open right now.</p> : (
        <ul className="divide-y divide-white/10">
          {services.slice(0, 4).map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0"><p className="truncate font-semibold">{s.name}</p><p className="muted text-xs">{s.waiting} waiting · ~{s.est_wait_minutes} min</p></div>
              <div className="text-right"><p className="muted text-[11px]">Now serving</p><p className="text-lg font-extrabold">{s.now_serving || '-'}</p></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function Landing() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const services = usePolling(() => api.get('/services'), { interval: 5000 })
  const { join, joiningId } = useJoin(() => { services.reload(); mine.reload() })
  const mine = usePolling(() => api.get('/queue/my'), { interval: 5000, enabled: user?.role === 'student' })
  const joinedIds = new Set((mine.data || []).map((e) => e.service.id))

  return (
    <>
      <section id="home" className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-16 pt-12 sm:px-6 sm:pt-20 lg:grid-cols-[1.15fr_1fr] lg:pt-24">
        <div>
          <p className="badge bg-white/10 text-white/90 backdrop-blur-md">Queueless · Streamlined campus service</p>
          <h1 className="mt-5 text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
            Transform the student experience.<br />Eliminate the wait.
          </h1>
          <p className="mt-5 max-w-xl text-base text-white/80 sm:text-lg">
            Intelligent queue management for modern institutions: students join from their phone, track their turn live, and staff serve the next person with a single tap.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link to="/services" className="btn-primary !px-6 !py-3 text-base">Join a Queue</Link>
            <Link to="/#services" className="btn-light !px-6 !py-3 text-base">Explore Services</Link>
          </div>
          {!user && <p className="muted mt-4 text-sm">New here? <Link to="/register" className="font-semibold text-brand-300 hover:underline">Create a free student account</Link></p>}
        </div>
        <div className="flex lg:justify-end"><LiveBoard services={services.data} /></div>
      </section>

      <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-4 pb-16 sm:px-6">
        <div className="panel-light grid gap-px overflow-hidden bg-navy-900/10 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="bg-white/95 p-6">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600/10 text-brand-600"><f.icon /></div>
              <h3 className="text-lg font-extrabold">{f.title}</h3>
              <p className="mt-1.5 text-sm text-navy-700/80">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="services" className="mx-auto max-w-7xl scroll-mt-20 px-4 pb-16 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div><h2 className="text-2xl font-extrabold sm:text-3xl">Services you can join today</h2><p className="muted mt-1">Real waiting times, straight from the counters.</p></div>
          <Link to="/services" className="btn-ghost">See all services</Link>
        </div>
        {services.loading && !services.data ? <Spinner label="Loading services..." /> : services.error && !services.data ? (
          <p className="glass p-5 text-sm">We couldn't load services right now. Make sure the backend is running, then refresh.</p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {(services.data || []).map((s) => <ServiceCard key={s.id} service={s} inQueue={joinedIds.has(s.id)} onJoin={join} onView={() => navigate('/queue')} joining={joiningId === s.id} />)}
          </div>
        )}
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="glass grid items-center gap-0 overflow-hidden lg:grid-cols-2">
          <img src="/assets/images/student-office.jpg" alt="Students waiting comfortably at the student services desk" className="h-56 w-full object-cover sm:h-72 lg:h-full" loading="lazy" />
          <div className="p-6 sm:p-10">
            <h2 className="text-2xl font-extrabold sm:text-3xl">Your time back, in three steps</h2>
            <ol className="mt-6 space-y-5">
              {STEPS.map(([t, d], i) => (
                <li key={t} className="flex gap-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 font-bold">{i + 1}</span>
                  <div><h3 className="font-bold">{t}</h3><p className="muted text-sm">{d}</p></div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section id="contact" className="mx-auto max-w-7xl scroll-mt-20 px-4 pb-20 sm:px-6">
        <div className="glass-strong flex flex-col items-start justify-between gap-5 p-6 sm:flex-row sm:items-center sm:p-10">
          <div><h2 className="text-2xl font-extrabold">Bring QueueLess to your campus</h2><p className="muted mt-1 max-w-xl">Questions, feedback or want a walkthrough for your department? Reach the team by email and we'll get back to you.</p></div>
          <a href="mailto:hello@queueless.edu?subject=QueueLess%20enquiry" className="btn-primary !px-6 !py-3">hello@queueless.edu</a>
        </div>
      </section>

      <footer className="border-t border-white/10 bg-navy-950/60 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-6 text-sm text-white/60 sm:flex-row sm:px-6">
          <span className="flex items-center gap-2 font-bold text-white"><Logo className="h-6 w-6" /> Queueless</span>
          <span>&copy; {new Date().getFullYear()} QueueLess. Less waiting, more campus.</span>
        </div>
      </footer>
    </>
  )
}
