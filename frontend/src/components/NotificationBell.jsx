import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { usePolling } from '../hooks/usePolling'
import { useToast } from '../context/ToastContext'
import { BellIcon } from './Icons'

const ago = (iso) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return new Date(iso).toLocaleDateString()
}

export default function NotificationBell() {
  const toast = useToast()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const { data, reload } = usePolling(() => api.get('/notifications'), { interval: 4000 })
  const seen = useRef(null)

  // Pop a toast for every notification that arrives while the app is open (no refresh needed).
  useEffect(() => {
    if (!data) return
    if (seen.current === null) {
      seen.current = new Set(data.items.map((n) => n.id))
      return
    }
    data.items.forEach((n) => {
      if (!seen.current.has(n.id)) {
        seen.current.add(n.id)
        if (!n.read) (n.type === 'turn' ? toast.success : toast.info)(n.message, n.title)
      }
    })
  }, [data, toast])

  const markAll = async () => { try { await api.post('/notifications/read-all'); reload() } catch { /* ignore */ } }
  const openItem = async (n) => {
    setOpen(false)
    if (!n.read) { try { await api.post(`/notifications/${n.id}/read`); reload() } catch { /* ignore */ } }
    navigate('/queue')
  }

  const unread = data?.unread || 0
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} className="btn-ghost relative h-10 w-10 !p-0" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={open}>
        <BellIcon />
        {unread > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <>
          <button className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} aria-label="Close notifications" tabIndex={-1} />
          <div className="glass-strong fixed inset-x-3 top-16 z-50 max-h-[70vh] overflow-y-auto sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <h3 className="font-bold">Notifications</h3>
              <button onClick={markAll} disabled={!unread} className="text-xs font-semibold text-brand-300 hover:underline disabled:opacity-40">Mark all read</button>
            </div>
            {!data?.items.length ? (
              <p className="muted px-4 py-8 text-center text-sm">No notifications yet. We'll alert you as your turn gets closer.</p>
            ) : (
              <ul className="divide-y divide-white/10">
                {data.items.map((n) => (
                  <li key={n.id}>
                    <button onClick={() => openItem(n)} className={`block w-full px-4 py-3 text-left hover:bg-white/10 ${n.read ? 'opacity-70' : ''}`}>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold">{!n.read && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-brand-400" />}{n.title}</p>
                        <span className="shrink-0 text-xs text-white/50">{ago(n.created_at)}</span>
                      </div>
                      <p className="muted mt-0.5 text-sm">{n.message}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  )
}
