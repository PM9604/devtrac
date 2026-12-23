const express = require('express')
const helmet = require('helmet')
const cors = require('cors')
const cookies = require('cookie-parser')
const config = require('./config/env')
const { check, errorHandler } = require('./utils/http')
const app = express()
if (config.proxy) app.set('trust proxy', config.proxy)
app.disable('x-powered-by')
app.use(helmet())
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  check(!req.headers.origin || req.headers.origin === config.origin, 403, 'Origin rejected')
  next()
})
app.use(
  cors({
    origin: config.origin,
    credentials: true,
    allowedHeaders: ['Content-Type', 'X-DevTrace'],
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  })
)
// A cross-origin form cannot supply the custom header. CORS preflights are origin restricted.
app.use((req, res, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method))
    check(req.get('X-DevTrace') === '1', 403, 'Missing X-DevTrace header')
  next()
})
app.use(express.json({ limit: '64kb' }), cookies())
app.use((req, res, next) => {
  req.body ??= {}
  next()
})
app.use('/api', require('./routes'))
app.use((req, res) => res.status(404).json({ success: false, message: 'Route not found' }))
app.use(errorHandler)
module.exports = app
