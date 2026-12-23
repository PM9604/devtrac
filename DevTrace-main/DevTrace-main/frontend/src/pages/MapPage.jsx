import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Waypoints,
  List,
  Plus,
  RotateCcw,
  ScanSearch,
  FlaskConical,
  ArrowRight,
  Repeat2,
  Trash2,
  Play,
  ExternalLink,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { api } from '../services/api'
import { useSpace } from '../context/Workspace'
import { Card, Confirm, Dialog, Heading, NoServices, Badge, ServiceName } from '../components/common/UI'
import Graph, { rolesFor, Role } from '../components/graph/Graph'
import { layout } from '../components/graph/layout'
import { Results } from '../components/graph/Results'

function Picker({ services, value, onChange, label }) {
  const [query, set] = useState('')
  const options = services.filter((s) => s.name.toLowerCase().includes(query.toLowerCase()))
  return (
    <div className="stack small">
      <label>
        {label}
        <input
          placeholder="Search services"
          value={query}
          onChange={(e) => {
            set(e.target.value)
            onChange('')
          }}
          maxLength="100"
        />
      </label>
      <select
        aria-label={label + ' options'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
      >
        <option value="">Select service</option>
        {options.map((s) => (
          <option value={s._id} key={s._id}>
            {s.name}
          </option>
        ))}
      </select>
    </div>
  )
}
function Connection({ services, source, link, close, busy }) {
  const [from, setFrom] = useState(source || ''),
    [to, setTo] = useState('')
  return (
    <Dialog title="Add dependency" close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          link(from, to)
        }}
      >
        <p>A → B means A depends on B.</p>
        <Picker services={services} label="A · Dependent" value={from} onChange={setFrom} />
        <Picker services={services} label="B · Dependency" value={to} onChange={setTo} />
        <button className="primary" disabled={busy || !from || !to || from === to}>
          Add dependency
        </button>
      </form>
    </Dialog>
  )
}
const info = {
  map: ['Dependency map', 'A → B means A depends on B. Drag between handles to connect services.'],
  impact: ['Impact analysis', 'Find the services that could be affected by a change.'],
  simulation: [
    'Failure simulator',
    'Preview a potential failure using only saved dependencies. Recorded health and incidents stay unchanged.',
  ],
}
export default function MapPage({ mode }) {
  const { project } = useSpace()
  return project.services.length ? (
    <WorkspaceMap key={mode + project._id + project.graphRevision} mode={mode} />
  ) : (
    <NoServices />
  )
}
function WorkspaceMap({ mode }) {
  const { project, edit, refresh } = useSpace()
  const { services, dependencies, cycles } = project
  const [params, setParams] = useSearchParams()
  const selected = services.find((s) => s._id === params.get('service'))?._id || ''
  const [list, view] = useState(false),
    [dialog, open] = useState(''),
    [busy, setBusy] = useState(false)
  const [result, save] = useState(null),
    [focus, show] = useState()
  const request = useRef()
  const map = mode === 'map',
    simulation = mode === 'simulation'
  const data = result?.source === selected ? result : null
  const roles = rolesFor(project, selected, data, simulation)
  useEffect(() => () => request.current?.abort(), [selected])
  function clear() {
    request.current?.abort()
    save(null)
    show()
    setBusy(false)
  }
  function select(key) {
    clear()
    setParams(key ? { service: key } : {}, { replace: true })
  }
  async function run() {
    clear()
    const ctrl = new AbortController()
    request.current = ctrl
    setBusy(true)
    try {
      const response = await api(
        '/projects/' + project._id + (simulation ? '/simulations' : '/impact/' + selected),
        simulation ? 'post' : 'get',
        simulation ? { serviceId: selected } : undefined,
        ctrl.signal
      )
      if (ctrl.signal.aborted) return
      if (response.graphRevision !== project.graphRevision) {
        refresh()
        toast.error('The map changed. Select a service and run again.')
        return
      }
      save(response)
    } catch (e) {
      if (!ctrl.signal.aborted) toast.error(e.message)
    } finally {
      if (!ctrl.signal.aborted) setBusy(false)
    }
  }
  const byId = Object.fromEntries(services.map((s) => [s._id, s]))
  async function change(path, method, body) {
    setBusy(true)
    const ok = await edit(path, method, body)
    if (ok) open('')
    setBusy(false)
  }
  function link(sourceServiceId, targetServiceId) {
    if (!byId[sourceServiceId] || !byId[targetServiceId] || sourceServiceId === targetServiceId)
      return toast.error('Select two different services.')
    if (
      dependencies.some(
        (e) => e.sourceServiceId === sourceServiceId && e.targetServiceId === targetServiceId
      )
    )
      return toast.error('Already connected.')
    return change('/dependencies', 'post', { sourceServiceId, targetServiceId })
  }
  async function move(positions) {
    if (!map) return
    if (
      !positions.every(({ x, y }) => [x, y].every((n) => Number.isFinite(n) && Math.abs(n) <= 100000))
    ) {
      refresh()
      return toast.error('Keep positions within 100,000 units of the origin.')
    }
    setBusy(true)
    if (!(await edit('/graph/positions', 'patch', { positions }))) refresh()
    setBusy(false)
  }
  const unlink = (key) => open(dependencies.find((e) => e._id === key))
  const names = (keys) => keys.map((k) => byId[k]?.name).join(', ') || 'None'
  const relationships = (id) => dependencies.filter((e) => e.sourceServiceId === id)
  return (
    <>
      <Heading title={info[mode][0]} sub={info[mode][1]}>
        {map && (
          <>
            <button onClick={() => open('layout')} disabled={busy}>
              <RotateCcw />
              Reset layout
            </button>
            <button
              className="primary"
              onClick={() => open('add')}
              disabled={services.length < 2 || busy}
            >
              <Plus />
              Add dependency
            </button>
          </>
        )}
      </Heading>
      <div className="sections">
        {cycles.components.length > 0 && (
          <div className="warning">
            <Repeat2 />
            Circular dependencies · {cycles.components.map(names).join(' / ')}. Dashed edges are part of
            a cycle.
          </div>
        )}
        <Card>
          <div className="toolbar">
            <select
              aria-label="Select service"
              value={selected}
              onChange={(e) => select(e.target.value)}
            >
              <option value="">Select service</option>
              {services.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </select>
            {!map && (
              <button className="primary" disabled={!selected || busy} onClick={run}>
                <Play />
                {simulation ? 'Run simulation' : 'Analyze impact'}
              </button>
            )}
            {!map && (data || busy) && (
              <button onClick={clear}>
                <RotateCcw />
                {simulation ? 'Reset simulation' : 'Clear analysis'}
              </button>
            )}
            <div className="segmented">
              <button aria-pressed={!list} onClick={() => view(false)}>
                <Waypoints />
                Map
              </button>
              <button aria-pressed={list} onClick={() => view(true)}>
                <List />
                List
              </button>
            </div>
          </div>
          {data && (
            <div className="preview">
              <b>{simulation ? 'SIMULATION' : 'IMPACT PREVIEW'}</b> · {byId[selected].name} ·{' '}
              {data.total} potentially affected · {data.risk} risk
            </div>
          )}
          {list ? (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Service</th>
                    <th>Recorded</th>
                    <th>Relationship</th>
                    <th>Depends on</th>
                    <th>Dependents</th>
                  </tr>
                </thead>
                <tbody>
                  {services.map((s) => (
                    <tr key={s._id}>
                      <td>
                        <button className="plain" onClick={() => select(s._id)}>
                          <ServiceName service={s} link={false} />
                        </button>
                        {cycles.serviceIds.includes(s._id) && 'Cycle'}
                      </td>
                      <td>
                        <Badge value={s.status} />
                      </td>
                      <td>
                        <Role role={roles[s._id]} />
                      </td>
                      <td>
                        {relationships(s._id).map((e) => (
                          <div className="flex items-center gap-2" key={e._id}>
                            {byId[e.targetServiceId]?.name}
                            {map && (
                              <button
                                aria-label={'Remove dependency on ' + byId[e.targetServiceId]?.name}
                                className="icon"
                                onClick={() => unlink(e._id)}
                              >
                                <Trash2 />
                              </button>
                            )}
                          </div>
                        ))}
                      </td>
                      <td>
                        {names(
                          dependencies
                            .filter((e) => e.targetServiceId === s._id)
                            .map((e) => e.sourceServiceId)
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Graph
              {...{ project, selected, select, roles, link, unlink, move, focus }}
              editable={map && !busy}
              result={data}
            />
          )}
          <div className="legend graphKey">
            <span>
              A <ArrowRight /> B · A depends on B
            </span>
            {(data
              ? [simulation ? 'failed' : 'source', 'direct', 'indirect', 'unaffected']
              : ['source', 'dependency', 'dependent', 'both']
            ).map((r) => (
              <Role key={r} role={r} />
            ))}
          </div>
        </Card>
        {data && <Results data={data} services={services} focus={show} />}
        {map && selected && (
          <Card
            title={byId[selected].name}
            extra={
              <Link to={'/services/' + selected}>
                Details <ExternalLink />
              </Link>
            }
          >
            <div className="padded stack">
              <p>Depends on · {names(relationships(selected).map((e) => e.targetServiceId))}</p>
              <p>
                Dependents ·{' '}
                {names(
                  dependencies
                    .filter((e) => e.targetServiceId === selected)
                    .map((e) => e.sourceServiceId)
                )}
              </p>
              <div className="flex gap-2 flex-wrap">
                <Link to={'/impact?service=' + selected} className="btn">
                  <ScanSearch />
                  Analyze impact
                </Link>
                <Link to={'/simulation?service=' + selected} className="btn">
                  <FlaskConical />
                  Simulate failure
                </Link>
              </div>
            </div>
          </Card>
        )}
        <small>
          {map ? 'Positions save when dropped. Select an edge to remove it. ' : ''}A saved relationship
          indicates possible impact. An outage is never guaranteed. Graph revision{' '}
          {project.graphRevision}.
        </small>
      </div>
      {dialog === 'add' && (
        <Connection
          services={services}
          source={selected}
          link={link}
          busy={busy}
          close={() => open('')}
        />
      )}
      {dialog === 'layout' && (
        <Confirm
          title="Reset layout?"
          detail="Replace every saved position with the automatic layout. Dependencies stay intact."
          close={() => open('')}
          label="Reset layout"
          onConfirm={() =>
            move(Object.entries(layout(project)).map(([serviceId, pos]) => ({ serviceId, ...pos })))
          }
        />
      )}
      {dialog?._id && (
        <Confirm
          title="Remove dependency?"
          detail={
            'Remove ' +
            byId[dialog.sourceServiceId].name +
            ' → ' +
            byId[dialog.targetServiceId].name +
            ' from this project.'
          }
          label="Remove"
          close={() => open('')}
          onConfirm={() => change('/dependencies/' + dialog._id, 'delete')}
        />
      )}
    </>
  )
}
