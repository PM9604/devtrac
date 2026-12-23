const router = require('express').Router()
const { rateLimit } = require('express-rate-limit')
const mongoose = require('mongoose')
const account = require('../controllers/account')
const projects = require('../controllers/projects')
const { auth } = require('../middleware/auth')
const { check, send } = require('../utils/http')
const { only, id, paged } = require('../validators/input')
const { owned, write } = require('../services/records')
const incidents = require('../services/incidents')
const dashboard = require('../services/dashboard')
const { Notification } = require('../models')
const limit = (max, perUser = false) =>
  rateLimit({
    windowMs: 60000,
    limit: max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    ...(perUser ? { keyGenerator: (req) => String(req.user._id) } : {}),
    message: { success: false, message: 'Too many requests. Wait a minute and retry.' },
  })
const authentication = limit(20),
  analysis = limit(60, true)
router.get('/health', (req, res) => {
  check(mongoose.connection.readyState === 1, 503, 'Database unavailable')
  send(res, { status: 'ready' })
})
router.use(limit(360))
router.use((req, res, next) => {
  check(mongoose.connection.readyState === 1, 503, 'Database unavailable')
  next()
})
router.post('/auth/register', authentication, account.register)
router.post('/auth/login', authentication, account.login)
router.use(auth)
router.get('/auth/me', account.me)
router.post('/auth/logout', account.logout)
router.patch('/auth/password', authentication, account.password)
router.get('/settings', account.me)
router.patch('/settings', account.settings)
router.route('/projects').get(projects.list).post(projects.create)
const project = '/projects/:projectId'
router.route(project).get(projects.snapshot).patch(projects.edit).delete(projects.remove)
router
  .route(project + '/services')
  .get(projects.services)
  .post(projects.addService)
router
  .route(project + '/services/:serviceId')
  .get(projects.service)
  .patch(projects.editService)
  .delete(projects.removeService)
router.get(project + '/services/:serviceId/analytics', analysis, projects.details)
router.get(project + '/graph', projects.snapshot)
router.patch(project + '/graph/positions', projects.positions)
router.post(project + '/dependencies', projects.addEdge)
router.delete(project + '/dependencies/:dependencyId', projects.removeEdge)
router.get(project + '/cycles', projects.cycles)
router.get(project + '/impact/:serviceId', analysis, projects.analysis)
router.post(project + '/simulations', analysis, only('serviceId'), projects.analysis)
router.get('/incidents', async (req, res) => send(res, await incidents.list(req.user, req.query)))
router.get('/incidents/:id', async (req, res) =>
  send(res, await incidents.get(req.user, req.params.id))
)
router.post(
  '/incidents',
  only('projectId', 'serviceId', 'title', 'severity', 'reason'),
  async (req, res) => send(res, await write(req.user, (u) => incidents.open(u, req.body)), 201)
)
for (const action of ['acknowledge', 'resolve']) {
  const resolve = action === 'resolve'
  router.patch(
    '/incidents/:id/' + action,
    only(...(resolve ? ['resolutionNotes'] : [])),
    async (req, res) =>
      send(res, await write(req.user, (u) => incidents.transition(u, req.params.id, resolve, req.body)))
  )
}
router.get(['/dashboard/overview', '/dashboard/analytics'], analysis, async (req, res) =>
  send(res, await dashboard.overview(req.user, req.query))
)
router.get('/dashboard/activity', async (req, res) =>
  send(res, await dashboard.activity(req.user, req.query))
)
router.get('/notifications', async (req, res) => {
  const p = await owned(req.user, req.query.projectId)
  const scope = { userId: req.user._id, projectId: p._id }
  send(res, {
    ...(await paged(Notification, scope, req.query)),
    unread: await Notification.countDocuments({ ...scope, isRead: false }),
  })
})
router.patch('/notifications/read-all', only('projectId'), async (req, res) => {
  const p = await owned(req.user, req.body.projectId)
  await Notification.updateMany(
    { userId: req.user._id, projectId: p._id, isRead: false },
    { $set: { isRead: true } }
  )
  send(res, null)
})
router.patch('/notifications/:id/read', only(), async (req, res) => {
  const item = await Notification.findOneAndUpdate(
    { _id: id(req.params.id), userId: req.user._id },
    { $set: { isRead: true } },
    { returnDocument: 'after' }
  )
  check(item, 404, 'Notification not found')
  send(res, item)
})
module.exports = router
