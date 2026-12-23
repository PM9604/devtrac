const {
  Project,
  User,
  Activity,
  Notification,
  Incident,
  environments,
  types,
  statuses,
} = require('../models')
const { str, oneOf, repository, id, fields } = require('../validators/input')
const { check } = require('../utils/http')
const { owned, record, serviceOf } = require('./records')
const limits = require('../config/env')
async function create(user, body) {
  check(
    (await Project.countDocuments({ userId: user._id })) < limits.projects,
    409,
    'Project limit reached'
  )
  const name = str(body.name, 100, 'project name')
  const project = await Project.create({
    userId: user._id,
    name,
    normalizedName: name.toLowerCase(),
    description: str(body.description ?? '', 1200, 'description', false),
  })
  await record(user, project._id, 'project.created', 'Created ' + name)
  return project
}
async function remove(user, projectId, revision) {
  const project = await owned(user, projectId)
  const scope = { userId: user._id, projectId }
  precondition(project, revision)
  await Promise.all([Incident, Activity, Notification].map((model) => model.deleteMany(scope)))
  await User.updateOne(
    { _id: user._id, 'preferences.defaultProject': projectId },
    { $set: { 'preferences.defaultProject': null } }
  )
  const result = await Project.deleteOne({ _id: projectId, userId: user._id, graphRevision: revision })
  check(result.deletedCount, 409, 'Project changed. Reload before deleting')
  return null
}
function precondition(p, revision) {
  check(Number.isSafeInteger(revision) && revision >= 0, 400, 'An integer graphRevision is required')
  check(p.graphRevision === revision, 409, 'Graph changed. Reload before retrying')
}
function validateGraph(p) {
  check(
    p.services.length <= limits.services && p.dependencies.length <= limits.edges,
    409,
    'Project graph limit reached'
  )
  const names = new Set(),
    ids = new Set(),
    pairs = new Set()
  for (const s of p.services) {
    check(
      s.normalizedName === s.name.trim().toLowerCase() &&
        !names.has(s.normalizedName) &&
        !ids.has(String(s._id)),
      409,
      'Service names must be unique within the project'
    )
    names.add(s.normalizedName)
    ids.add(String(s._id))
    if (s.repositoryUrl) repository(s.repositoryUrl)
  }
  for (const e of p.dependencies) {
    const from = String(e.sourceServiceId),
      to = String(e.targetServiceId)
    check(
      from !== to && ids.has(from) && ids.has(to),
      400,
      'Choose two different services in this project'
    )
    check(!pairs.has(from + to), 409, 'This dependency already exists')
    pairs.add(from + to)
  }
}
async function mutate(user, projectId, revision, apply) {
  const project = await owned(user, projectId)
  precondition(project, revision)
  const events = await apply(project)
  validateGraph(project)
  await new Project(project).validate()
  const { name, normalizedName, description, services, dependencies } = project
  // Already validated. Preserve timestamps of untouched embedded services.
  const result = await Project.collection.updateOne(
    { _id: project._id, userId: user._id, graphRevision: revision },
    {
      $set: { name, normalizedName, description, services, dependencies, updatedAt: new Date() },
      $inc: { graphRevision: 1 },
    }
  )
  check(result.modifiedCount, 409, 'Graph changed. Reload before retrying')
  if (
    events.length > 1 &&
    events.every((e) => e[0] === 'dependency.removed' || e[0] === 'service.deleted')
  ) {
    await Activity.insertMany(
      events.map(([activityType, description, serviceId, , , relatedServiceId]) => ({
        userId: user._id,
        projectId: project._id,
        activityType,
        description,
        serviceId,
        relatedServiceId,
      }))
    )
  } else for (const event of events) await record(user, project._id, ...event)
  return owned(user, projectId)
}
function metadata(p, body) {
  if (body.name !== undefined) {
    p.name = str(body.name, 100, 'name')
    p.normalizedName = p.name.toLowerCase()
  }
  if (body.description !== undefined) p.description = str(body.description, 1200, 'description', false)
  check(body.name !== undefined || body.description !== undefined, 400, 'No project changes supplied')
  return [['project.updated', 'Updated ' + p.name]]
}
const {
  Types: { ObjectId },
} = require('mongoose')
function saveService(p, body, serviceId) {
  const now = new Date()
  const s = serviceId
    ? serviceOf(p, serviceId)
    : {
        _id: new ObjectId(),
        status: 'Unknown',
        createdAt: now,
        technologies: [],
        description: '',
        repositoryUrl: '',
      }
  const old = s.status
  check(Object.keys(body).length > 1, 400, 'No service changes supplied')
  if (!serviceId || body.name !== undefined) {
    s.name = str(body.name, 100, 'name')
    s.normalizedName = s.name.toLowerCase()
  }
  if (!serviceId || body.ownerLabel !== undefined) s.ownerLabel = str(body.ownerLabel, 100, 'owner')
  if (!serviceId || body.environment !== undefined)
    s.environment = oneOf(body.environment, environments, 'environment')
  if (!serviceId || body.type !== undefined) s.type = oneOf(body.type, types, 'type')
  if (body.status !== undefined) s.status = oneOf(body.status, statuses, 'status')
  if (body.description !== undefined) s.description = str(body.description, 1200, 'description', false)
  if (body.repositoryUrl !== undefined) s.repositoryUrl = repository(body.repositoryUrl)
  if (body.technologies !== undefined) {
    check(
      Array.isArray(body.technologies) && body.technologies.length <= 20,
      400,
      'Enter up to 20 technologies'
    )
    s.technologies = body.technologies.map((t) => str(t, 60, 'technology'))
  }
  s.updatedAt = now
  if (!serviceId) p.services.push(s)
  const events = []
  if (!serviceId || Object.keys(body).some((k) => !['status', 'graphRevision'].includes(k)))
    events.push([
      serviceId ? 'service.updated' : 'service.created',
      (serviceId ? 'Updated ' : 'Added ') + s.name,
      s._id,
    ])
  if (old !== s.status) {
    const title =
      s.status === 'Down'
        ? 'Service down'
        : s.status === 'Operational' && ['Down', 'Degraded'].includes(old)
          ? 'Service recovered'
          : undefined
    events.push(['service.status', s.name + ' · ' + old + ' → ' + s.status, s._id, null, title])
  }
  return events
}
async function deleteService(p, key) {
  const s = serviceOf(p, key)
  check(
    !(await Incident.exists({ projectId: p._id, userId: p.userId, serviceId: s._id, isActive: true })),
    409,
    'Resolve the active incident before deleting this service'
  )
  p.services = p.services.filter((item) => item !== s)
  const events = []
  p.dependencies = p.dependencies.filter((edge) => {
    if ([String(edge.sourceServiceId), String(edge.targetServiceId)].includes(key)) {
      events.push(edgeEvent(p, edge, false, s))
      return false
    }
    return true
  })
  return [...events, ['service.deleted', 'Removed ' + s.name, s._id]]
}
function edgeEvent(p, e, add, removed) {
  const name = (key) => [...p.services, removed].find((s) => String(s?._id) === String(key)).name
  return [
    'dependency.' + (add ? 'created' : 'removed'),
    (add ? 'Linked ' : 'Unlinked ') + name(e.sourceServiceId) + ' → ' + name(e.targetServiceId),
    e.sourceServiceId,
    null,
    null,
    e.targetServiceId,
  ]
}
function addEdge(p, body) {
  const edge = {
    _id: new ObjectId(),
    sourceServiceId: new ObjectId(id(body.sourceServiceId)),
    targetServiceId: new ObjectId(id(body.targetServiceId)),
    createdAt: new Date(),
  }
  p.dependencies.push(edge)
  validateGraph(p)
  return [edgeEvent(p, edge, true)]
}
function deleteEdge(p, key) {
  id(key)
  const edge = p.dependencies.find((e) => String(e._id) === key)
  check(edge, 404, 'Dependency not found')
  p.dependencies = p.dependencies.filter((e) => e !== edge)
  return [edgeEvent(p, edge, false)]
}
function positions(p, list) {
  check(
    Array.isArray(list) && list.length > 0 && list.length <= p.services.length,
    400,
    'Invalid position list'
  )
  const seen = new Set()
  for (const item of list) {
    fields(item, ['serviceId', 'x', 'y'])
    const { serviceId, x, y } = item
    check(
      !seen.has(serviceId) && [x, y].every((n) => Number.isFinite(n) && Math.abs(n) <= 100000),
      400,
      'Invalid or duplicate position'
    )
    seen.add(serviceId)
    const service = serviceOf(p, serviceId)
    service.position = { x, y }
    service.updatedAt = new Date()
  }
  return [['graph.layout', 'Saved map layout', list.length === 1 ? list[0].serviceId : null]]
}
module.exports = {
  create,
  remove,
  metadata,
  mutate,
  saveService,
  deleteService,
  addEdge,
  deleteEdge,
  positions,
}
