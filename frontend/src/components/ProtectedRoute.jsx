import { Navigate, useLocation } from 'react-router-dom'
import { homeFor, useAuth } from '../context/AuthContext'
import { Spinner } from './ui'

export default function ProtectedRoute({ roles, children }) {
  const { user, booting } = useAuth()
  const location = useLocation()
  if (booting) return <Spinner label="Checking your session..." className="min-h-[60vh]" />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />
  return children
}
