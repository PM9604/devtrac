const jwt = require('jsonwebtoken')
const { User } = require('../models')
const { check } = require('../utils/http')
const env = require('../config/env')
const name = env.production ? '__Host-devtrace' : 'devtrace'
const options = { httpOnly: true, path: '/', sameSite: 'lax', secure: env.production }
function session(res, user) {
  const token = jwt.sign({ sub: String(user._id), version: user.sessionVersion }, env.secret, {
    expiresIn: env.expires,
    issuer: 'devtrace',
  })
  res.cookie(name, token, { ...options, expires: new Date(jwt.decode(token).exp * 1000) })
}
function clear(res) {
  res.clearCookie(name, options)
}
async function auth(req, res, next) {
  let payload
  try {
    payload = jwt.verify(req.cookies[name], env.secret, { algorithms: ['HS256'], issuer: 'devtrace' })
  } catch {
    check(false, 401, 'Please sign in again')
  }
  req.user = await User.findOne({ _id: payload.sub, sessionVersion: payload.version })
  check(req.user, 401, 'Please sign in again')
  next()
}
module.exports = { auth, session, clear }
