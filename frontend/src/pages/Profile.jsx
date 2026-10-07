import { useState } from 'react'
import { api } from '../api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { PageHeader } from '../components/ui'

export default function Profile() {
  const { user, setUser } = useAuth()
  const toast = useToast()
  const [form, setForm] = useState({ name: user.name, student_id: user.student_id || '', phone: user.phone || '' })
  const [pw, setPw] = useState({ current_password: '', new_password: '', confirm: '' })
  const [saving, setSaving] = useState(false)
  const [changing, setChanging] = useState(false)
  const [errors, setErrors] = useState({})

  const saveProfile = async (e) => {
    e.preventDefault()
    if (form.name.trim().length < 2) { setErrors({ name: 'Enter your full name.' }); return }
    setErrors({})
    setSaving(true)
    try {
      setUser(await api.patch('/auth/me', { name: form.name.trim(), student_id: form.student_id, phone: form.phone }))
      toast.success('Profile updated.')
    } catch (err) { toast.error(err.message) } finally { setSaving(false) }
  }

  const changePassword = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!pw.current_password) errs.current = 'Enter your current password.'
    if (pw.new_password.length < 8 || !/[A-Za-z]/.test(pw.new_password) || !/\d/.test(pw.new_password)) errs.next = 'Use 8+ characters with a letter and a number.'
    if (pw.new_password !== pw.confirm) errs.confirm = 'Passwords do not match.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setChanging(true)
    try {
      await api.post('/auth/change-password', { current_password: pw.current_password, new_password: pw.new_password })
      toast.success('Password changed.')
      setPw({ current_password: '', new_password: '', confirm: '' })
    } catch (err) { toast.error(err.message) } finally { setChanging(false) }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <PageHeader title="Your profile" subtitle={`${user.email} · ${user.role}${user.assigned_service_name ? ` · ${user.assigned_service_name}` : ''}`} />
      <div className="grid gap-6 md:grid-cols-2">
        <form onSubmit={saveProfile} noValidate className="glass space-y-4 p-5">
          <h2 className="font-bold">Details</h2>
          <div><label className="label">Full name</label><input className={`input ${errors.name ? 'input-error' : ''}`} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />{errors.name && <p className="field-error">{errors.name}</p>}</div>
          <div><label className="label">Email</label><input className="input" value={user.email} disabled /></div>
          {user.role === 'student' && <div><label className="label">Student ID</label><input className="input" value={form.student_id} onChange={(e) => setForm({ ...form, student_id: e.target.value })} /></div>}
          <div><label className="label">Phone</label><input className="input" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <button className="btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save changes'}</button>
        </form>
        <form onSubmit={changePassword} noValidate className="glass space-y-4 p-5">
          <h2 className="font-bold">Change password</h2>
          <div><label className="label">Current password</label><input className={`input ${errors.current ? 'input-error' : ''}`} type="password" autoComplete="current-password" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} />{errors.current && <p className="field-error">{errors.current}</p>}</div>
          <div><label className="label">New password</label><input className={`input ${errors.next ? 'input-error' : ''}`} type="password" autoComplete="new-password" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} />{errors.next && <p className="field-error">{errors.next}</p>}</div>
          <div><label className="label">Confirm new password</label><input className={`input ${errors.confirm ? 'input-error' : ''}`} type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />{errors.confirm && <p className="field-error">{errors.confirm}</p>}</div>
          <button className="btn-ghost" disabled={changing}>{changing ? 'Updating...' : 'Update password'}</button>
        </form>
      </div>
    </div>
  )
}
