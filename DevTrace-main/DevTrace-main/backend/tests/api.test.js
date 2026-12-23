/** @jest-environment ./tests/environment.js */
const { app, mongoose, secret } = integration
const request = require('supertest')
const jwt = require('jsonwebtoken')

const origin = 'http://localhost:5173'
let alice, bob, proj, p, other, incident
const ids = {},
  person = { name: 'Alice', email: 'alice@example.test', password: 'StrongPassword123' }
const fake = '0123456789abcdef01234567'
const service = (name) => ({
  name,
  environment: 'Production',
  type: 'API',
  ownerLabel: 'Platform',
  technologies: ['Node.js'],
})
const call = (agent, verb, url, body) =>
  agent[verb]('/api' + url)
    .set('X-DevTrace', '1')
    .set('Origin', origin)
    .send(body)
const get = (url, agent = alice) => call(agent, 'get', url)
const post = (url, body, agent = alice) => call(agent, 'post', url, body)
const patch = (url, body, agent = alice) => call(agent, 'patch', url, body)
async function ok(response, status = 200) {
  const res = await response
  if (res.status !== status)
    throw new Error(JSON.stringify({ expected: status, status: res.status, body: res.body }))
  expect(res.body.success).toBe(true)
  return res.body.data
}
const edit = (url, body = {}, verb = 'post', project = proj) =>
  call(alice, verb, '/projects/' + project._id + url, { graphRevision: project.graphRevision, ...body })
async function mutate(url, body, method = 'post') {
  proj = await ok(edit(url, body, method), method === 'post' ? 201 : 200)
}
beforeAll(() => {
  alice = request.agent(app)
  bob = request.agent(app)
})
test('no cookie, expired JWT, missing CSRF header and untrusted origin rejected', async () => {
  await get('/projects', request(app)).expect(401)
  const expired = jwt.sign({ sub: fake, version: 0 }, secret, { expiresIn: -1, issuer: 'devtrace' })
  await request(app)
    .get('/api/auth/me')
    .set('Cookie', 'devtrace=' + expired)
    .expect(401)
  await request(app).post('/api/auth/login').send(person).expect(403)
  await post('/auth/login', person).set('Origin', 'https://untrusted.invalid').expect(403)
  await get('/health').expect(200)
})
test('registration validation, duplicate email, login and logout', async () => {
  await post('/auth/register', { ...person, email: 'broken' }).expect(400)
  await post('/auth/register', { ...person, password: 'weak' }).expect(400)
  const account = await ok(post('/auth/register', person), 201)
  expect(account.passwordHash).toBeUndefined()
  await post('/auth/register', { ...person, email: person.email.toUpperCase() }).expect(409)
  await post('/auth/logout', {}).expect(200)
  await get('/auth/me').expect(401)
  await post('/auth/login', { email: person.email, password: 'incorrect' }).expect(401)
  await post('/auth/login', { email: person.email, password: person.password }).expect(200)
  await post('/auth/register', { ...person, email: 'bob@example.test' }, bob).expect(201)
  expect(await ok(get('/projects'))).toEqual([])
})
test('create, update, switch and isolate projects, limits, replacement graph rejection', async () => {
  proj = await ok(post('/projects', { name: ' Core ' }), 201)
  p = '/projects/' + proj._id
  await post('/projects', { name: 'core' }).expect(409)
  await mutate('', { name: 'Core Systems', description: 'Core services' }, 'patch')
  await edit('', { services: [] }, 'patch').expect(400)
  await edit('', { userId: fake }, 'patch').expect(400)
  other = await ok(post('/projects', { name: 'Web' }), 201)
  await post('/projects', { name: 'Third' }).expect(409)
  expect((await ok(get('/projects'))).length).toBe(2)
  expect((await ok(get('/projects/' + other._id))).services).toEqual([])
  await get(p, bob).expect(404)
  await post('/projects', { name: 'Core Systems' }, bob).expect(201)
  await patch('/settings', { defaultProject: proj._id }, bob).expect(404)
  await patch('/settings', { defaultProject: other._id, theme: 'light' }).expect(200)
  expect((await ok(get('/settings'))).preferences.theme).toBe('light')
  await get('/dashboard/overview').expect(400)
  await get('/incidents').expect(400)
  const stats = await ok(get('/dashboard/overview?projectId=' + proj._id))
  expect(stats).toMatchObject({ projects: 2, services: 0, dependencies: 0, mttrMs: null, ranking: [] })
})
test('unsafe links, mass assignment, oversized requests and invalid fields', async () => {
  for (const repositoryUrl of [
    'http://example.org',
    'javascript:void(0)',
    'https://user:pass@example.org',
    'https://@example.org',
    'https://',
  ]) {
    await edit('/services', { ...service('test'), repositoryUrl }).expect(400)
  }
  await edit('/services', { ...service('x'), status: 'Simulated' }).expect(400)
  await edit('/services', { ...service('x'), _id: fake }).expect(400)
  await edit('/services', { ...service('x'), ownerLabel: { $ne: null } }).expect(400)
  await edit('/services', { description: 'x'.repeat(70000) }).expect(413)
})
test('create and edit services and reject duplicate and stale edits', async () => {
  for (const name of [
    'Frontend',
    'API Gateway',
    'Orders',
    'Payments',
    'Inventory',
    'Database',
    'Auth',
  ]) {
    await mutate('/services', service(name))
    ids[name] = proj.services.at(-1)._id
  }
  await edit('/services', service(' payments ')).expect(409)
  await mutate(
    '/services/' + ids.Payments,
    { repositoryUrl: 'https://example.org/team/payments', status: 'Operational' },
    'patch'
  )
  await edit('/services/' + ids.Orders, { name: ' Payments ' }, 'patch').expect(409)
  await edit('/services', { ...service('Stale'), graphRevision: 0 }).expect(409)
  await patch(p + '/services/' + ids.Orders, { status: 'Down' }).expect(400)
  expect((await ok(get(p + '/services?search=node&limit=2&type=API&sort=status'))).items).toHaveLength(
    2
  )
  expect((await ok(get(p + '/services/' + ids.Payments))).status).toBe('Operational')
  other = await ok(edit('/services', service('Payments'), 'post', other), 201)
})
const edge = (sourceServiceId, targetServiceId) => ({ sourceServiceId, targetServiceId })
test('directed edges, missing, duplicate, self and cross-project endpoint checks', async () => {
  for (const [a, b] of [
    ['Frontend', 'API Gateway'],
    ['API Gateway', 'Orders'],
    ['Orders', 'Payments'],
    ['Orders', 'Inventory'],
    ['Payments', 'Database'],
    ['Inventory', 'Database'],
    ['API Gateway', 'Auth'],
  ]) {
    await mutate('/dependencies', edge(ids[a], ids[b]))
  }
  for (const [a, b, status] of [
    [ids.Orders, ids.Payments, 409],
    [ids.Orders, ids.Orders, 400],
    [ids.Orders, other.services[0]._id, 400],
    [ids.Orders, fake, 400],
  ]) {
    await edit('/dependencies', edge(a, b)).expect(status)
  }
  await edit('/dependencies', {}).expect(400)
  await get(p + '/impact/' + ids.Payments, bob).expect(404)
  await post(p + '/simulations', { serviceId: ids.Payments }, bob).expect(404)
  await post(p + '/simulations', { serviceId: other.services[0]._id }).expect(404)
})
test('Payments uses full graph, shortest paths, 50% High, read-only simulation', async () => {
  const snapshot = () =>
    Promise.all(
      [
        p + '/graph',
        '/incidents?projectId=' + proj._id,
        '/notifications?projectId=' + proj._id,
        '/dashboard/activity?projectId=' + proj._id,
      ].map((url) => ok(get(url)))
    )
  const before = await snapshot()
  await get(p + '/services?limit=1').expect(200)
  const result = await ok(post(p + '/simulations', { serviceId: ids.Payments }))
  expect(result).toEqual(await ok(get(p + '/impact/' + ids.Payments)))
  expect(result).toMatchObject({
    direct: 1,
    indirect: 2,
    total: 3,
    percentage: 50,
    risk: 'High',
    graphRevision: proj.graphRevision,
  })
  expect(result.affected).toEqual([
    { id: ids.Orders, distance: 1 },
    { id: ids['API Gateway'], distance: 2 },
    { id: ids.Frontend, distance: 3 },
  ])
  expect(result.predecessors).toEqual({
    [ids.Orders]: ids.Payments,
    [ids['API Gateway']]: ids.Orders,
    [ids.Frontend]: ids['API Gateway'],
  })
  expect(result.unaffected.sort()).toEqual([ids.Inventory, ids.Database, ids.Auth].sort())
  expect(await snapshot()).toEqual(before)
  const stats = await ok(get('/dashboard/analytics?projectId=' + proj._id))
  expect(stats).toMatchObject({
    services: 7,
    dependencies: 7,
    distribution: { Operational: 1, Unknown: 6 },
  })
  expect(stats.ranking[0]).toMatchObject({ id: ids.Database, total: 5 })
})
test('concurrent revision checks, positions reload, graph limits and real cycles', async () => {
  const positions = [{ serviceId: ids.Payments, x: 9.5, y: -8 }]
  const responses = await Promise.all(
    [1, 2].map(() => edit('/graph/positions', { positions }, 'patch'))
  )
  expect(responses.map((r) => r.status).sort()).toEqual([200, 409])
  proj = await ok(get(p))
  expect(proj.services.find((s) => s.name === 'Payments').position).toEqual({ x: 9.5, y: -8 })
  await edit('/graph/positions', { positions: [{ ...positions[0], x: 100001 }] }, 'patch').expect(400)
  await mutate('/services', service('Extra'))
  await edit('/services', service('Over limit')).expect(409)
  const extra = proj.services.at(-1)._id
  for (const [a, b] of [
    [extra, ids.Database],
    [ids.Database, extra],
    [ids.Orders, extra],
  ])
    await mutate('/dependencies', edge(a, b))
  await edit('/dependencies', edge(ids.Auth, extra)).expect(409)
  expect((await ok(get(p + '/cycles'))).serviceIds.sort()).toEqual([ids.Database, extra].sort())
  await edit('/dependencies/' + proj.dependencies[0]._id, { graphRevision: 0 }, 'delete').expect(409)
  await mutate('/dependencies/' + proj.dependencies.at(-1)._id, {}, 'delete')
  await mutate('/services/' + extra, {}, 'delete')
  expect(proj.dependencies.length).toBe(7)
})
test('simultaneous incidents, partial unique index, isolation, active service protection', async () => {
  const body = {
    projectId: proj._id,
    serviceId: ids.Payments,
    title: 'Timeout',
    reason: 'Delayed response',
    severity: 'High',
  }
  await post('/incidents', { ...body, serviceId: fake }).expect(404)
  const results = await Promise.all([post('/incidents', body), post('/incidents', body)])
  expect(results.map((r) => r.status).sort()).toEqual([201, 409])
  incident = results.find((r) => r.status === 201).body.data
  expect(incident.status).toEqual('Open')
  const indexes = await mongoose.connection.collection('incidents').indexes()
  expect(indexes.some((i) => i.unique && i.partialFilterExpression.isActive)).toBe(true)
  await get('/incidents/' + incident._id, bob).expect(404)
  await patch('/incidents/' + incident._id + '/acknowledge', {}, bob).expect(404)
  await edit('/services/' + ids.Payments, {}, 'delete').expect(409)
})
test('acknowledge, resolve, invalid transitions, duration, activity and notifications', async () => {
  const url = '/incidents/' + incident._id
  await patch(url + '/acknowledge', {}).expect(200)
  await patch(url + '/acknowledge', {}).expect(409)
  await patch(url + '/resolve', { resolutionNotes: ' ' }).expect(400)
  incident = await ok(patch(url + '/resolve', { resolutionNotes: 'Fixed' }))
  expect(incident.timeline.map((t) => t.status)).toEqual(['Open', 'Acknowledged', 'Resolved'])
  expect(incident.durationMs).toBe(Date.parse(incident.resolvedAt) - Date.parse(incident.startedAt))
  expect(incident.durationMs).toBeGreaterThan(0)
  await patch(url + '/resolve', { resolutionNotes: 'again' }).expect(409)
  expect((await ok(get(url))).durationMs).toBe(incident.durationMs)
  for (const status of ['Down', 'Down', 'Operational'])
    await mutate('/services/' + ids.Payments, { status }, 'patch')
  const feed = await ok(get('/notifications?projectId=' + proj._id))
  expect(feed.unread).toBe(5)
  await patch('/notifications/' + feed.items[0]._id + '/read', {}, bob).expect(404)
  await patch('/notifications/' + feed.items[0]._id + '/read', {}).expect(200)
  await patch('/notifications/read-all', { projectId: proj._id }).expect(200)
  expect((await ok(get('/notifications?projectId=' + proj._id))).unread).toBe(0)
  expect((await ok(get(p + '/services/' + ids.Payments + '/analytics'))).incidents).toHaveLength(1)
  expect(
    (await ok(get('/incidents?projectId=' + proj._id + '&search=timeout&status=Resolved'))).total
  ).toBe(1)
})
test('trend counts use distinct start and resolution times', async () => {
  await mongoose.connection
    .collection('incidents')
    .updateOne(
      { _id: new mongoose.Types.ObjectId(incident._id) },
      { $set: { startedAt: new Date(Date.now() - 7200000), durationMs: 7200000 } }
    )
  const stats = await ok(get('/dashboard/overview?projectId=' + proj._id + '&range=1h'))
  expect(stats.trend.reduce((n, b) => n + b.opened, 0)).toBe(0)
  expect(stats.trend.reduce((n, b) => n + b.resolved, 0)).toBe(1)
  expect(stats.mttrMs).toBe(7200000)
  expect(stats.resolved).toBe(1)
  const daily = await ok(get('/dashboard/overview?projectId=' + proj._id + '&range=24h'))
  expect(daily.trend.reduce((n, b) => n + b.opened, 0)).toBe(1)
  await get('/dashboard/activity?projectId=' + proj._id + '&range=wrong').expect(400)
})
test('new incident, direct resolution, deletion keeps snapshots', async () => {
  const next = await ok(
    post('/incidents', {
      projectId: proj._id,
      serviceId: ids.Payments,
      title: 'Later',
      reason: 'New',
      severity: 'Critical',
    }),
    201
  )
  const closed = await ok(patch('/incidents/' + next._id + '/resolve', { resolutionNotes: 'Done' }))
  expect(closed.timeline).toHaveLength(2)
  await mutate('/services/' + ids.Payments, {}, 'delete')
  expect(proj.dependencies.length).toBe(5)
  expect((await ok(get('/incidents/' + next._id))).serviceNameSnapshot).toBe('Payments')
  await edit('', {}, 'delete').expect(200)
  await get(p).expect(404)
  await get('/incidents/' + next._id).expect(404)
  expect(await mongoose.connection.collection('notifications').countDocuments()).toBe(0)
})
test('password change rotates authentication', async () => {
  const password = 'ChangedPassword78'
  await patch('/auth/password', { currentPassword: person.password, password }).expect(200)
  await get('/auth/me').expect(200)
  await post('/auth/login', { email: person.email, password: person.password }).expect(401)
  await post('/auth/login', { email: person.email, password }).expect(200)
})
test('preferences suppress new notifications and incident status leaves health intact', async () => {
  await patch('/settings', { notifications: false }).expect(200)
  const serviceId = other.services[0]._id
  other = await ok(edit('/services/' + serviceId, { status: 'Down' }, 'patch', other))
  const issue = await ok(
    post('/incidents', {
      projectId: other._id,
      serviceId,
      title: 'A new issue',
      reason: 'Test',
      severity: 'Warning',
    }),
    201
  )
  await patch('/incidents/' + issue._id + '/resolve', { resolutionNotes: 'Done' }).expect(200)
  const service = await ok(get('/projects/' + other._id + '/services/' + serviceId))
  expect(service.status).toBe('Down')
  expect((await ok(get('/notifications?projectId=' + other._id))).total).toBe(0)
})
test('concurrent project count limit is enforced and ownership is checked on direct edits', async () => {
  const results = await Promise.all(['First', 'Second'].map((name) => post('/projects', { name })))
  expect(results.map((r) => r.status).sort()).toEqual([201, 409])
  await patch(
    '/projects/' + other._id + '/services/' + other.services[0]._id,
    { graphRevision: other.graphRevision, status: 'Operational' },
    bob
  ).expect(404)
})
test('concurrent creation and deletion cannot leave a dangling active incident', async () => {
  const serviceId = other.services[0]._id
  const [create, remove] = await Promise.all([
    post('/incidents', {
      projectId: other._id,
      serviceId,
      title: 'Race',
      reason: 'Test',
      severity: 'High',
    }),
    edit('/services/' + serviceId, {}, 'delete', other),
  ])
  expect([
    [201, 409],
    [404, 200],
  ]).toContainEqual([create.status, remove.status])
})
test('analysis has a separate per-account request budget', async () => {
  const responses = []
  for (let i = 0; i < 61; i++)
    responses.push((await get('/dashboard/overview?projectId=' + other._id)).status)
  expect(responses).toContain(200)
  expect(responses.at(-1)).toBe(429)
})
test('unavailable database gives controlled errors', async () => {
  await mongoose.disconnect()
  await get('/health').expect(503)
  await get('/projects').expect(503)
})
