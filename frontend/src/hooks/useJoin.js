import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

/** Shared "Join queue" behaviour for every place that shows a service. */
export function useJoin(onDone) {
  const { user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [joiningId, setJoiningId] = useState(null)

  const join = async (service) => {
    if (!user) {
      toast.info('Please log in or create an account to join a queue.')
      navigate('/login', { state: { from: '/services' } })
      return
    }
    if (user.role !== 'student') {
      toast.info('Only student accounts can join queues.')
      return
    }
    setJoiningId(service.id)
    try {
      const entry = await api.post('/queue/join', { service_id: service.id })
      toast.success(`Your token is ${entry.token}. You're #${entry.position} in line.`, `Joined ${service.name}`)
      if (onDone) onDone()
      navigate('/queue')
    } catch (e) {
      toast.error(e.message)
      if (onDone) onDone()
    } finally {
      setJoiningId(null)
    }
  }
  return { join, joiningId }
}
