import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { homeFor, useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { realtime } from '../realtime'
import NotificationBell from './NotificationBell'
import { ClockIcon, CloseIcon, GridIcon, HomeIcon, Logo, LogoutIcon, MenuIcon, ShieldIcon, TicketIcon, UserIcon } from './Icons'

const PUBLIC_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/services', label: 'Services' },
  { to: '/#features', label: 'Features' },
  { to: '/#contact', label: 'Contact' },
]

const APP_LINKS = {
  student: [
    { to: '/dashboard', label: 'Dashboard', icon: HomeIcon },
    { to: '/services', label: 'Services', icon: GridIcon },
    { to: '/queue', label: 'Queue', icon: TicketIcon },
    { to: '/history', label: 'History', icon: ClockIcon },
    { to: '/profile', label: 'Profile', icon: UserIcon },
  ],
  staff: [
    { to: '/staff', label: 'Service desk', icon: TicketIcon },
    { to: '/profile', label: 'Profile', icon: UserIcon },
  ],
  admin: [
    { to: '/admin', label: 'Admin', icon: ShieldIcon },
    { to: '/staff', label: 'Service desk', icon: TicketIcon },
    { to: '/services', label: 'Services', icon: GridIcon },
    { to: '/profile', label: 'Profile', icon: UserIcon },
  ],
}

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
      <Logo /> <span>Queueless</span>
    </Link>
  )
}

export default function Layout() {
  const { user, logout } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const { pathname, hash } = useLocation()
  const [menu, setMenu] = useState(false)
  const live = useSyncExternalStore(realtime.subscribeStatus, realtime.getStatus)
  const onLanding = pathname === '/'
  const appMode = Boolean(user) && !onLanding
  const links = user ? APP_LINKS[user.role] : []

  useEffect(() => { setMenu(false) }, [pathname, hash])
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1))
      if (el) { setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); return }
    }
    window.scrollTo({ top: 0 })
  }, [pathname, hash])

  const signOut = () => { logout(); toast.info('You have been signed out.'); navigate('/') }
  const desk = 'rounded-lg px-3 py-2 text-sm font-semibold transition'

  return (
    <div className="relative z-10 flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-navy-950/55 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Brand />

          {/* desktop navigation */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {(appMode ? links : PUBLIC_LINKS).map((l) =>
              appMode ? (
                <NavLink key={l.to} to={l.to} className={({ isActive }) => `${desk} ${isActive ? 'bg-white/15 text-white' : 'text-white/75 hover:bg-white/10 hover:text-white'}`}>{l.label}</NavLink>
              ) : (
                <Link key={l.to} to={l.to} className={`${desk} text-white/80 hover:bg-white/10 hover:text-white`}>{l.label}</Link>
              ),
            )}
          </nav>

          <div className="flex items-center gap-2">
            <span className="mr-1 hidden items-center gap-1.5 text-xs font-semibold text-white/70 lg:flex" title={live ? 'Receiving live updates' : 'Reconnecting - updates may take a few seconds'}>
              <span className={`h-2 w-2 rounded-full ${live ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'}`} />
              {live ? 'Live' : 'Reconnecting'}
            </span>
            {user?.role === 'student' && <NotificationBell />}
            {user ? (
              <>
                {!appMode && <Link to={homeFor(user.role)} className="btn-primary hidden sm:inline-flex">Open dashboard</Link>}
                {appMode && <span className="hidden max-w-[10rem] truncate text-sm text-white/70 lg:block">{user.name}</span>}
                <button onClick={signOut} className="btn-ghost h-10 !px-3" aria-label="Sign out" title="Sign out"><LogoutIcon /><span className="hidden lg:inline">Sign out</span></button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn-primary hidden sm:inline-flex">Login</Link>
                <button className="btn-ghost h-10 !px-2.5 md:hidden" onClick={() => setMenu((m) => !m)} aria-label="Menu" aria-expanded={menu}>{menu ? <CloseIcon /> : <MenuIcon />}</button>
              </>
            )}
          </div>
        </div>

        {/* mobile menu for visitors / landing */}
        {menu && (
          <nav className="glass-strong mx-3 mb-3 flex flex-col p-2 md:hidden" aria-label="Mobile">
            {PUBLIC_LINKS.map((l) => <Link key={l.to} to={l.to} className="rounded-lg px-3 py-3 font-semibold hover:bg-white/10">{l.label}</Link>)}
            {user ? <Link to={homeFor(user.role)} className="btn-primary mt-1">Open dashboard</Link> : <Link to="/login" className="btn-primary mt-1">Login</Link>}
          </nav>
        )}
      </header>

      <main className={`flex-1 ${appMode ? 'pb-24 md:pb-10' : ''}`}>
        <Outlet />
      </main>

      {/* mobile bottom tab bar for signed-in users */}
      {appMode && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-navy-950/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden" aria-label="Tabs">
          <ul className="mx-auto flex max-w-lg justify-around">
            {links.map((l) => (
              <li key={l.to} className="flex-1">
                <NavLink to={l.to} className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${isActive ? 'text-brand-300' : 'text-white/65'}`}>
                  <l.icon />
                  {l.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  )
}
