function check(ok, status, message) {
  if (!ok) throw Object.assign(new Error(message), { status, public: true })
}
function send(res, data, status = 200, message = 'OK') {
  return res.status(status).json({ success: true, message, data })
}
function log(event, err, info = {}) {
  console.error(
    JSON.stringify({
      time: new Date().toISOString(),
      event,
      error: err?.name,
      code: err?.code,
      ...info,
    })
  )
}
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err)
  let status = 500,
    message = 'Unexpected server error'
  if (err.public) {
    status = err.status
    message = err.message
  } else if (err.code === 11000) {
    status = 409
    message = err.keyPattern?.email
      ? 'An account already uses this email'
      : err.keyPattern?.normalizedName
        ? 'That project name is already in use'
        : 'This service already has an active incident'
  } else if (err.name === 'ValidationError' || err.name === 'CastError') {
    status = 400
    message = 'Invalid or missing fields'
  } else if (err.status === 413) {
    status = 413
    message = 'Request too large'
  } else if (err.status >= 400 && err.status < 500) {
    status = err.status
    message = 'Invalid request'
  } else if (
    /Mongo(Network|ServerSelection|Topology|NotConnected)|MongooseServerSelection/.test(err.name)
  ) {
    status = 503
    message = 'Database unavailable'
  }
  if (status >= 500) log('request.error', err, { method: req.method, route: req.route?.path, status })
  res.status(status).json({ success: false, message })
}
module.exports = { check, send, log, errorHandler }
