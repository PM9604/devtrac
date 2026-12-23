const { Project, Incident, Activity, statuses } = require('../models')
const { summary } = require('../graph/analysis')
const { oneOf, paged } = require('../validators/input')
const { owned } = require('./records')
const ranges = {
  '1h': [3600000, 12],
  '24h': [86400000, 24],
  '7d': [604800000, 7],
  '30d': [2592000000, 30],
}
function windowFor(q, now = new Date()) {
  const range = oneOf(q.range ?? '7d', Object.keys(ranges), 'time range')
  const [length, count] = ranges[range]
  return { range, now, start: new Date(+now - length), step: length / count, count }
}
async function activity(user, q) {
  const p = await owned(user, q.projectId)
  const { start, now } = windowFor(q)
  return paged(
    Activity,
    { userId: user._id, projectId: p._id, createdAt: { $gte: start, $lte: now } },
    q
  )
}
async function overview(user, q) {
  const p = await owned(user, q.projectId)
  const scope = { userId: user._id, projectId: p._id }
  const { range, now, start, step, count } = windowFor(q)
  const between = { $gte: start, $lte: now }
  const buckets = (field) =>
    Incident.aggregate([
      { $match: { ...scope, [field]: between } },
      {
        $group: {
          _id: { $floor: { $divide: [{ $subtract: ['$' + field, start] }, step] } },
          count: { $sum: 1 },
          duration: { $sum: '$durationMs' },
        },
      },
    ])
  const [projects, active, resolved, openedRows, resolvedRows, recentIncidents, recentActivity] =
    await Promise.all([
      Project.countDocuments({ userId: user._id }),
      Incident.countDocuments({ ...scope, isActive: true }),
      Incident.countDocuments({ ...scope, isActive: false }),
      buckets('startedAt'),
      buckets('resolvedAt'),
      Incident.find({ ...scope, timeline: { $elemMatch: { at: between } } })
        .sort({ updatedAt: -1 })
        .limit(6)
        .lean(),
      Activity.find({ ...scope, createdAt: between })
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
    ])
  const trend = Array.from({ length: count }, (_, i) => ({
    at: new Date(+start + i * step),
    opened: 0,
    resolved: 0,
  }))
  for (const row of openedRows) trend[Math.min(count - 1, row._id)].opened += row.count
  for (const row of resolvedRows) trend[Math.min(count - 1, row._id)].resolved += row.count
  const closed = resolvedRows.reduce((n, row) => n + row.count, 0)
  const mttrMs = closed ? resolvedRows.reduce((n, row) => n + row.duration, 0) / closed : null
  const distribution = Object.fromEntries(statuses.map((s) => [s, 0]))
  for (const s of p.services) distribution[s.status]++
  return {
    projects,
    projectName: p.name,
    graphRevision: p.graphRevision,
    services: p.services.length,
    dependencies: p.dependencies.length,
    distribution,
    active,
    resolved,
    range,
    trend,
    mttrMs,
    recentActivity,
    recentIncidents,
    updatedAt: now,
    ...summary(p),
  }
}
module.exports = { overview, activity, windowFor }
