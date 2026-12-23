const { Project, Activity, Incident, types, environments, statuses } = require('../models')
const { send } = require('../utils/http')
const { only, search, oneOf, pageArgs } = require('../validators/input')
const { write, owned, serviceOf } = require('../services/records')
const ops = require('../services/projects')
const { analyze, cycles, prepare } = require('../graph/analysis')
exports.list = async (req, res) =>
  send(
    res,
    await Project.find({ userId: req.user._id })
      .select('-services -dependencies -normalizedName')
      .sort({ normalizedName: 1 })
      .lean()
  )
exports.create = [
  only('name', 'description'),
  async (req, res) => send(res, await write(req.user, (u) => ops.create(u, req.body)), 201),
]
exports.remove = [
  only('graphRevision'),
  async (req, res) =>
    send(
      res,
      await write(req.user, (u) => ops.remove(u, req.params.projectId, req.body?.graphRevision))
    ),
]
exports.snapshot = async (req, res) => {
  const p = await owned(req.user, req.params.projectId)
  send(res, { ...p, cycles: cycles(prepare(p), p.dependencies) })
}
exports.cycles = async (req, res) => {
  const p = await owned(req.user, req.params.projectId)
  send(res, { ...cycles(prepare(p), p.dependencies), graphRevision: p.graphRevision })
}
function change(allowed, operation, status = 200) {
  return [
    only('graphRevision', ...allowed),
    async (req, res) => {
      const result = await write(req.user, (user) =>
        ops.mutate(user, req.params.projectId, req.body?.graphRevision, (p) =>
          operation(p, req.body, req.params)
        )
      )
      send(res, result, status)
    },
  ]
}
const editable = [
  'name',
  'description',
  'ownerLabel',
  'repositoryUrl',
  'environment',
  'type',
  'technologies',
  'status',
]
exports.edit = change(['name', 'description'], ops.metadata)
exports.addService = change(editable, (p, b) => ops.saveService(p, b), 201)
exports.editService = change(editable, (p, b, r) => ops.saveService(p, b, r.serviceId))
exports.removeService = change([], (p, b, r) => ops.deleteService(p, r.serviceId))
exports.addEdge = change(['sourceServiceId', 'targetServiceId'], ops.addEdge, 201)
exports.removeEdge = change([], (p, b, r) => ops.deleteEdge(p, r.dependencyId))
exports.positions = change(['positions'], (p, b) => ops.positions(p, b.positions))
exports.services = async (req, res) => {
  const p = await owned(req.user, req.params.projectId)
  const q = req.query,
    keyword = search(q),
    { page, limit, skip } = pageArgs(q)
  let data = p.services.filter((s) =>
    [s.name, s.ownerLabel, ...s.technologies].some((v) => v.toLowerCase().includes(keyword))
  )
  for (const [field, values] of Object.entries({
    type: types,
    environment: environments,
    status: statuses,
  })) {
    if (q[field]) {
      oneOf(q[field], values, field)
      data = data.filter((s) => s[field] === q[field])
    }
  }
  const sort = oneOf(
    q.sort ?? 'name',
    ['name', 'type', 'status', 'environment', 'ownerLabel', 'updatedAt'],
    'sort'
  )
  const direction = oneOf(q.order ?? 'asc', ['asc', 'desc'], 'order') === 'asc' ? 1 : -1
  data.sort(
    (a, b) =>
      direction * (sort === 'updatedAt' ? a.updatedAt - b.updatedAt : a[sort].localeCompare(b[sort]))
  )
  send(res, {
    items: data.slice(skip, skip + limit),
    page,
    limit,
    total: data.length,
    graphRevision: p.graphRevision,
  })
}
exports.service = async (req, res) =>
  send(res, serviceOf(await owned(req.user, req.params.projectId), req.params.serviceId))
exports.analysis = async (req, res) => {
  const p = await owned(req.user, req.params.projectId)
  const key = req.params.serviceId ?? req.body?.serviceId
  serviceOf(p, key)
  send(res, analyze(p, key))
}
exports.details = async (req, res) => {
  const p = await owned(req.user, req.params.projectId),
    key = req.params.serviceId
  const service = serviceOf(p, key)
  const scope = { userId: req.user._id, projectId: p._id }
  const [activity, incidents] = await Promise.all([
    Activity.find({ ...scope, $or: [{ serviceId: key }, { relatedServiceId: key }] })
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
    Incident.find({ ...scope, serviceId: key })
      .sort({ startedAt: -1 })
      .limit(8)
      .lean(),
  ])
  send(res, { service, activity, incidents, ...analyze(p, key) })
}
