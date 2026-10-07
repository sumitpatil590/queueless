import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, getToken, setToken, setUnauthorizedHandler } from '../api'
import { realtime } from '../realtime'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

export const homeFor = (role) => (role === 'admin' ? '/admin' : role === 'staff' ? '/staff' : '/dashboard')

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [booting, setBooting] = useState(Boolean(getToken()))
  const [sessionMessage, setSessionMessage] = useState(null)

  const logout = useCallback(() => {
    setToken(null)
    setUser(null)
    realtime.reconnect()
  }, [])

  useEffect(() => {
    setUnauthorizedHandler((msg) => {
      setToken(null)
      setUser(null)
      setSessionMessage(msg)
      realtime.reconnect()
    })
  }, [])

  useEffect(() => {
    if (!getToken()) return
    api.get('/auth/me')
      .then(setUser)
      .catch(() => setToken(null))
      .finally(() => setBooting(false))
  }, [])

  const login = useCallback(async (email, password) => {
    const res = await api.post('/auth/login', { email, password })
    setToken(res.token)
    setUser(res.user)
    setSessionMessage(null)
    realtime.reconnect()
    return res.user
  }, [])

  const register = useCallback(async (payload) => {
    const res = await api.post('/auth/register', payload)
    setToken(res.token)
    setUser(res.user)
    realtime.reconnect()
    return res.user
  }, [])

  const value = useMemo(
    () => ({ user, setUser, booting, login, register, logout, sessionMessage, clearSessionMessage: () => setSessionMessage(null) }),
    [user, booting, login, register, logout, sessionMessage],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
