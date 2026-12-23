const { MongoMemoryServer } = require('mongodb-memory-server-core')
const path = require('node:path')
const fs = require('node:fs')
async function startMongo() {
  const dbPath = path.resolve('.local/db')
  fs.mkdirSync(dbPath, { recursive: true })
  const db = await MongoMemoryServer.create({
    instance: {
      ip: '127.0.0.1',
      port: 27028,
      portGeneration: false,
      dbPath,
      storageEngine: 'wiredTiger',
    },
  })
  if (db.instanceInfo.port !== 27028) {
    await db.stop({ doCleanup: false })
    throw new Error('Port 27028 is already occupied')
  }
  console.log('Local MongoDB listening on 127.0.0.1:27028')
  return db
}
module.exports = startMongo
if (require.main === module)
  startMongo().then(async (db) => {
    const mongoose = require('mongoose')
    await mongoose.connect(db.getUri('devtrace'))
    console.log(await mongoose.connection.db.admin().ping())
    await mongoose.disconnect()
    await db.stop({ doCleanup: false })
  })
