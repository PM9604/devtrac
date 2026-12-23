import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ExternalLink, Pencil, Workflow, ScanSearch, FlaskConical, ArrowDownUp } from 'lucide-react'
import toast from 'react-hot-toast'
import { useSpace } from '../context/Workspace'
import { useData } from '../hooks/useData'
import { types, validRepo, environments, statuses, when } from '../utils/format'
import {
  Heading,
  Card,
  AddService,
  State,
  Select,
  Pager,
  Empty,
  Confirm,
  ServiceName,
  Badge,
} from '../components/common/UI'
import { Results } from '../components/graph/Results'
import { Timeline } from '../components/dashboard/Timeline'
import ServiceTable from '../components/serviceCatalog/ServiceTable'
export function Services() {
  const { project, tick, edit } = useSpace()
  const [query, set] = useState({ page: 1, limit: 10 }),
    [deleting, remove] = useState()
  const list = useData('/projects/' + project._id + '/services?' + new URLSearchParams(query), tick)
  const filter = (name) => ({
    value: query[name] || '',
    onChange: (e) => set({ ...query, [name]: e.target.value, page: 1 }),
  })
  return (
    <>
      <Heading title="Services" sub="Manage service ownership, environments and recorded health.">
        <AddService />
      </Heading>
      <Card>
        <div className="filters">
          <input
            aria-label="Search services"
            maxLength="100"
            placeholder="Search name, owner or stack"
            {...filter('search')}
          />
          <Select
            aria-label="Status"
            {...filter('status')}
            options={statuses}
            placeholder="All statuses"
          />
          <Select
            aria-label="Type"
            {...filter('type')}
            options={Object.keys(types)}
            placeholder="All types"
          />
          <Select
            aria-label="Environment"
            {...filter('environment')}
            options={environments}
            placeholder="All environments"
          />
          <select aria-label="Sort by" {...filter('sort')}>
            <option value="name">Name</option>
            <option value="ownerLabel">Owner</option>
            <option value="updatedAt">Updated</option>
            <option value="status">Status</option>
          </select>
          <button
            aria-label="Reverse order"
            onClick={() => set({ ...query, order: query.order === 'desc' ? 'asc' : 'desc', page: 1 })}
          >
            <ArrowDownUp />
          </button>
        </div>
        <State resource={list}>
          {(data) => (
            <>
              {data.items.length ? (
                <ServiceTable services={data.items} remove={remove} />
              ) : (
                <Empty
                  title="No services found"
                  detail="Add a service or adjust your filters."
                  action={<AddService />}
                />
              )}
              <Pager data={data} onChange={(page) => set({ ...query, page })} />
            </>
          )}
        </State>
      </Card>
      {deleting && (
        <Confirm
          title={'Delete ' + deleting.name + '?'}
          detail={
            'Removes this service and ' +
            project.dependencies.filter((e) =>
              [e.sourceServiceId, e.targetServiceId].includes(deleting._id)
            ).length +
            ' connected dependencies. Resolved incident history is kept. Active incidents block deletion.'
          }
          close={() => remove()}
          onConfirm={async () => {
            if (await edit('/services/' + deleting._id, 'delete')) set({ ...query, page: 1 })
          }}
        />
      )}
    </>
  )
}
const fieldLabels = {
  name: 'Service name',
  ownerLabel: 'Owner or team',
  description: 'Description',
  type: 'Type',
  environment: 'Environment',
  technologies: 'Technology stack',
  repositoryUrl: 'Repository URL',
  status: 'Recorded status',
}
function serviceValues(service = {}) {
  return {
    name: service.name ?? '',
    ownerLabel: service.ownerLabel ?? '',
    description: service.description ?? '',
    type: service.type ?? Object.keys(types)[0],
    environment: service.environment ?? environments[0],
    technologies: service.technologies?.join(', ') ?? '',
    repositoryUrl: service.repositoryUrl ?? '',
    status: service.status ?? statuses[0],
  }
}

export function ServiceForm() {
  const { id } = useParams()
  const { project } = useSpace()
  return <ServiceEditor key={project._id + ':' + (id || 'new')} id={id} />
}

function ServiceEditor({ id }) {
  const { project, edit } = useSpace()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [snapshot, setSnapshot] = useState(project)
  const original = snapshot.services.find((item) => item._id === id)
  const current = project.services.find((item) => item._id === id)
  const [draft, setDraft] = useState(() => serviceValues(original))
  if (id && !original) return <Empty title="Service not found" />

  const removed = id && !current
  const stale = snapshot.graphRevision !== project.graphRevision
  const base = serviceValues(original)
  const latest = serviceValues(current)
  const changed = Object.keys(base).filter(
    (key) => latest[key] !== base[key] && latest[key] !== draft[key]
  )
  const conflicts = changed.filter((key) => draft[key] !== base[key])
  const field = (name) => ({
    name,
    value: draft[name],
    onChange: (e) => setDraft({ ...draft, [name]: e.target.value }),
  })

  function updateDraft() {
    // Adopt saved changes only where the user hasn't edited the field.
    const merged = { ...draft }
    for (const key of changed) {
      if (draft[key] === base[key]) merged[key] = latest[key]
    }
    setDraft(merged)
    setSnapshot(project)
  }

  async function save(e) {
    e.preventDefault()
    if (busy || stale || removed) return
    const body = { ...draft }
    body.technologies = body.technologies
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
    if (
      !body.name.trim() ||
      !body.ownerLabel.trim() ||
      body.technologies.length > 20 ||
      body.technologies.some((t) => t.length > 60)
    )
      return toast.error('Enter a name and owner, and up to 20 technologies of 60 characters each.')
    if (!validRepo(body.repositoryUrl)) return toast.error('Use an HTTPS URL without credentials.')
    if (
      snapshot.services.some((s) => s._id !== id && s.normalizedName === body.name.trim().toLowerCase())
    )
      return toast.error('That name is already used.')
    setBusy(true)
    const result = await edit('/services' + (id ? '/' + id : ''), id ? 'patch' : 'post', body, snapshot)
    if (result) {
      toast.success(id ? 'Changes saved' : 'Service added')
      navigate('/services')
    }
    setBusy(false)
  }
  return (
    <>
      <Heading
        title={id ? 'Edit service' : 'Add service'}
        sub={project.name + ' · Service configuration'}
      />
      <Card className="formCard">
        <form onSubmit={save}>
          <fieldset disabled={busy} className="stack">
            {removed ? (
              <div role="alert" className="warning">
                This service was deleted. You can still copy your draft, but you can’t save it.
              </div>
            ) : (
              stale &&
              !busy && (
                <div className="warning stack small" role="alert">
                  <strong>The project changed. Your draft is still here.</strong>
                  {changed.map((key) => (
                    <div key={key} className="flex flex-wrap items-center gap-2">
                      <span>
                        {fieldLabels[key]} saved as “{latest[key] || '(empty)'}”
                      </span>
                      {conflicts.includes(key) && (
                        <button
                          type="button"
                          aria-label={'Use saved ' + fieldLabels[key]}
                          onClick={() => setDraft({ ...draft, [key]: latest[key] })}
                        >
                          Use saved
                        </button>
                      )}
                    </div>
                  ))}
                  {conflicts.length > 0 && (
                    <span>
                      Choose “Use saved” to replace your edit for that field. You can review the
                      remaining edits before saving.
                    </span>
                  )}
                  <button type="button" onClick={updateDraft}>
                    {conflicts.length ? 'Keep my remaining edits' : 'Update draft'}
                  </button>
                </div>
              )
            )}
            <div className="two">
              <label>
                Service name
                <input required maxLength="100" {...field('name')} />
              </label>
              <label>
                Owner or team
                <input required maxLength="100" {...field('ownerLabel')} />
              </label>
            </div>
            <label>
              Description
              <textarea maxLength="1200" {...field('description')} />
            </label>
            <div className="two">
              <label>
                Type
                <Select options={Object.keys(types)} {...field('type')} />
              </label>
              <label>
                Environment
                <Select options={environments} {...field('environment')} />
              </label>
            </div>
            <label>
              Technology stack
              <input
                {...field('technologies')}
                maxLength="1240"
                placeholder="Separate technologies with commas"
              />
            </label>
            <label>
              Repository URL
              <input type="url" placeholder="https://" {...field('repositoryUrl')} maxLength="500" />
            </label>
            <label>
              Recorded status
              <Select options={statuses} {...field('status')} />
              <small>Updated manually. DevTrace does not poll services.</small>
            </label>
            <div className="actions">
              <Link to="/services" className="btn">
                Cancel
              </Link>
              <button className="primary" disabled={busy || stale || removed}>
                {id ? 'Save changes' : 'Add service'}
              </button>
            </div>
          </fieldset>
        </form>
      </Card>
    </>
  )
}
export function ServiceDetails() {
  const { id } = useParams(),
    { project, tick } = useSpace()
  const result = useData('/projects/' + project._id + '/services/' + id + '/analytics', tick)
  const s = project.services.find((item) => item._id === id)
  if (!s) return <Empty title="Service not found" />
  const links = (ids) =>
    ids.length ? (
      ids.map((key) => <ServiceName key={key} service={project.services.find((t) => t._id === key)} />)
    ) : (
      <p>None</p>
    )
  return (
    <>
      <Heading title={s.name} sub={s.type + ' · ' + s.environment + ' · ' + s.ownerLabel}>
        <Badge value={s.status} />
        <Link to="edit" className="btn">
          <Pencil />
          Edit service
        </Link>
      </Heading>
      <div className="sections">
        <Card className="padded stack">
          <p>{s.description || 'No description'}</p>
          {s.technologies.length > 0 && (
            <div className="tags">
              {s.technologies.map((t, i) => (
                <span key={i}>{t}</span>
              ))}
            </div>
          )}
          {s.repositoryUrl && validRepo(s.repositoryUrl) && (
            <a target="_blank" rel="noopener noreferrer" href={s.repositoryUrl}>
              Open repository <ExternalLink />
            </a>
          )}
          <small>
            Created {when(s.createdAt)} · Updated {when(s.updatedAt)}
          </small>
          <div className="flex gap-2 flex-wrap">
            {[
              ['map', 'Dependency map', Workflow],
              ['impact', 'Impact analysis', ScanSearch],
              ['simulation', 'Simulate failure', FlaskConical],
            ].map(([path, label, Icon]) => (
              <Link className="btn" key={path} to={'/' + path + '?service=' + id}>
                <Icon />
                {label}
              </Link>
            ))}
          </div>
        </Card>
        <State resource={result}>
          {(data) => (
            <>
              <Card
                title="Direct relationships"
                extra={<small>{data.cycles.serviceIds.includes(id) ? 'In a cycle' : 'No cycle'}</small>}
              >
                <div className="two padded">
                  <div className="stack">
                    <b>Depends on</b>
                    {links(data.dependencies)}
                  </div>
                  <div className="stack">
                    <b>Depended on by</b>
                    {links(data.dependents)}
                  </div>
                </div>
              </Card>
              <Results key={data.graphRevision} data={data} services={project.services} />
              <div className="two">
                <Card title="Recent incidents">
                  <Timeline items={data.incidents} incident />
                </Card>
                <Card title="Recent changes">
                  <Timeline items={data.activity} />
                </Card>
              </div>
            </>
          )}
        </State>
      </div>
    </>
  )
}
