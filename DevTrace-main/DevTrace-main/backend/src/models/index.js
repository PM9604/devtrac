const { Schema, model } = require('mongoose')
const ref = (name, required = true) => ({ type: Schema.Types.ObjectId, ref: name, required })
const text = (maxlength, required = false) => ({ type: String, trim: true, required, maxlength })
const choice = (values, def) => ({ type: String, enum: values, required: true, default: def })
const environments = ['Production', 'Staging', 'Development']
const types = ['Frontend', 'API', 'Worker', 'Database', 'Queue', 'Other']
const statuses = ['Unknown', 'Operational', 'Degraded', 'Down']
const severities = ['Warning', 'High', 'Critical']
const phases = ['Open', 'Acknowledged', 'Resolved']
const timestamps = { timestamps: true, versionKey: false }
const user = new Schema(
  {
    name: text(80, true),
    email: { ...text(254, true), lowercase: true, unique: true },
    passwordHash: { type: String, required: true, select: false },
    sessionVersion: { type: Number, default: 0 },
    preferences: {
      theme: choice(['dark', 'light'], 'dark'),
      notifications: { type: Boolean, default: true },
      defaultProject: ref('Project', false),
    },
    lock: { token: String, until: Date },
  },
  timestamps
)

const coord = { type: Number, min: -100000, max: 100000, required: true }
const service = new Schema(
  {
    name: text(100, true),
    normalizedName: text(300, true),
    description: text(1200),
    environment: choice(environments),
    type: choice(types),
    technologies: { type: [text(60, true)], validate: (v) => v.length <= 20 },
    ownerLabel: text(100, true),
    repositoryUrl: text(500),
    status: choice(statuses, 'Unknown'),
    position: new Schema({ x: coord, y: coord }, { _id: false }),
  },
  timestamps
)
const edge = new Schema({
  sourceServiceId: { type: Schema.Types.ObjectId, required: true },
  targetServiceId: { type: Schema.Types.ObjectId, required: true },
  createdAt: { type: Date, default: Date.now },
})
const project = new Schema(
  {
    userId: ref('User'),
    name: text(100, true),
    normalizedName: text(300, true),
    description: text(1200),
    services: [service],
    dependencies: [edge],
    graphRevision: { type: Number, default: 0, min: 0 },
  },
  timestamps
)
project.index({ userId: 1, normalizedName: 1 }, { unique: true })
const scoped = { userId: ref('User'), projectId: ref('Project'), serviceId: Schema.Types.ObjectId }
const incident = new Schema(
  {
    ...scoped,
    serviceId: { type: Schema.Types.ObjectId, required: true },
    serviceNameSnapshot: text(100, true),
    title: text(140, true),
    reason: text(3000, true),
    severity: choice(severities),
    status: choice(phases, 'Open'),
    isActive: { type: Boolean, required: true, default: true },
    startedAt: { type: Date, required: true },
    acknowledgedAt: Date,
    resolvedAt: Date,
    resolutionNotes: text(3000),
    durationMs: { type: Number, min: 0 },
    timeline: [
      new Schema(
        { status: choice(phases), at: { type: Date, required: true }, note: text(3000) },
        { _id: false }
      ),
    ],
  },
  timestamps
)
incident.index(
  { userId: 1, projectId: 1, serviceId: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
)
for (const field of ['startedAt', 'resolvedAt'])
  incident.index({ userId: 1, projectId: 1, [field]: -1 })
const event = {
  ...scoped,
  incidentId: ref('Incident', false),
  createdAt: { type: Date, default: Date.now },
}
const activity = new Schema(
  {
    ...event,
    activityType: text(60, true),
    description: text(500, true),
    relatedServiceId: Schema.Types.ObjectId,
  },
  { versionKey: false }
)
activity.index({ userId: 1, projectId: 1, createdAt: -1 })
const notification = new Schema(
  {
    ...event,
    title: text(80, true),
    message: text(500, true),
    type: text(60, true),
    isRead: { type: Boolean, default: false },
  },
  { versionKey: false }
)
notification.index({ userId: 1, projectId: 1, createdAt: -1 })
module.exports = {
  User: model('User', user),
  Project: model('Project', project),
  Incident: model('Incident', incident),
  Activity: model('ActivityLog', activity),
  Notification: model('Notification', notification),
  environments,
  types,
  statuses,
  severities,
  phases,
}
