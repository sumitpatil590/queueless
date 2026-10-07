import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, homeFor, useAuth } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'
import VideoBackground from './components/VideoBackground'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import Landing from './pages/Landing'
import { Login, Register } from './pages/Auth'
import Services from './pages/student/Services'
import Dashboard from './pages/student/Dashboard'
import Queue from './pages/student/Queue'
import History from './pages/student/History'
import Profile from './pages/Profile'
import StaffDashboard from './pages/staff/StaffDashboard'
import AdminDashboard from './pages/admin/AdminDashboard'

function NotFound() {
  const { user } = useAuth()
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <p className="text-6xl font-extrabold">404</p>
      <p className="muted mt-2">That page doesn't exist.</p>
      <a href={user ? homeFor(user.role) : '/'} className="btn-primary mt-6">Go home</a>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        {/* one video for the whole app, outside <Routes>, so route changes never remount or restart it */}
        <VideoBackground />
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/services" element={<Services />} />
            <Route path="/dashboard" element={<ProtectedRoute roles={['student']}><Dashboard /></ProtectedRoute>} />
            <Route path="/queue" element={<ProtectedRoute roles={['student']}><Queue /></ProtectedRoute>} />
            <Route path="/history" element={<ProtectedRoute roles={['student']}><History /></ProtectedRoute>} />
            <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
            <Route path="/staff" element={<ProtectedRoute roles={['staff', 'admin']}><StaffDashboard /></ProtectedRoute>} />
            <Route path="/admin" element={<ProtectedRoute roles={['admin']}><AdminDashboard /></ProtectedRoute>} />
            <Route path="/home" element={<Navigate to="/" replace />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </ToastProvider>
    </AuthProvider>
  )
}
