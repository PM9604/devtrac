const bcrypt = require('bcrypt')
const { body } = require('express-validator')
const { check, send } = require('../utils/http')
const { User, Project } = require('../models')
const { session, clear } = require('../middleware/auth')
const { str, oneOf, id, only, validate } = require('../validators/input')
const email = body('email')
  .isString()
  .trim()
  .isLength({ max: 254 })
  .isEmail()
  .withMessage('Enter a valid email')
  .toLowerCase()
const password = (field) =>
  body(field)
    .isString()
    .bail()
    .custom(
      (s) =>
        s.length >= 10 &&
        Buffer.byteLength(s) <= 72 &&
        /[A-Z]/.test(s) &&
        /[a-z]/.test(s) &&
        /\d/.test(s)
    )
    .withMessage('Use at least 10 characters, uppercase, lowercase and a number (max 72 bytes)')
const current = (field) =>
  body(field)
    .isString()
    .bail()
    .custom((s) => s.length > 0 && Buffer.byteLength(s) <= 72)
    .withMessage('Enter your password')
function profile({ _id, name, email, preferences }) {
  return { _id, name, email, preferences }
}
const rounds = process.env.NODE_ENV === 'test' ? 4 : 12
exports.register = [
  only('name', 'email', 'password'),
  email,
  password('password'),
  validate,
  async (req, res) => {
    const { name, email, password } = req.body
    const user = await User.create({
      name: str(name, 80, 'name'),
      email,
      passwordHash: await bcrypt.hash(password, rounds),
    })
    session(res, user)
    send(res, profile(user), 201)
  },
]
exports.login = [
  only('email', 'password'),
  email,
  current('password'),
  validate,
  async (req, res) => {
    const { email, password } = req.body
    const user = await User.findOne({ email }).select('+passwordHash')
    check(
      user && (await bcrypt.compare(password, user.passwordHash)),
      401,
      'Incorrect email or password'
    )
    session(res, user)
    send(res, profile(user))
  },
]
exports.logout = [
  only(),
  async (req, res) => {
    await User.updateOne({ _id: req.user._id }, { $inc: { sessionVersion: 1 } })
    clear(res)
    send(res, null)
  },
]
exports.password = [
  only('currentPassword', 'password'),
  current('currentPassword'),
  password('password'),
  validate,
  async (req, res) => {
    const { currentPassword, password } = req.body
    const user = await User.findById(req.user._id).select('+passwordHash')
    check(
      await bcrypt.compare(currentPassword, user.passwordHash),
      400,
      'Current password is incorrect'
    )
    const updated = await User.findOneAndUpdate(
      { _id: user._id, sessionVersion: req.user.sessionVersion },
      { $set: { passwordHash: await bcrypt.hash(password, rounds) }, $inc: { sessionVersion: 1 } },
      { returnDocument: 'after' }
    )
    check(updated, 409, 'Session changed. Sign in again')
    session(res, updated)
    send(res, profile(updated))
  },
]
exports.me = (req, res) => send(res, profile(req.user))
exports.settings = [
  only('name', 'theme', 'notifications', 'defaultProject'),
  async (req, res) => {
    const { name, theme, notifications, defaultProject } = req.body
    const data = {}
    if (name !== undefined) data.name = str(name, 80, 'name')
    if (theme !== undefined) data['preferences.theme'] = oneOf(theme, ['dark', 'light'], 'theme')
    if (notifications !== undefined)
      data['preferences.notifications'] = oneOf(notifications, [true, false], 'notification preference')
    if (defaultProject !== undefined) {
      if (defaultProject !== null)
        check(
          await Project.exists({ _id: id(defaultProject), userId: req.user._id }),
          404,
          'Project not found'
        )
      data['preferences.defaultProject'] = defaultProject
    }
    check(Object.keys(data).length, 400, 'No settings supplied')
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: data },
      { returnDocument: 'after', runValidators: true }
    )
    send(res, profile(user))
  },
]
