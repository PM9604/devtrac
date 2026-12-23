const { TestEnvironment } = require('jest-environment-node')
const { MongoMemoryServer } = require('mongodb-memory-server-core')
const mongoose = require('mongoose')
const { randomBytes } = require('node:crypto')

// Load the app and Mongo driver in the host Node realm. The Jest VM's structured
// cloning of BSON client metadata can break the driver handshake.
module.exports = class DatabaseEnvironment extends TestEnvironment {
  async setup() {
    await super.setup()
    this.db = await MongoMemoryServer.create()
    const secret = randomBytes(40).toString('hex')
    Object.assign(process.env, {
      NODE_ENV: 'test',
      MONGODB_URI: this.db.getUri('devtrace_test'),
      CLIENT_URL: 'http://localhost:5173',
      JWT_SECRET: secret,
      MAX_PROJECTS_PER_USER: '2',
      MAX_SERVICES_PER_PROJECT: '8',
      MAX_DEPENDENCIES_PER_PROJECT: '10',
      TRUST_PROXY_HOPS: '0',
      JWT_EXPIRES_IN: '1d',
    })
    const app = require('../src/app')
    await require('../src/config/database').connect()
    this.global.integration = { app, mongoose, secret }
  }
  async teardown() {
    await mongoose.disconnect()
    await this.db?.stop()
    await super.teardown()
  }
}
