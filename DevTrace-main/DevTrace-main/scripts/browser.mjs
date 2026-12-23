import { chromium } from 'playwright-core'
import { MongoMemoryServer } from 'mongodb-memory-server-core'
import { randomBytes } from 'node:crypto'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { once } from 'node:events'
import { build } from 'vite'
import assert from 'node:assert/strict'
import express from 'express'
import mongoose from 'mongoose'
const require = createRequire(import.meta.url)
const dir = resolve('.local/browser')
process.env.VITE_API_URL = '/api'
if (!process.argv.includes('--reuse'))
  await build({ root: resolve('frontend'), logLevel: 'error', build: { outDir: dir } })
const db = await MongoMemoryServer.create()
const site = express()
const server = site.listen(0, '127.0.0.1')
await once(server, 'listening')
const base = 'http://127.0.0.1:' + server.address().port
let browser, page
try {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    MONGODB_URI: db.getUri('browser'),
    CLIENT_URL: base,
    JWT_SECRET: randomBytes(48).toString('hex'),
    JWT_EXPIRES_IN: '1h',
    TRUST_PROXY_HOPS: '0',
    MAX_PROJECTS_PER_USER: '20',
    MAX_SERVICES_PER_PROJECT: '100',
    MAX_DEPENDENCIES_PER_PROJECT: '500',
  })
  await require('../backend/src/config/database').connect()
  const app = require('../backend/src/app')
  site.use((req, res, next) => (req.path.startsWith('/api/') ? app(req, res, next) : next()))
  site.use(express.static(dir))
  site.get('/{*splat}', (req, res) => res.sendFile('index.html', { root: dir }))
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
  page = await browser.newPage({ viewport: { width: 1440, height: 940 } })
  const errors = []
  let expectedConflict
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('response', (r) => {
    if (r.status() === 409 && r.request().method() === 'PATCH' && r.url() === expectedConflict) {
      expectedConflict = undefined
      return
    }
    if (r.status() >= 400 && !(r.url().endsWith('/auth/me') && r.status() === 401)) {
      errors.push('HTTP ' + r.status() + ' ' + r.url())
    }
  })
  page.setDefaultTimeout(12000)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const link = (name) => page.getByRole('link', { name, exact: true })
  const input = (name, value) => page.locator('[name="' + name + '"]').fill(value)
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready)
    await page.locator('[role="status"]').last().waitFor({ state: 'hidden' })
    await page.waitForTimeout(450)
    if (process.argv.includes('--screenshots'))
      await page.screenshot({ path: 'screenshots/' + name + '.png', animations: 'disabled' })
    console.log('Checked', name)
  }
  const api = async (path, method = 'GET', data) => {
    const response = await page.request.fetch(base + '/api' + path, {
      method,
      data,
      headers: { 'X-DevTrace': '1', Origin: base },
    })
    const body = await response.json()
    assert.ok(body.success, body.message)
    return body.data
  }
  await page.goto(base)
  await link('Create account').waitFor()
  await shot('login')
  await link('Create account').click()
  await input('name', 'Alex Morgan')
  await input('email', 'alex@example.test')
  const password = 'DevTrace' + randomBytes(10).toString('hex') + '9'
  await input('password', password)
  await button('Create account').click()
  await button('Create project').click()
  await input('name', 'Commerce Platform')
  await page.getByRole('dialog').getByRole('button', { name: 'Create project' }).click()
  await page.getByText('Start your dependency map').waitFor()
  await link('Add service').first().click()
  await input('name', 'Frontend')
  await input('ownerLabel', 'Experience')
  await page.locator('[name="status"]').selectOption('Operational')
  await button('Add service').click()
  await link('Frontend').waitFor()
  let [project] = await api('/projects')
  const url = '/projects/' + project._id
  project = await api(url)
  const change = async (path, body) => {
    project = await api(url + path, 'POST', { ...body, graphRevision: project.graphRevision })
  }
  for (const [name, type, ownerLabel, status] of [
    ['API Gateway', 'API', 'Platform', 'Operational'],
    ['Orders', 'API', 'Commerce', 'Operational'],
    ['Payments', 'API', 'Billing', 'Degraded'],
    ['Inventory', 'Worker', 'Fulfillment', 'Operational'],
    ['Database', 'Database', 'Platform', 'Operational'],
    ['Auth', 'API', 'Identity', 'Unknown'],
  ]) {
    await change('/services', { name, type, environment: 'Production', ownerLabel, status })
  }
  const ids = Object.fromEntries(project.services.map((s) => [s.name, s._id]))
  for (const [a, b] of [
    ['Frontend', 'API Gateway'],
    ['API Gateway', 'Orders'],
    ['Orders', 'Payments'],
    ['Orders', 'Inventory'],
    ['Payments', 'Database'],
    ['Inventory', 'Database'],
  ]) {
    await change('/dependencies', { sourceServiceId: ids[a], targetServiceId: ids[b] })
  }
  await page.reload()
  await link('Payments').waitFor()
  await link('Dependency map').click()
  await button('Add dependency').click()
  await page.getByLabel('A · Dependent options').selectOption(ids['API Gateway'])
  await page.getByLabel('B · Dependency options').selectOption(ids.Auth)
  await page.getByRole('dialog').getByRole('button', { name: 'Add dependency' }).click()
  await page.getByText(/Graph revision 14/).waitFor()
  await page.locator('.node').first().waitFor()
  await shot('map')
  const node = page.locator('.node').filter({ hasText: 'Payments' })
  const bounds = await node.boundingBox()
  await page.mouse.move(bounds.x + 12, bounds.y + 12)
  await page.mouse.down()
  await page.mouse.move(bounds.x + 24, bounds.y - 40, { steps: 8 })
  await page.mouse.up()
  await page.getByText(/Graph revision 15/).waitFor()
  const moved = (await api(url)).services.find((s) => s._id === ids.Payments)
  assert.ok(moved.position && Number.isFinite(moved.position.y))
  await button('Reset layout').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Reset layout' }).click()
  await page.getByText(/Graph revision 16/).waitFor()
  await link('Failure simulator').click()
  await page.getByLabel('Select service').selectOption(ids.Payments)
  const state = async () =>
    Promise.all(
      [
        url + '/graph',
        '/incidents?projectId=' + project._id,
        '/notifications?projectId=' + project._id,
      ].map((path) => api(path))
    )
  const before = await state()
  await button('Run simulation').click()
  await page.getByText(/3 of 6 other services/).waitFor()
  await shot('simulation')
  await button('List').click()
  await page.getByRole('table').getByText('Simulated failure').waitFor()
  await button('Map').click()
  await button('Reset simulation').click()
  assert.equal(await page.getByText('Potential impact').count(), 0)
  assert.deepEqual(await state(), before)
  await link('Incidents').click()
  await button('New incident').click()
  await page.locator('[name=serviceId]').selectOption(ids.Payments)
  await input('title', 'Delayed payment responses')
  await input('reason', 'Checkout team reported a delay.')
  await page.locator('[name=severity]').selectOption('High')
  await button('Open incident').click()
  await button('Acknowledge').click()
  await button('Acknowledge').waitFor({ state: 'hidden' })
  await button('Resolve incident').click()
  await input('resolutionNotes', 'Verified normal response times with the billing team.')
  await button('Confirm resolution').click()
  await page.getByText('Verified normal response times with the billing team.').waitFor()
  await shot('incident')
  await link('Overview').click()
  await page.getByText('Most depended-on services').waitFor()
  await shot('overview')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('mobile')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await button('Open navigation').click()
  await link('Services').click()
  await link('Payments').click()
  await page.getByText(/3 of 6 other services/).waitFor()
  await button('Switch theme').click()
  await page.locator('html[data-theme=light]').waitFor()
  await shot('service-mobile')
  await button('Open navigation').click()
  await link('Failure simulator').click()
  await page.getByLabel('Select service').selectOption(ids.Payments)
  await button('Run simulation').click()
  await page.getByText('Potential impact').waitFor()
  const other = await api('/projects', 'POST', { name: 'Second workspace' })
  await button('Refresh').click()
  await page.locator('option[value="' + other._id + '"]').waitFor({ state: 'attached' })
  await page.getByLabel('Switch project').selectOption(other._id)
  await page.getByText('Start your dependency map').waitFor()
  assert.equal(await page.getByText('Potential impact').count(), 0)
  await page.setViewportSize({ width: 1440, height: 940 })
  await link('Projects').click()
  await button('Edit Second workspace').click()
  await input('name', 'Sandbox')
  await button('Save changes').click()
  await button('Delete Sandbox').click()
  await button('Delete project').click()
  await button('Delete Sandbox').waitFor({ state: 'hidden' })
  await link('Services').click()
  await button('Delete Auth').click()
  await button('Delete').click()
  await link('Auth').waitFor({ state: 'hidden' })
  await link('Edit Payments').click()
  await page.locator('[name=status]').selectOption('Operational')
  await button('Save changes').click()
  await link('Payments').waitFor()
  assert.equal((await api(url + '/services/' + ids.Payments)).status, 'Operational')
  // Simulate another tab editing a different field while this form has an unsaved draft.
  await link('Edit Frontend').click()
  await input('ownerLabel', 'Checkout team')
  const servicePath = url + '/services/' + ids.Frontend
  await api(servicePath, 'PATCH', {
    graphRevision: (await api(url)).graphRevision,
    description: 'Updated in another tab',
  })
  await button('Refresh').click()
  await button('Update draft').waitFor()
  assert.equal(await page.locator('[name=ownerLabel]').inputValue(), 'Checkout team')
  assert.ok(await button('Save changes').isDisabled())
  await button('Update draft').click()
  await button('Save changes').click()
  await link('Frontend').waitFor()
  const merged = await api(servicePath)
  assert.equal(merged.ownerLabel, 'Checkout team')
  assert.equal(merged.description, 'Updated in another tab')
  console.log('Verified concurrent service edits in MongoDB')
  // Race a save with a competing write after the editor has checked its local revision.
  await link('Edit Frontend').click()
  await input('ownerLabel', 'Local owner')
  const endpoint = base + '/api' + servicePath
  expectedConflict = endpoint
  await page.route(
    endpoint,
    async (route) => {
      if (route.request().method() === 'PATCH') {
        await api(servicePath, 'PATCH', {
          graphRevision: (await api(url)).graphRevision,
          ownerLabel: 'Remote owner',
        })
      }
      await route.continue()
    },
    { times: 1 }
  )
  await button('Save changes').click()
  await button('Reload').click()
  await button('Use saved Owner or team').waitFor()
  assert.equal(expectedConflict, undefined)
  assert.equal(await page.locator('[name=ownerLabel]').inputValue(), 'Local owner')
  assert.equal((await api(servicePath)).ownerLabel, 'Remote owner')
  await button('Keep my remaining edits').click()
  await button('Save changes').click()
  await link('Frontend').waitFor()
  assert.equal((await api(servicePath)).ownerLabel, 'Local owner')
  console.log('Verified HTTP 409 recovery and explicit conflict resolution')
  await button('Log out').click()
  await input('email', 'alex@example.test')
  await input('password', password)
  await button('Sign in').click()
  await page.getByText('Most depended-on services').waitFor()
  assert.deepEqual(errors, [])
  console.log('Browser workflow passed')
} catch (err) {
  if (page) {
    console.error((await page.locator('body').innerText()).slice(-1100))
    await page.screenshot({ path: '.local/failure.png' })
  }
  throw err
} finally {
  await browser?.close()
  server.close()
  await mongoose.disconnect()
  await db.stop()
}
