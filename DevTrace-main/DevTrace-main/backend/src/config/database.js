const mongoose = require('mongoose')
const env = require('./env')
const { User, Project, Incident, Activity, Notification } = require('../models')
mongoose.set('bufferCommands', false)
async function connect() {
  await mongoose.connect(env.uri, { serverSelectionTimeoutMS: 5000, socketTimeoutMS: 15000 })
  await Promise.all(
    [User, Project, Incident, Activity, Notification].map((model) => model.createIndexes())
  )
}
module.exports = { connect }
