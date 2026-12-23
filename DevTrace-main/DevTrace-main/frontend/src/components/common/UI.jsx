import { useState, useRef, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  Eye,
  EyeOff,
  AlertTriangle,
  X,
  ChevronLeft,
  ChevronRight,
  Network,
  Plus,
  Clock3,
} from 'lucide-react'
import { types } from '../../utils/format'
import { useSpace } from '../../context/Workspace'
export function Brand() {
  return (
    <div className="brand">
      <img width="35" height="35" src="/mark.svg" alt="" />
      <strong>DevTrace</strong>
    </div>
  )
}
export function Heading({ title, sub, children }) {
  return (
    <div className="heading">
      <div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      <div className="flex flex-wrap gap-2 items-center">{children}</div>
    </div>
  )
}
export function Card({ title, extra, children, className = '' }) {
  return (
    <section className={'card ' + className}>
      {title && (
        <header>
          <h2>{title}</h2>
          {extra}
        </header>
      )}
      {children}
    </section>
  )
}
export function Badge({ value }) {
  return (
    <span className={'badge ' + value}>
      <i />
      {value}
    </span>
  )
}
export function ServiceName({ service, link = true }) {
  if (!service) return null
  const Icon = types[service.type]
  const content = (
    <>
      <span className={'type ' + service.type}>
        <Icon size={16} />
      </span>
      <span>{service.name}</span>
    </>
  )
  return link ? (
    <Link className="serviceName" to={'/services/' + service._id}>
      {content}
    </Link>
  ) : (
    <span className="serviceName">{content}</span>
  )
}
export function Loading() {
  return (
    <div role="status" aria-label="Loading" className="skeleton">
      <div />
      <div />
      <div />
    </div>
  )
}
export function ErrorBox({ error, retry }) {
  return (
    <div className="error" role="alert">
      <AlertTriangle />
      {error.message}
      {retry && <button onClick={retry}>Reload</button>}
    </div>
  )
}
export function State({ resource, children }) {
  const space = useSpace()
  if (resource.error) return <ErrorBox error={resource.error} retry={space?.refresh} />
  return resource.data ? children(resource.data) : <Loading />
}
export function Empty({ title, detail, action, icon: Icon = Network }) {
  return (
    <div className="empty">
      <div className="emptyIcon">
        <Icon size={26} />
      </div>
      <h2>{title}</h2>
      <p>{detail}</p>
      {action}
    </div>
  )
}
export function AddService() {
  return (
    <Link className="btn primary" to="/services/new">
      <Plus />
      Add service
    </Link>
  )
}
export function NoServices() {
  return (
    <Card>
      <Empty
        title="Start your dependency map"
        detail="Add a service to record its owner, health and relationships."
        action={<AddService />}
      />
    </Card>
  )
}
export function Dialog({ title, close, children }) {
  const ref = useRef()
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog ref={ref} aria-labelledby="dialogTitle" onCancel={close}>
      <header>
        <h2 id="dialogTitle">{title}</h2>
        <button type="button" aria-label="Close" className="icon" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  )
}
export function Confirm({ title, detail, onConfirm, close, label = 'Delete' }) {
  const [busy, set] = useState(false)
  return (
    <Dialog title={title} close={close}>
      <p>{detail}</p>
      <div className="actions">
        <button onClick={close}>Cancel</button>
        <button
          className="danger"
          disabled={busy}
          onClick={async () => {
            set(true)
            await onConfirm()
            set(false)
            close()
          }}
        >
          {label}
        </button>
      </div>
    </Dialog>
  )
}
export function Password({ label = 'Password', current = false, name = 'password' }) {
  const [visible, set] = useState(false)
  return (
    <label>
      {label}
      <span className="password">
        <input
          name={name}
          type={visible ? 'text' : 'password'}
          required
          minLength={current ? 1 : 10}
          maxLength={72}
          pattern={current ? undefined : '(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{10,}'}
          autoComplete={current ? 'current-password' : 'new-password'}
          placeholder={current ? 'Enter your password' : 'Choose a password'}
        />
        <button
          aria-label={visible ? 'Hide password' : 'Show password'}
          type="button"
          className="icon"
          onClick={() => set(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </span>
      {!current && (
        <small>10+ characters with uppercase, lowercase and a number. Up to 72 bytes.</small>
      )}
    </label>
  )
}
export function Select({ options, placeholder, ...props }) {
  return (
    <select {...props}>
      {placeholder && <option value="">{placeholder}</option>}
      {options.map((v) => (
        <option key={v}>{v}</option>
      ))}
    </select>
  )
}
export function Pager({ data, onChange }) {
  const { page, limit, total } = data
  return total > limit ? (
    <div className="pager">
      <span>
        {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total}
      </span>
      <button aria-label="Previous page" disabled={page === 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft />
      </button>
      <button
        aria-label="Next page"
        disabled={page * limit >= total}
        onClick={() => onChange(page + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  ) : null
}
export function Range({ value, set }) {
  return (
    <div className="range">
      <Clock3 />
      <select aria-label="History range" value={value} onChange={(e) => set(e.target.value)}>
        <option value="1h">Last hour</option>
        <option value="24h">Last 24 hours</option>
        <option value="7d">Last 7 days</option>
        <option value="30d">Last 30 days</option>
      </select>
    </div>
  )
}
