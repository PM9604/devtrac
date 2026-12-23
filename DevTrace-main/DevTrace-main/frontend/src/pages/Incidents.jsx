import { useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { Check, CheckCheck, Plus, TriangleAlert } from 'lucide-react'
import { useSpace } from '../context/Workspace'
import { useData } from '../hooks/useData'
import { action, api } from '../services/api'
import { phases, severities, when } from '../utils/format'
import { Heading, Card, State, Select, Dialog, Badge, Empty, Pager } from '../components/common/UI'
import Duration from '../components/incidents/Duration'
export function Incidents() {
  const { project, tick, refresh } = useSpace(),
    navigate = useNavigate()
  const [query, set] = useState({ page: 1, limit: 12 }),
    [dialog, open] = useState(false),
    [busy, wait] = useState(false)
  const resource = useData(
    '/incidents?' + new URLSearchParams({ ...query, projectId: project._id }),
    tick
  )
  const filter = (name) => ({
    value: query[name] || '',
    onChange: (e) => set({ ...query, [name]: e.target.value, page: 1 }),
  })
  async function create(e) {
    e.preventDefault()
    const body = Object.fromEntries(new FormData(e.currentTarget))
    wait(true)
    const item = await action(
      () => api('/incidents', 'post', { ...body, projectId: project._id }),
      'Incident opened'
    )
    if (item) {
      refresh()
      navigate('/incidents/' + item._id)
    }
    wait(false)
  }
  return (
    <>
      <Heading
        title="Incidents"
        sub="Track manually reported incidents independently of service health."
      >
        <button disabled={!project.services.length} className="primary" onClick={() => open(true)}>
          <Plus />
          New incident
        </button>
      </Heading>
      <Card>
        <div className="filters">
          <input
            aria-label="Search incidents"
            maxLength="100"
            placeholder="Search incidents or full ID"
            {...filter('search')}
          />
          <Select
            aria-label="Severity"
            options={severities}
            placeholder="All severities"
            {...filter('severity')}
          />
          <Select
            aria-label="Incident status"
            options={phases}
            placeholder="All statuses"
            {...filter('status')}
          />
        </div>
        <State resource={resource}>
          {(data) => (
            <>
              {data.items.length ? (
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Incident</th>
                        <th>Service</th>
                        <th>Severity</th>
                        <th>Status</th>
                        <th>Started</th>
                        <th>Handling time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.items.map((i) => (
                        <tr key={i._id}>
                          <td>
                            <Link to={'/incidents/' + i._id}>{i.title}</Link>
                          </td>
                          <td>{i.serviceNameSnapshot}</td>
                          <td>
                            <Badge value={i.severity} />
                          </td>
                          <td>
                            <Badge value={i.status} />
                          </td>
                          <td>{when(i.startedAt)}</td>
                          <td>
                            <Duration item={i} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty
                  icon={TriangleAlert}
                  title="No incidents found"
                  detail={
                    project.services.length
                      ? 'New reports and matching history appear here.'
                      : 'Add a service before reporting an incident.'
                  }
                />
              )}
              <Pager data={data} onChange={(page) => set({ ...query, page })} />
            </>
          )}
        </State>
      </Card>
      {dialog && (
        <Dialog title="New incident" close={() => open(false)}>
          <form className="stack" onSubmit={create}>
            <label>
              Service
              <select name="serviceId" required>
                <option value="">Choose service</option>
                {project.services.map((s) => (
                  <option value={s._id} key={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Incident title
              <input name="title" required maxLength="140" />
            </label>
            <label>
              Severity
              <Select options={severities} name="severity" />
            </label>
            <label>
              Reason or description
              <textarea name="reason" required maxLength="3000" />
            </label>
            <button className="primary" disabled={busy}>
              Open incident
            </button>
          </form>
        </Dialog>
      )}
    </>
  )
}
export function IncidentDetails() {
  const { project, tick, refresh } = useSpace(),
    { id } = useParams()
  const resource = useData('/incidents/' + id, tick)
  const [dialog, open] = useState(false),
    [busy, wait] = useState(false)
  async function change(status, body = {}) {
    wait(true)
    if (await action(() => api('/incidents/' + id + '/' + status, 'patch', body), 'Incident updated')) {
      refresh()
      open(false)
    }
    wait(false)
  }
  return (
    <State resource={resource}>
      {(item) =>
        item.projectId !== project._id ? (
          <Empty
            title="Incident outside this project"
            action={<Link to="/incidents">Back to incidents</Link>}
          />
        ) : (
          <>
            <Heading title={item.title} sub={item.serviceNameSnapshot + ' · ID ' + id}>
              <Badge value={item.severity} />
              <Badge value={item.status} />
            </Heading>
            <div className="two">
              <Card title="Incident handling">
                <div className="padded stack">
                  <div>
                    <strong className="big">
                      <Duration item={item} />
                    </strong>
                    <p>
                      {item.isActive ? 'Elapsed time' : 'Time to resolution'} · Handling time may differ
                      from downtime.
                    </p>
                  </div>
                  <p>Started {when(item.startedAt)}</p>
                  {item.isActive && (
                    <div className="flex flex-wrap gap-2">
                      {item.status === 'Open' && (
                        <button disabled={busy} onClick={() => change('acknowledge')}>
                          <Check />
                          Acknowledge
                        </button>
                      )}
                      <button disabled={busy} className="primary" onClick={() => open(true)}>
                        <CheckCheck />
                        Resolve incident
                      </button>
                    </div>
                  )}
                </div>
              </Card>
              <Card title="Incident timeline">
                <div className="timeline">
                  {item.timeline.map((t) => (
                    <div key={t.status} className="event">
                      <div className="eventIcon">
                        {t.status === 'Open' ? <TriangleAlert /> : <Check />}
                      </div>
                      <div>
                        <b>{t.status}</b>
                        <small className="block">{when(t.at)}</small>
                        <p className="whitespace-pre-wrap">{t.note}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
            {dialog && (
              <Dialog title="Resolve incident" close={() => open(false)}>
                <form
                  className="stack"
                  onSubmit={(e) => {
                    e.preventDefault()
                    change('resolve', Object.fromEntries(new FormData(e.currentTarget)))
                  }}
                >
                  <label>
                    Resolution notes
                    <textarea name="resolutionNotes" required maxLength="3000" />
                  </label>
                  <p>Resolution closes the timeline and freezes the handling time.</p>
                  <button className="primary" disabled={busy}>
                    Confirm resolution
                  </button>
                </form>
              </Dialog>
            )}
          </>
        )
      }
    </State>
  )
}
