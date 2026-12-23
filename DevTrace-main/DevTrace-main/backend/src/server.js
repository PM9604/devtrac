const env = require('./config/env')
const { connect } = require('./config/database')
const mongoose = require('mongoose')
const app = require('./app')
const { log } = require('./utils/http')
let server,
  closing = false
async function shutdown(code = 0) {
  if (closing) return
  closing = true
  const deadline = setTimeout(() => process.exit(1), 12000)
  deadline.unref()
  if (server) await new Promise((resolve) => server.close(resolve))
  await mongoose.disconnect()
  process.exitCode = code
}
mongoose.connection.on('error', (err) => log('mongo.error', err))
connect()
  .then(() => {
    server = app.listen(env.port, () => console.log(JSON.stringify({ event: 'ready', port: env.port })))
    server.on('error', (err) => {
      log('listen.failed', err)
      shutdown(1)
    })
  })
  .catch((err) => {
    log('startup.failed', err)
    shutdown(1)
  })
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => shutdown())
