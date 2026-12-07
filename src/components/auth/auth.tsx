'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Activity, ArrowLeft, ArrowRight, CircleCheck, Eye, EyeOff, Factory, LockKeyhole, Mail, Radio, X } from 'lucide-react'
import { z } from 'zod'
import { CodeInput } from './code-input'
import { Badge, Brand, ErrorState, Loading, ThemeToggle } from '@/components/ui/primitives'
import { queries } from '@/hooks/use-plant'
import { ApiError, errorMessage } from '@/lib/errors'
import { challengeSchema, forgotSchema, loginSchema, passwordRules, resetSchema, signupSchema, verifiedSchema, verifySchema } from '@/lib/schemas'
import { isDemo, services } from '@/lib/services'
import { demoCredentials } from '@/lib/services/mock/auth'
import { read, write } from '@/lib/services/mock/storage'
import { useUi } from '@/store/ui'
import type { AuthSession } from '@/types'

const steps = ['login', 'signup', 'forgot-password', 'verify-code', 'reset-password', 'verify-email'] as const
export type AuthStep = typeof steps[number]
export const authStepSchema = z.enum(steps)
const flowKey = 'aiops:access-flow'
const flowSchema = z.object({ email: z.string(), challenge: challengeSchema.optional(), verified: verifiedSchema.optional() })
type Flow = z.infer<typeof flowSchema>
const blanks = { email: '', password: '', name: '', confirm: '', remember: false, terms: false, code: '' }
const requiredByStep = {
  login: loginSchema, signup: signupSchema, 'forgot-password': forgotSchema,
  'verify-code': verifySchema, 'verify-email': verifySchema, 'reset-password': resetSchema,
}
const details: Record<AuthStep, { title: string; description: string; submit: string }> = {
  login: { title: 'Sign in', description: 'Use your owner account to access the operations dashboard.', submit: 'Sign in' },
  signup: { title: 'Create owner account', description: 'Set up the owner account for this workspace.', submit: 'Create account' },
  'forgot-password': { title: 'Forgot password', description: 'Enter your email to request a six-digit verification code.', submit: 'Send verification code' },
  'verify-code': { title: 'Verify your code', description: 'If an account exists, a code has been sent.', submit: 'Verify code' },
  'verify-email': { title: 'Verify your email', description: 'Enter the six-digit code sent to your email.', submit: 'Verify email' },
  'reset-password': { title: 'Reset password', description: 'Choose a new password for your owner account.', submit: 'Reset password' },
}
function nextDestination(next: string) {
  return /^\/dashboard(?:\/|\?|$)/.test(next) && !next.includes('\\') ? next : '/dashboard'
}

export function PasswordRules({ value }: { value: string }) {
  const score = passwordRules.filter((rule) => rule.test(value)).length
  return <div className="password-rules"><div className="strength-meter" aria-label={score + ' of 3 password rules met'} role="meter" aria-valuemin={0} aria-valuemax={3} aria-valuenow={score}>{passwordRules.map((rule, i) => <span key={rule.label} className={i < score ? 'filled' : ''}/>)}</div>
    <ul>{passwordRules.map((rule) => <li key={rule.label} className={rule.test(value) ? 'met' : ''}><CircleCheck size={13} aria-hidden="true"/><span>{rule.label}</span><span className="sr-only">{rule.test(value) ? ' met' : ' required'}</span></li>)}</ul>
  </div>
}

export function AuthFrame({ children }: { children: ReactNode }) {
  return <div className="auth-frame"><header><Brand/><ThemeToggle/></header><main id="main" className="auth-grid">
    <aside className="auth-aside"><div className="hero-kicker"><Radio size={15}/> Unified plant operations</div><div className="auth-aside-copy"><Factory size={41} strokeWidth={1.4}/><h2>Stay close to the factory floor.</h2><p>Follow live telemetry, diagnose incidents, and plan maintenance from the same workspace.</p></div><p className="auth-aside-footer"><Activity size={16}/> UnifiedAIOps</p></aside>
    <section className="auth-stage">{children}</section>
  </main></div>
}

export function AuthPage({ step, next, reason }: { step: AuthStep; next: string; reason: string }) {
  const router = useRouter()
  const session = useQuery(queries.session)
  useEffect(() => {
    if (session.data) router.replace(nextDestination(next))
  }, [next, router, session.data])
  return <AuthFrame>{session.isPending || session.data ? <Loading label="Checking session"/> : session.isError ? <ErrorState error={session.error} retry={() => void session.refetch()}/> : <AuthForm key={step} step={step} next={next} reason={reason}/>}</AuthFrame>
}

function AuthForm({ step, next, reason }: { step: AuthStep; next: string; reason: string }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const notify = useUi((state) => state.notify)
  const [flow, setFlow] = useState<Flow>(() => read(flowKey, flowSchema, 'sessionStorage') ?? { email: '' })
  const [now, setNow] = useState(() => Date.now())
  const [show, setShow] = useState(false)
  const [hint, setHint] = useState(isDemo && process.env.NEXT_PUBLIC_SHOW_DEMO_HINT !== 'false')
  const [sending, setSending] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const verify = step === 'verify-code' || step === 'verify-email'
  const passwordField = step === 'login' || step === 'signup' || step === 'reset-password'
  const newPassword = step === 'signup' || step === 'reset-password'
  const schema = z.object({ email: z.string(), password: z.string(), name: z.string(), confirm: z.string(), remember: z.boolean(), terms: z.boolean(), code: z.string() }).superRefine((values, context) => {
    const parsed = requiredByStep[step].safeParse(values)
    if (!parsed.success) for (const issue of parsed.error.issues) context.addIssue({ code: 'custom', path: issue.path, message: issue.message })
  })
  const { register, handleSubmit, watch, setError: setFieldError, setFocus, resetField, setValue, control, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema), defaultValues: { ...blanks, email: flow.email },
  })
  const seconds = flow.challenge ? Math.max(0, Math.ceil((Date.parse(flow.challenge.expires_at) - now) / 1000)) : 0
  const cooldown = flow.challenge ? Math.max(0, Math.ceil((Date.parse(flow.challenge.resend_at) - now) / 1000)) : 0
  const purpose = step === 'verify-email' ? 'signup' : 'reset'
  const code = verify && isDemo ? services.auth.mailbox(flow.email, purpose) : null

  useEffect(() => {
    if (!verify) return
    const ticker = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(ticker)
  }, [verify])
  useEffect(() => {
    if (!success) return
    const timer = setTimeout(() => {
      notify('Password updated. Sign in with your new password.')
      router.replace('/auth/login')
    }, 1100)
    return () => clearTimeout(timer)
  }, [notify, router, success])

  function setAccessFlow(value: Flow) { write(flowKey, value, 'sessionStorage'); setFlow(value) }
  function signedIn(session: AuthSession) {
    sessionStorage.removeItem(flowKey)
    queryClient.setQueryData(queries.session.queryKey, session)
    router.replace(nextDestination(next))
  }
  function report(error: unknown) {
    setError(error)
    notify(errorMessage(error), 'critical')
    if (error instanceof ApiError && error.fields) {
      const keys = Object.keys(blanks) as (keyof typeof blanks)[]
      const bad = keys.filter((key) => error.fields?.[key])
      bad.forEach((key) => setFieldError(key, { message: error.fields?.[key] }))
      if (bad[0]) setFocus(bad[0])
    }
  }
  async function submit(values: typeof blanks) {
    setError(null)
    try {
      switch (step) {
        case 'login': signedIn(await services.auth.login(values)); break
        case 'signup': {
          const result = await services.auth.signup(values)
          if ('session' in result) signedIn(result.session)
          else { setAccessFlow({ email: result.email, challenge: result.challenge }); router.push('/auth/verify-email') }
          break
        }
        case 'forgot-password': {
          const email = values.email.trim().toLowerCase()
          const challenge = await services.auth.forgot(email)
          setAccessFlow({ email, challenge })
          router.push('/auth/verify-code')
          break
        }
        case 'verify-code': {
          const verified = await services.auth.verify(values)
          setAccessFlow({ ...flow, verified })
          router.push('/auth/reset-password')
          break
        }
        case 'verify-email': signedIn(await services.auth.verifyEmail(values)); break
        case 'reset-password': {
          if (!flow.verified) throw new ApiError('RESET_EXPIRED')
          await services.auth.reset(flow.verified.token, values)
          setAccessFlow({ email: flow.email })
          setSuccess(true)
          break
        }
      }
    } catch (error) { report(error) }
  }
  async function resend() {
    setSending(true)
    setError(null)
    try {
      const challenge = purpose === 'signup' ? await services.auth.resendVerification(flow.email) : await services.auth.forgot(flow.email)
      setAccessFlow({ email: flow.email, challenge })
      setNow(Date.now())
      resetField('code')
      notify(purpose === 'reset' ? 'If an account exists, a code has been sent.' : 'A new verification code has been sent.', 'info')
    } catch (error) { report(error) }
    finally { setSending(false) }
  }

  const { title, description, submit: submitLabel } = details[step]
  if (success) return <div className="auth-card"><div className="auth-symbol"><CircleCheck size={23}/></div><h1>Password updated</h1><p>Returning to sign in.</p><Link href="/auth/login" className="button primary">Sign in <ArrowRight size={18}/></Link></div>
  if ((verify && !flow.email) || (step === 'reset-password' && !flow.verified)) {
    return <div className="auth-card"><h1>{title}</h1><ErrorState error={new ApiError('RESET_EXPIRED')}/><Link className="button primary" href="/auth/forgot-password">Request a code</Link></div>
  }
  return <div className="auth-card">
    <Link className="back-link" href={step === 'login' ? '/' : '/auth/login'}><ArrowLeft size={15}/> {step === 'login' ? 'Back to home' : 'Back to sign in'}</Link>
    <div className="auth-symbol">{verify || step === 'forgot-password' ? <Mail size={23}/> : <LockKeyhole size={23}/>}</div>
    <h1>{title}</h1><p>{description}</p>
    {step === 'login' && reason === 'expired' && <div className="notice" role="status">Your session ended. Sign in to continue.</div>}
    {hint && step === 'login' && <div className="demo-hint"><div><strong>Demo credentials</strong><code>{demoCredentials.email} · {demoCredentials.password}</code><button className="text-action" type="button" onClick={() => { setValue('email', demoCredentials.email); setValue('password', demoCredentials.password) }}>Use demo credentials</button></div><button type="button" className="icon-button" aria-label="Dismiss demo credentials" onClick={() => setHint(false)}><X size={16}/></button></div>}
    {error !== null && <ErrorState error={error}/>}
    <form className="form-stack" onSubmit={handleSubmit(submit)} noValidate>
      {step === 'signup' && <div className="field"><label htmlFor="name">Full name</label><input id="name" autoComplete="name" aria-invalid={!!errors.name} aria-describedby={errors.name ? 'name-error' : undefined} {...register('name')}/>{errors.name && <small className="field-error" id="name-error">{errors.name.message}</small>}</div>}
      {(step === 'login' || step === 'signup' || step === 'forgot-password') && <div className="field"><label htmlFor="email">Email address</label><input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} aria-describedby={errors.email ? 'email-error' : undefined} placeholder="owner@example.com" {...register('email')}/>{errors.email && <small className="field-error" id="email-error">{errors.email.message}</small>}</div>}
      {passwordField && <div className="field"><label htmlFor="password">{step === 'reset-password' ? 'New password' : 'Password'}</label><div className="input-action"><input id="password" type={show ? 'text' : 'password'} autoComplete={newPassword ? 'new-password' : 'current-password'} aria-invalid={!!errors.password} aria-describedby={errors.password ? 'password-error' : undefined} {...register('password')}/><button type="button" className="icon-button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={16}/> : <Eye size={16}/>}</button></div>{errors.password && <small className="field-error" id="password-error">{errors.password.message}</small>}{newPassword && <PasswordRules value={watch('password')}/>}</div>}
      {newPassword && <div className="field"><label htmlFor="confirm">Confirm password</label><input id="confirm" type={show ? 'text' : 'password'} autoComplete="new-password" aria-invalid={!!errors.confirm} aria-describedby={errors.confirm ? 'confirm-error' : undefined} {...register('confirm')}/>{errors.confirm && <small className="field-error" id="confirm-error">{errors.confirm.message}</small>}</div>}
      {step === 'login' && <div className="form-inline"><label className="checkbox"><input type="checkbox" {...register('remember')}/> Remember me</label><Link href="/auth/forgot-password" onClick={() => setAccessFlow({ email: watch('email') })}>Forgot password?</Link></div>}
      {step === 'signup' && <div><label className="checkbox"><input type="checkbox" aria-invalid={!!errors.terms} aria-describedby={errors.terms ? 'terms-error' : undefined} {...register('terms')}/> I accept the terms of use for this demo workspace.</label>{errors.terms && <small className="field-error" id="terms-error">{errors.terms.message}</small>}</div>}
      {verify && <><span className="verify-email">{flow.email}</span><Controller control={control} name="code" render={({ field }) => <CodeInput value={field.value} onChange={field.onChange} onBlur={field.onBlur} firstRef={field.ref} invalid={!!errors.code}/>}/>{errors.code && <small className="field-error" id="code-error">{errors.code.message}</small>}
        <div className="form-inline"><span className="countdown">{seconds ? 'Expires in ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') : 'Code expired'}</span><button className="text-action" type="button" disabled={!!cooldown || sending || isSubmitting} onClick={() => void resend()}>{cooldown ? 'Resend in ' + cooldown + 's' : 'Resend code'}</button></div>
        {code && <div className="demo-hint"><div><strong>Dev mailbox</strong><code aria-label="Demo verification code">{code}</code></div><Badge tone="info">Demo only</Badge></div>}
      </>}
      <button className="button primary auth-submit" disabled={isSubmitting || sending} type="submit">{isSubmitting ? 'Working…' : submitLabel}<ArrowRight size={17}/></button>
    </form>
    {step === 'login' && <p className="auth-bottom">New owner? <Link href="/auth/signup">Create an account</Link></p>}
    {step === 'signup' && <p className="auth-bottom">Already have access? <Link href="/auth/login">Sign in</Link></p>}
  </div>
}

