const { randomUUID } = require('node:crypto')
const { setTimeout: delay } = require('node:timers/promises')
const { User, Activity, Notification, Project } = require('../models')
const { check } = require('../utils/http')
const { id } = require('../validators/input')

// Serialize related writes on standalone MongoDB, including incident creation vs. deletion.
// Always release by token so an expired writer cannot unlock the next writer.
async function write(user, operation) {
  const token = randomUUID()
  let locked
  for (let attempt = 0; attempt < 60 && !locked; attempt++) {
    locked = await User.findOneAndUpdate(
      {
        _id: user._id,
        sessionVersion: user.sessionVersion,
        $or: [{ 'lock.until': { $exists: false } }, { 'lock.until': { $lt: new Date() } }],
      },
      { $set: { lock: { token, until: new Date(Date.now() + 60000) } } },
      { timestamps: false, returnDocument: 'after' }
    )
    if (!locked) await delay(25)
  }
  check(locked, 409, 'Another change is in progress. Refresh and retry')
  try {
    return await operation(locked)
  } finally {
    await User.updateOne(
      { _id: user._id, 'lock.token': token },
      { $unset: { lock: 1 } },
      { timestamps: false }
    )
  }
}

async function owned(user, projectId) {
  const project = await Project.findOne({ _id: id(projectId), userId: user._id }).lean()
  check(project, 404, 'Project not found')
  return project
}
function serviceOf(project, serviceId) {
  const key = id(serviceId)
  const service = project.services.find((s) => String(s._id) === key)
  check(service, 404, 'Service not found in this project')
  return service
}
async function record(
  user,
  projectId,
  activityType,
  description,
  serviceId,
  incidentId,
  title,
  relatedServiceId
) {
  const scope = { projectId, userId: user._id, serviceId, incidentId }
  await Activity.create({ ...scope, activityType, description, relatedServiceId })
  if (title && user.preferences.notifications)
    await Notification.create({ ...scope, title, type: activityType, message: description })
}
module.exports = { write, record, owned, serviceOf }
