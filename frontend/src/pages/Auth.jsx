import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { homeFor, useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

function Field({ label, error, children }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  )
}

function Shell({ title, subtitle, children, footer }) {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md items-center px-4 py-10">
      <div className="glass-strong w-full p-6 sm:p-8">
        <h1 className="text-2xl font-extrabold">{title}</h1>
        <p className="muted mt-1 text-sm">{subtitle}</p>
        <div className="mt-6">{children}</div>
        <p className="muted mt-6 text-center text-sm">{footer}</p>
      </div>
    </div>
  )
}

export function Login() {
  const { user, login, sessionMessage, clearSessionMessage } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (sessionMessage) { toast.error(sessionMessage); clearSessionMessage() } }, [sessionMessage]) // eslint-disable-line

  if (user) return <Navigate to={homeFor(user.role)} replace />

  const submit = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!EMAIL_RE.test(form.email.trim())) errs.email = 'Enter a valid email address.'
    if (!form.password) errs.password = 'Enter your password.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      const u = await login(form.email.trim(), form.password)
      toast.success(`Welcome back, ${u.name.split(' ')[0]}!`)
      const from = location.state?.from
      navigate(from && u.role === 'student' ? from : homeFor(u.role), { replace: true })
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell title="Welcome back" subtitle="Log in to join queues and track your token." footer={<>New to QueueLess? <Link to="/register" className="font-semibold text-brand-300 hover:underline">Create an account</Link></>}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Email" error={errors.email}>
          <input className={`input ${errors.email ? 'input-error' : ''}`} type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@college.edu" />
        </Field>
        <Field label="Password" error={errors.password}>
          <input className={`input ${errors.password ? 'input-error' : ''}`} type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </Field>
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Logging in...' : 'Log in'}</button>
      </form>
    </Shell>
  )
}

export function Register() {
  const { user, register } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', student_id: '', password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to={homeFor(user.role)} replace />
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    const errs = {}
    if (form.name.trim().length < 2) errs.name = 'Enter your full name.'
    if (!EMAIL_RE.test(form.email.trim())) errs.email = 'Enter a valid email address.'
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) errs.password = 'Use 8+ characters with at least one letter and one number.'
    if (form.confirm !== form.password) errs.confirm = 'Passwords do not match.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      await register({ name: form.name.trim(), email: form.email.trim(), student_id: form.student_id.trim() || null, password: form.password })
      toast.success('Account created. Welcome to QueueLess!')
      navigate('/dashboard', { replace: true })
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  const cls = (k) => `input ${errors[k] ? 'input-error' : ''}`
  return (
    <Shell title="Create your account" subtitle="Students can join any campus queue in seconds." footer={<>Already registered? <Link to="/login" className="font-semibold text-brand-300 hover:underline">Log in</Link></>}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Full name" error={errors.name}><input className={cls('name')} autoComplete="name" value={form.name} onChange={set('name')} /></Field>
        <Field label="Email" error={errors.email}><input className={cls('email')} type="email" autoComplete="email" value={form.email} onChange={set('email')} placeholder="you@college.edu" /></Field>
        <Field label="Student ID (optional)"><input className="input" value={form.student_id} onChange={set('student_id')} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Password" error={errors.password}><input className={cls('password')} type="password" autoComplete="new-password" value={form.password} onChange={set('password')} /></Field>
          <Field label="Confirm password" error={errors.confirm}><input className={cls('confirm')} type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} /></Field>
        </div>
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Creating account...' : 'Create account'}</button>
      </form>
    </Shell>
  )
}
