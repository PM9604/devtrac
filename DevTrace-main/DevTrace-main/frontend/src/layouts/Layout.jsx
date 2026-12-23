import { useEffect, useState, useRef } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  FolderKanban,
  Boxes,
  Workflow,
  ScanSearch,
  FlaskConical,
  TriangleAlert,
  ChartNoAxesCombined,
  History,
  Settings,
  LogOut,
  RefreshCw,
  Bell,
  Sun,
  Moon,
  PanelLeft,
  Menu,
  ChevronRight,
  ChevronsUpDown,
  Folder,
  ChevronDown,
  CheckCheck,
} from 'lucide-react'
import { useData } from '../hooks/useData'
import { Brand, ErrorBox, Pager } from '../components/common/UI'
import { useSpace } from '../context/Workspace'
import { api, action } from '../services/api'
import { when } from '../utils/format'
const groups = [
  [
    'Workspace',
    ['', 'Overview', LayoutDashboard],
    ['projects', 'Projects', FolderKanban],
    ['services', 'Services', Boxes],
  ],
  [
    'Dependencies',
    ['map', 'Dependency map', Workflow],
    ['impact', 'Impact analysis', ScanSearch],
    ['simulation', 'Failure simulator', FlaskConical],
  ],
  [
    'Operations',
    ['incidents', 'Incidents', TriangleAlert],
    ['analytics', 'Analytics', ChartNoAxesCombined],
    ['activity', 'Activity', History],
  ],
]
function Notices() {
  const { notices: recent, refresh, projectId, tick } = useSpace()
  const [page, setPage] = useState(1)
  const older = useData(
    page > 1 ? '/notifications?' + new URLSearchParams({ projectId, limit: 8, page }) : null,
    tick
  )
  const notices = page === 1 ? recent : older
  async function mark(item) {
    if (
      await action(() =>
        item
          ? api('/notifications/' + item._id + '/read', 'patch')
          : api('/notifications/read-all', 'patch', { projectId })
      )
    )
      refresh()
  }
  return (
    <div className="popover notices">
      <header>
        <h2>Notifications</h2>
        {notices.data?.unread > 0 && (
          <button className="link" onClick={() => mark()}>
            <CheckCheck />
            Read all
          </button>
        )}
      </header>
      {notices.error ? (
        <ErrorBox error={notices.error} />
      ) : notices.data?.items.length ? (
        notices.data.items.map((n) => (
          <button key={n._id} disabled={n.isRead} onClick={() => mark(n)}>
            <b>{n.title}</b>
            <p>{n.message}</p>
            <small>{when(n.createdAt)}</small>
          </button>
        ))
      ) : (
        <p>No recent notifications.</p>
      )}
      {notices.data && <Pager data={notices.data} onChange={setPage} />}
    </div>
  )
}
export default function Layout({ children }) {
  const { user, logout, settings, projectId, projects, refresh, switchTo, notices, tick } = useSpace()
  const [compact, collapse] = useState(false),
    [open, show] = useState(false),
    [menu, setMenu] = useState('')
  const { pathname } = useLocation()
  const header = useRef()
  const current =
    groups.flatMap((g) => g.slice(1)).find(([key]) => key === pathname.split('/')[1])?.[1] || 'Settings'
  useEffect(() => {
    show(false)
    setMenu('')
    window.scrollTo(0, 0)
    document.title = current + ' · DevTrace'
  }, [pathname, current, projectId])
  useEffect(() => {
    const key = (e) => {
      if (e.key === 'Escape') {
        setMenu('')
        show(false)
      }
    }
    const click = (e) => {
      if (!header.current?.contains(e.target)) setMenu('')
    }
    document.addEventListener('keydown', key)
    document.addEventListener('pointerdown', click)
    return () => {
      document.removeEventListener('keydown', key)
      document.removeEventListener('pointerdown', click)
    }
  }, [])
  const avatar = <span className="avatar">{user.name.slice(0, 2).toUpperCase()}</span>
  const dark = user.preferences.theme === 'dark'
  return (
    <div className={'shell ' + (compact ? 'compact ' : '') + (open ? 'open' : '')}>
      {open && <button aria-label="Close navigation" className="scrim" onClick={() => show(false)} />}
      <aside className="sidebar">
        <Brand />
        <nav onClick={() => show(false)}>
          {groups.map(([group, ...items]) => (
            <div key={group}>
              <h3>{group}</h3>
              {items.map(([path, label, Icon]) => (
                <NavLink key={path} end={!path} title={label} to={'/' + path}>
                  <Icon />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="foot">
          <NavLink to="/settings" title="Settings">
            <Settings />
            <span>Settings</span>
          </NavLink>
          <button className="plain" title="Log out" onClick={logout}>
            <LogOut />
            <span>Log out</span>
          </button>
        </div>
        <Link to="/settings" className="profile">
          {avatar}
          <span>
            <b>{user.name}</b>
            <small>{user.email}</small>
          </span>
        </Link>
      </aside>
      <div className="workspace">
        <div className="topbar" ref={header}>
          <button
            className="icon desktop"
            aria-label="Toggle sidebar"
            onClick={() => collapse(!compact)}
          >
            <PanelLeft />
          </button>
          <button className="icon mobile" aria-label="Open navigation" onClick={() => show(true)}>
            <Menu />
          </button>
          <div className="crumb">
            Workspace
            <ChevronRight />
            {current}
          </div>
          <div className="tools">
            {projectId && (
              <label className="switch">
                <Folder />
                <select
                  aria-label="Switch project"
                  value={projectId}
                  onChange={(e) => switchTo(e.target.value)}
                >
                  {projects.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <ChevronsUpDown />
              </label>
            )}
            <button className="icon" aria-label="Refresh" title="Refresh" onClick={refresh}>
              <RefreshCw key={tick} className={tick ? 'spin' : ''} />
            </button>
            <button
              className="icon"
              aria-label="Switch theme"
              title="Switch theme"
              onClick={() => settings({ theme: dark ? 'light' : 'dark' })}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <button
              className="icon relative"
              aria-label="Notifications"
              onClick={() => setMenu(menu === 'alerts' ? '' : 'alerts')}
            >
              <Bell />
              {notices.data?.unread > 0 && <i />}
            </button>
            <button
              className="icon profileButton"
              aria-label="Account menu"
              onClick={() => setMenu(menu === 'account' ? '' : 'account')}
            >
              {avatar}
              <ChevronDown />
            </button>
          </div>
          {menu === 'alerts' && <Notices />}
          {menu === 'account' && (
            <div className="popover">
              <b>{user.name}</b>
              <small>{user.email}</small>
              <Link to="/settings" onClick={() => setMenu('')}>
                <Settings />
                Settings
              </Link>
              <button className="plain" onClick={logout}>
                <LogOut />
                Log out
              </button>
            </div>
          )}
        </div>
        <main className="content">{children}</main>
      </div>
    </div>
  )
}
