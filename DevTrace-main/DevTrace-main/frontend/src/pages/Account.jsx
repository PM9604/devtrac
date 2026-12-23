import { useState } from 'react'
import { LogOut } from 'lucide-react'
import { useSpace } from '../context/Workspace'
import { useData } from '../hooks/useData'
import { api, action } from '../services/api'
import { Card, Heading, State, Range, Pager, Password } from '../components/common/UI'
import { Timeline } from '../components/dashboard/Timeline'
export function Activity() {
  const { project, tick } = useSpace()
  const [page, set] = useState(1),
    [range, change] = useState('7d')
  const resource = useData(
    '/dashboard/activity?' + new URLSearchParams({ projectId: project._id, page, range }),
    tick
  )
  return (
    <>
      <Heading title="Activity" sub={'Recorded changes to ' + project.name}>
        <Range
          value={range}
          set={(r) => {
            change(r)
            set(1)
          }}
        />
      </Heading>
      <Card>
        <State resource={resource}>
          {(data) => (
            <>
              <Timeline items={data.items} />
              <Pager data={data} onChange={set} />
            </>
          )}
        </State>
      </Card>
    </>
  )
}
export function Settings() {
  const { user, projects, settings, logout } = useSpace()
  const [busy, set] = useState(false)
  async function password(e) {
    e.preventDefault()
    const form = e.currentTarget
    set(true)
    if (
      await action(
        () => api('/auth/password', 'patch', Object.fromEntries(new FormData(form))),
        'Password changed'
      )
    )
      form.reset()
    set(false)
  }
  async function profile(e) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    await settings({
      ...data,
      defaultProject: data.defaultProject || null,
      notifications: !!data.notifications,
    })
  }
  return (
    <>
      <Heading title="Settings" sub="Manage your account and workspace preferences.">
        <button onClick={logout}>
          <LogOut />
          Log out
        </button>
      </Heading>
      <div className="two">
        <Card title="Profile & preferences">
          <form className="stack padded" onSubmit={profile} key={JSON.stringify(user.preferences)}>
            <label>
              Full name
              <input maxLength="80" name="name" required defaultValue={user.name} />
            </label>
            <label>
              Email address
              <input readOnly value={user.email} />
            </label>
            <label>
              Default project
              <select name="defaultProject" defaultValue={user.preferences.defaultProject || ''}>
                <option value="">First project</option>
                {projects.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Theme
              <select name="theme" defaultValue={user.preferences.theme}>
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </select>
            </label>
            <label className="check">
              <input
                type="checkbox"
                name="notifications"
                defaultChecked={user.preferences.notifications}
              />
              Receive in-app notifications
            </label>
            <button className="primary">Save preferences</button>
          </form>
        </Card>
        <Card title="Change password">
          <form className="stack padded" onSubmit={password}>
            <Password current name="currentPassword" label="Current password" />
            <Password label="New password" />
            <button disabled={busy}>Change password</button>
            <small>Changing your password or logging out ends other sessions.</small>
          </form>
        </Card>
      </div>
    </>
  )
}
