const { Incident, severities, phases } = require('../models')
const { str, oneOf, id, search, paged } = require('../validators/input')
const { check } = require('../utils/http')
const { owned, serviceOf, record } = require('./records')
async function log(user, i, note) {
  await record(
    user,
    i.projectId,
    'incident.' + i.status.toLowerCase(),
    note + ' Â· ' + i.serviceNameSnapshot + ' Â· ' + i.title,
    i.serviceId,
    i._id,
    note
  )
}
async function open(user, body) {
  const project = await owned(user, body.projectId)
  const s = serviceOf(project, body.serviceId)
  const startedAt = new Date()
  const reason = str(body.reason, 3000, 'reason')
  const incident = await Incident.create({
    userId: user._id,
    projectId: project._id,
    serviceId: s._id,
    serviceNameSnapshot: s.name,
    title: str(body.title, 140, 'title'),
    reason,
    severity: oneOf(body.severity, severities, 'severity'),
    startedAt,
    timeline: [{ status: 'Open', at: startedAt, note: reason }],
  })
  await log(user, incident, 'Incident opened')
  return incident
}
async function get(user, key) {
  const incident = await Incident.findOne({ _id: id(key), userId: user._id }).lean()
  check(incident, 404, 'Incident not found')
  return incident
}
async function transition(user, key, resolve, body) {
  const item = await get(user, key)
  const status = resolve ? 'Resolved' : 'Acknowledged'
  const note = resolve ? str(body.resolutionNotes, 3000, 'resolution notes') : ''
  check(item.isActive && (resolve || item.status === 'Open'), 409, 'Invalid incident transition')
  const at = new Date(Math.max(Date.now(), +(item.acknowledgedAt || item.startedAt)))
  const update = resolve
    ? { resolvedAt: at, durationMs: at - item.startedAt, resolutionNotes: note }
    : { acknowledgedAt: at }
  const incident = await Incident.findOneAndUpdate(
    { _id: item._id, userId: user._id, isActive: true, status: item.status },
    { $set: { ...update, status, isActive: !resolve }, $push: { timeline: { status, at, note } } },
    { returnDocument: 'after', runValidators: true }
  )
  check(incident, 409, 'Incident changed. Refresh and retry')
  await log(user, incident, resolve ? 'Incident resolved' : 'Incident acknowledged')
  return incident
}
async function list(user, q) {
  const p = await owned(user, q.projectId)
  const query = { userId: user._id, projectId: p._id }
  if (q.status) query.status = oneOf(q.status, phases, 'status')
  if (q.severity) query.severity = oneOf(q.severity, severities, 'severity')
  if (q.serviceId) query.serviceId = id(q.serviceId)
  const keyword = search(q)
  if (keyword) {
    const pattern = new RegExp(keyword.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'), 'i')
    query.$or = ['title', 'reason', 'serviceNameSnapshot'].map((field) => ({ [field]: pattern }))
    if (/^[a-f0-9]{24}$/.test(keyword)) query.$or.push({ _id: keyword })
  }
  return paged(Incident, query, q, { startedAt: -1 })
}
module.exports = { open, transition, get, list }
