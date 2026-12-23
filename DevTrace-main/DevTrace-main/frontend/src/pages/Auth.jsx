import { Link } from 'react-router-dom'
import { useState } from 'react'
import {
  ArrowRight,
  Globe,
  Braces,
  Database,
  Layers3,
  Cpu,
  Box,
  GitFork,
  Waypoints,
} from 'lucide-react'
import { Brand, Password, ErrorBox } from '../components/common/UI'
import { api } from '../services/api'
export function Diagram() {
  return (
    <svg viewBox="0 0 560 255" aria-hidden="true" className="diagram">
      <defs>
        <pattern id="grid" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1" fill="#89b6ef" opacity=".29" />
        </pattern>
        <linearGradient id="path">
          <stop stopColor="#4394ff" />
          <stop offset="1" stopColor="#8c88ff" />
        </linearGradient>
      </defs>
      <rect width="560" height="255" fill="url(#grid)" />
      <g fill="none" strokeWidth="2" stroke="#38527e">
        <path d="M0 133H65 M65 133H112Q130 133 130 115V70Q130 52 148 52H205 M205 52H360Q378 52 378 70V115Q378 133 396 133H560 M205 205H394Q412 205 412 187V151Q412 133 430 133 M278 133H242Q225 133 225 150V205H205 M0 205H205 M325 133H361Q378 133 378 151V189Q378 205 394 205H560 M459 133V52H560" />
        <path
          stroke="url(#path)"
          strokeWidth="3"
          d="M65 133H156Q175 133 175 152V187Q175 205 193 205H205 M205 205H257Q276 205 276 186V152Q276 133 295 133H325 M325 133H360Q378 133 378 115V70Q378 52 396 52H459"
        />
      </g>
      {[
        [65, 133, Globe, 1],
        [205, 52, Box],
        [205, 205, Braces, 1],
        [325, 133, Waypoints, 2],
        [459, 52, Database, 1],
        [459, 133, Cpu],
        [459, 205, Layers3],
      ].map(([x, y, Icon, active], i) => (
        <g transform={'translate(' + x + ' ' + y + ')'} key={i}>
          {active && (
            <rect x="-32" y="-32" width="64" height="64" rx="17" fill="#2873ff" opacity=".14" />
          )}
          <rect
            x="-24"
            y="-24"
            width="48"
            height="48"
            rx="12"
            fill={active === 2 ? '#326ff0' : active ? '#192f57' : '#111f35'}
            stroke={active ? '#679eff' : '#395378'}
          />
          <Icon x="-12" y="-12" color={active ? 'white' : '#819cc1'} />
        </g>
      ))}
      <g fill="#afd6ff">
        <circle cx="129" cy="133" r="3.5" />
        <circle cx="276" cy="171" r="3.5" />
        <circle cx="378" cy="92" r="3.5" />
      </g>
    </svg>
  )
}
export default function Auth({ register, onLogin }) {
  const [busy, set] = useState(false),
    [error, fail] = useState()
  async function submit(e) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    set(true)
    fail(null)
    try {
      onLogin(await api('/auth/' + (register ? 'register' : 'login'), 'post', data))
    } catch (err) {
      fail(err)
    } finally {
      set(false)
    }
  }
  return (
    <main className="auth">
      <aside>
        <Brand />
        <div className="pitch">
          <h1>
            Understand dependencies.
            <br />
            Predict impact.
            <br />
            <span>Prevent failures.</span>
          </h1>
          <Diagram />
        </div>
        <div className="eyebrow">
          <GitFork /> Software dependency mapping
        </div>
      </aside>
      <section>
        <form onSubmit={submit} className="stack">
          <div className="mobileBrand">
            <Brand />
          </div>
          <div>
            <h1>{register ? 'Create your account' : 'Welcome back'}</h1>
            <p>
              {register
                ? 'Start mapping your software dependencies.'
                : 'Sign in to your DevTrace workspace.'}
            </p>
          </div>
          {error && <ErrorBox error={error} />}
          {register && (
            <label>
              Full name
              <input required name="name" maxLength="80" placeholder="Your name" autoComplete="name" />
            </label>
          )}
          <label>
            Email address
            <input
              required
              type="email"
              name="email"
              maxLength="254"
              placeholder="you@company.com"
              autoComplete="email"
            />
          </label>
          <Password current={!register} />
          <button className="primary" disabled={busy}>
            {register ? 'Create account' : 'Sign in'}
            <ArrowRight />
          </button>
          <p className="text-center">
            {register ? 'Already have an account?' : 'New to DevTrace?'}{' '}
            <Link to={register ? '/login' : '/register'}>
              {register ? 'Sign in' : 'Create account'}
            </Link>
          </p>
        </form>
      </section>
    </main>
  )
}
