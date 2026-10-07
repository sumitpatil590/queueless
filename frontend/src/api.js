const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const TOKEN_KEY = 'queueless_token'

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY))

let onUnauthorized = () => {}
export const setUnauthorizedHandler = (fn) => (onUnauthorized = fn)

async function request(method, path, body) {
  const headers = { Accept: 'application/json' }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let res
  try {
    res = await fetch(`${BASE}/api${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined })
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and that the backend is running.', 0)
  }

  let data = null
  const text = await res.text()
  if (text) {
    try { data = JSON.parse(text) } catch { data = null }
  }

  if (!res.ok) {
    let message = 'Something went wrong. Please try again.'
    if (data && typeof data.detail === 'string') message = data.detail
    else if (res.status >= 500) message = 'The server had a problem. Please try again in a moment.'
    if (res.status === 401 && token) onUnauthorized(message)
    throw new ApiError(message, res.status)
  }
  return data
}

async function download(path, filename) {
  let res
  try {
    res = await fetch(`${BASE}/api${path}`, { headers: { Authorization: `Bearer ${getToken()}` } })
  } catch {
    throw new ApiError('Cannot reach the server.', 0)
  }
  if (!res.ok) throw new ApiError('Export failed. Please try again.', res.status)
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export const api = {
  download,
  get: (p) => request('GET', p),
  post: (p, b = {}) => request('POST', p, b),
  patch: (p, b = {}) => request('PATCH', p, b),
  del: (p) => request('DELETE', p),
}

export const serviceImage = (key) => (key ? `/assets/images/${key}.jpg` : null)
