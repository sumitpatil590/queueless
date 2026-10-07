// One shared WebSocket for the whole app. The server pushes tiny "something changed" messages
// ({type:'queue'|'notification'|'hello'}); pollers react by re-fetching over REST immediately.
// If the socket is down, polling keeps working on its normal interval, and we reconnect with back-off.
import { getToken } from './api'

let ws = null
let connected = false
let retry = 0
let retryTimer = null
let pingTimer = null
let stopped = false
const messageListeners = new Set()
const statusListeners = new Set()

const setConnected = (value) => {
  if (connected !== value) {
    connected = value
    statusListeners.forEach((fn) => fn())
  }
}

function socketUrl() {
  const token = getToken()
  const base = import.meta.env.VITE_API_URL
  const origin = base ? base.replace(/^http/, 'ws').replace(/\/$/, '') : `${window.location.protocol === 'https:' ? 'wss://' : 'ws://'}${window.location.host}`
  return `${origin}/ws${token ? `?token=${encodeURIComponent(token)}` : ''}`
}

function scheduleReconnect() {
  clearTimeout(retryTimer)
  const delay = Math.min(15000, 1000 * 2 ** retry)
  retry += 1
  retryTimer = setTimeout(open, delay)
}

function open() {
  clearTimeout(retryTimer)
  let sock
  try {
    sock = new WebSocket(socketUrl())
  } catch {
    scheduleReconnect()
    return
  }
  ws = sock
  sock.onopen = () => { retry = 0 }
  sock.onmessage = (event) => {
    let msg
    try { msg = JSON.parse(event.data) } catch { return }
    if (msg.type === 'hello') setConnected(true)
    messageListeners.forEach((fn) => fn(msg))
  }
  sock.onclose = () => {
    if (sock !== ws) return
    setConnected(false)
    clearInterval(pingTimer)
    if (!stopped) scheduleReconnect()
  }
  sock.onerror = () => { try { sock.close() } catch { /* ignore */ } }
  clearInterval(pingTimer)
  pingTimer = setInterval(() => { if (sock.readyState === 1) sock.send('ping') }, 25000) // keeps proxies from idling us out
}

export const realtime = {
  start() {
    stopped = false
    if (!ws || ws.readyState > 1) open()
  },
  /** Call after login/logout so the socket is re-opened with the right identity. */
  reconnect() {
    stopped = false
    clearTimeout(retryTimer)
    if (ws) {
      const old = ws
      ws = null
      old.onclose = null
      try { old.close() } catch { /* ignore */ }
    }
    setConnected(false)
    retry = 0
    open()
  },
  subscribe(fn) { messageListeners.add(fn); return () => messageListeners.delete(fn) },
  subscribeStatus(fn) { statusListeners.add(fn); return () => statusListeners.delete(fn) },
  getStatus: () => connected,
}
