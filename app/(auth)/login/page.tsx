'use client'

import { Suspense, useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import { createClientComponentClient } from '@/lib/supabase'
import { apiFetch } from '@/lib/apiClient'
import { Eye, EyeOff, X, ArrowRight, LogIn, ShieldCheck } from 'lucide-react'
import RoleToggle, { type AuthRole } from '@/components/auth/RoleToggle'
import { useClientKind } from '@/lib/useClientKind'
import { runPostSignIn } from '@/lib/auth/login-flow'

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createClientComponentClient()

  const [selectedRole, setRole] = useState<AuthRole>(() => {
    const r = searchParams.get('role')
    const dest = searchParams.get('redirectTo')
    if (r === 'admin' || dest?.startsWith('/superadmin')) return 'admin'
    if (r === 'employer' || dest?.startsWith('/employer')) return 'employer'
    return 'student'
  })
  // The desktop app is student-only: there is no role choice, so the selected tab is always 'student'.
  // This is presentation only; the account's role is still decided from the signed-in account below.
  const desktop = useClientKind() === 'desktop'
  const role: AuthRole = desktop ? 'student' : selectedRole
  const isEmployer = role === 'employer'
  const isAdmin = role === 'admin'
  const [email, setEmail] = useState(() => {
    try { return typeof window !== 'undefined' ? (localStorage.getItem('uk_acct_email') ?? '') : '' } catch { return '' }
  })
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  // Clear error when user types
  useEffect(() => { if (error) setError('') }, [email, password]) // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password })

      if (signInError) { setError(signInError.message); return }

      // Everything after sign-in is one decision in lib/auth/login-flow.ts. On desktop the server's
      // eligibility answer is final (no admin routing, metadata classification, or global sign-out);
      // the website keeps its existing admin check, role tabs and mismatch handling.
      const outcome = await runPostSignIn(
        {
          desktop,
          selectedRole: role,
          requestedRedirect: searchParams.get('redirectTo'),
          accessToken: data.session?.access_token,
          appMetadataRole: () => data.user?.app_metadata?.role,
          userMetadataRole: () => data.user?.user_metadata?.role,
        },
        {
          async checkAdmin(accessToken) {
            const adminCheck = await fetch('/api/superadmin/check', {
              cache: 'no-store',
              headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
            })
            if (!adminCheck.ok) return false
            const adminJson = await adminCheck.json().catch(() => ({}))
            return Boolean(adminJson.isAdmin)
          },
          async probeLegacyEmployer() {
            const legacy = await fetch('/api/employer', { cache: 'no-store' })
            return legacy.ok
          },
          async provisionEmployer() {
            const setup = await fetch('/api/employer/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
            if (!setup.ok) console.warn('Employer account setup failed', await setup.text())
          },
          async registerSession(accessToken) {
            // Register this active session immediately with IP & Geo tracking
            let sessId: string | undefined = undefined
            if (accessToken) {
              try {
                const part = accessToken.split('.')[1]
                if (part) {
                  const payload = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')))
                  sessId = (payload.session_id as string) ?? (payload.sub as string) ?? undefined
                }
              } catch {
                // ignore
              }
            }
            await apiFetch('/api/session/register', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ platform: 'web', sessionId: sessId }),
            })
          },
          signOutGlobal: () => supabase.auth.signOut(),
          signOutLocal: () => supabase.auth.signOut({ scope: 'local' }),
        },
      )
      if (outcome.kind === 'rejected') { setError(outcome.message); return }

      try { localStorage.setItem('uk_acct_email', email) } catch { /* ignore */ }
      setSuccess(true)
      const redirectTo = outcome.redirectTo
      setTimeout(() => { router.push(redirectTo); router.refresh() }, 600)
    } catch {
      setError('An unexpected error occurred. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%', padding: '12px 16px',
    background: '#f8f9fa',
    border: '1px solid rgba(0,0,0,0.1)',
    borderRadius: 12, color: '#1a1a1a', outline: 'none',
    transition: 'border-color 0.2s, box-shadow 0.2s',
    fontFamily: 'Montserrat, system-ui, sans-serif', boxSizing: 'border-box',
    fontSize: 14,
  }
  const labelStyle: React.CSSProperties = {
    display: 'block', fontWeight: 600, color: '#4a4a4a',
    letterSpacing: '0.04em', marginBottom: 8, fontSize: 12, textTransform: 'uppercase',
  }

  return (
    <>
      {!desktop && <RoleToggle value={role} onChange={(next) => { setRole(next); setError('') }} />}

      <div className="auth-heading" style={{ marginBottom: 28, textAlign: 'center' }}>
        <h1 className="auth-title" style={{ fontWeight: 800, color: '#1A365D', letterSpacing: '-0.02em', margin: '0 0 6px 0', fontSize: 22 }}>
          {isAdmin ? 'Superadmin sign in' : isEmployer ? 'Employer sign in' : 'Welcome back'}
        </h1>
        <p className="auth-subtitle" style={{ color: '#6b6b6b', lineHeight: 1.5, fontSize: 14, margin: 0 }}>
          {isAdmin
            ? 'Unified system monitoring & governance'
            : isEmployer
            ? 'Manage your team and track their progress'
            : 'Continue your UK accounting journey'}
        </p>
      </div>

      <form className="auth-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div>
          <label className="auth-label" htmlFor="login-email" style={labelStyle}>{isAdmin ? 'Admin email' : isEmployer ? 'Work email' : 'Email address'}</label>
          <input
            id="login-email" className="auth-input"
            type="email" value={email} onChange={e => setEmail(e.target.value)}
            required autoComplete="email" placeholder={isAdmin ? 'admin@ukaccounting.ac.uk' : isEmployer ? 'you@company.com' : 'you@example.com'} style={inputStyle}
            onFocus={e => { e.currentTarget.style.borderColor = '#1A365D'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(26,54,93,0.1)' }}
            onBlur={e => { e.currentTarget.style.borderColor = 'rgba(0,0,0,0.1)'; e.currentTarget.style.boxShadow = 'none' }}
          />
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <label className="auth-label" htmlFor="login-password" style={{ ...labelStyle, marginBottom: 0 }}>Password</label>
            <Link href="/reset-password" className="auth-link" style={{ color: '#BA923A', fontSize: 12, textDecoration: 'none', fontWeight: 600 }}>
              Forgot password?
            </Link>
          </div>
          <div style={{ position: 'relative' }}>
            <input
              id="login-password" className="auth-input"
              type={showPassword ? 'text' : 'password'} value={password}
              onChange={e => setPassword(e.target.value)} required autoComplete="current-password"
              placeholder="••••••••" style={{ ...inputStyle, paddingRight: 44 }}
              onFocus={e => { e.currentTarget.style.borderColor = '#1A365D'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(26,54,93,0.1)' }}
              onBlur={e => { e.currentTarget.style.borderColor = 'rgba(0,0,0,0.1)'; e.currentTarget.style.boxShadow = 'none' }}
            />
            <button type="button" className="auth-eye" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}
              style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#a0aab2', padding: 0, display: 'flex', alignItems: 'center', transition: 'color 0.2s' }}
              onMouseEnter={e => (e.currentTarget.style.color = '#1A365D')}
              onMouseLeave={e => (e.currentTarget.style.color = '#a0aab2')}>
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        {searchParams.get('reason') === 'signed_in_elsewhere' && !error && (
          <div
            className="auth-notice" role="status"
            style={{
              background: '#fffbeb',
              border: '1px solid #fde68a',
              borderRadius: 10,
              padding: '12px 16px',
              color: '#92400e',
              lineHeight: 1.5,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 13,
            }}
          >
            <span>Your session was ended because your account was logged into from another device.</span>
          </div>
        )}

        <AnimatePresence>
          {error && (
            <motion.div className="auth-error" role="alert" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: '12px 16px', color: '#b91c1c', lineHeight: 1.5, display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
              <X size={14} style={{ flexShrink: 0 }} />
              {error}
            </motion.div>
          )}
        </AnimatePresence>

        <motion.button type="submit" className="auth-submit" disabled={loading || success}
          whileHover={!loading && !success ? { scale: 1.02 } : {}}
          whileTap={!loading && !success ? { scale: 0.98 } : {}}
          style={{ width: '100%', padding: '14px 24px', borderRadius: 12, border: 'none', background: success ? '#15803d' : '#1A365D', color: '#fff', fontWeight: 700, cursor: loading || success ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, fontSize: 15, transition: 'all 0.2s', opacity: loading ? 0.7 : 1 }}>
          {success ? (
            <><ArrowRight size={16} /> Taking you in…</>
          ) : loading ? (
            <>Signing in…</>
          ) : (
            <><LogIn size={16} /> Sign in</>
          )}
        </motion.button>
      </form>

      {!isAdmin && (
        <>
          <div className="auth-divider" style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '24px 0' }}>
            <div style={{ flex: 1, height: 1, background: 'rgba(0,0,0,0.06)' }} />
            <span style={{ color: '#a0aab2', letterSpacing: '0.1em', fontSize: 10, fontWeight: 600 }}>NEW HERE?</span>
            <div style={{ flex: 1, height: 1, background: 'rgba(0,0,0,0.06)' }} />
          </div>

          <p className="auth-switch" style={{ textAlign: 'center', color: '#6b6b6b', fontSize: 14, margin: 0 }}>
            Don't have an account?{' '}
            <Link href={isEmployer ? '/register?role=employer' : '/register'} className="auth-link" style={{ color: '#BA923A', fontWeight: 700, textDecoration: 'none' }}>
              {isEmployer ? 'Register your company →' : 'Enrol today →'}
            </Link>
          </p>
        </>
      )}

      {isAdmin && (
        <p style={{ textAlign: 'center', color: '#94a3b8', fontSize: 12, margin: '20px 0 0 0' }}>
          Restricted access. Superadmin accounts are provisioned by system administrators.
        </p>
      )}
    </>
  )
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  )
}
