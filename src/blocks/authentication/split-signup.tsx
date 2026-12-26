'use client'
import { useState, type FormEvent } from 'react'
import { useAsyncAction } from '../../hooks/use-timers'
import { kit, Mark, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Input } from '../../components/inputs/input/input'
import { PasswordStrength } from '../../components/inputs/password-strength/password-strength'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'

/** Account creation beside a proof panel, with providers and a strength meter. */
export function SplitSignup({ providers = ['Google', 'GitHub'], onProvider }: { providers?: string[]; onProvider?: (p: string) => void }) {
  const [form, setForm] = useState({ email: '', password: '', agree: false })
  const [via, setVia] = useState('')
  const action = useAsyncAction()
  const ready = /^\S+@\S+\.\S+$/.test(form.email) && form.password.length >= 8 && form.agree
  return (
    <div className={kit.split}>
      <form className={kit.panel} onSubmit={(e: FormEvent) => { e.preventDefault(); if (ready) void action.run() }}>
        <h3 className={kit.title}>Create your account</h3>
        <Row wrap>{providers.map((p) => <Button key={p} variant="secondary" onClick={() => { setVia(p); onProvider?.(p) }}>Continue with {p}</Button>)}</Row>
        {via && <p role="status" className={kit.muted}>Redirecting to {via} (demo)</p>}
        <Input label="Work email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <PasswordStrength label="Password" value={form.password} onValueChange={(password) => setForm((f) => ({ ...f, password }))} />
        <Checkbox label="I accept the terms" checked={form.agree} onCheckedChange={(v) => setForm({ ...form, agree: v === true })} />
        <Button type="submit" disabled={!ready} loading={action.state === 'pending'}>Create account</Button>
        {action.state === 'done' && <Row><Mark /><span role="status">Account created</span></Row>}
      </form>
      <blockquote className={kit.panel} style={{ margin: 0, justifyContent: 'center', background: 'var(--arc-gradient-soft)' }}>
        <p className={kit.title}>“We replaced three tools in the first week.”</p>
        <footer className={kit.muted}>Sample customer, operations lead</footer>
      </blockquote>
    </div>
  )
}
