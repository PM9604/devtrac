const { check } = require('../utils/http')
const { validationResult } = require('express-validator')
function validate(req, res, next) {
  const error = validationResult(req).array({ onlyFirstError: true })[0]
  check(!error, 400, error?.msg)
  next()
}
function fields(obj, allowed) {
  check(
    obj &&
      typeof obj === 'object' &&
      !Array.isArray(obj) &&
      Object.keys(obj).every((k) => allowed.includes(k)),
    400,
    'Unexpected fields'
  )
  return obj
}
function only(...names) {
  return (req, res, next) => {
    fields(req.body ?? {}, names)
    next()
  }
}
function str(value, max, label, required = true) {
  check(
    typeof value === 'string' &&
      (!required || value.trim()) &&
      value.trim().length <= max &&
      !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value),
    400,
    'Invalid ' + label + ' (max ' + max + ' characters)'
  )
  return value.trim()
}
function id(value) {
  check(typeof value === 'string' && /^[a-f\d]{24}$/.test(value), 400, 'Invalid resource ID')
  return value
}
function oneOf(value, values, label) {
  check(values.includes(value), 400, 'Invalid ' + label)
  return value
}
function repository(value) {
  const url = str(value, 500, 'repository URL', false)
  if (!url) return ''
  let valid = false
  try {
    const parsed = new URL(url)
    valid =
      /^https:\/\/[^/?#\\\s]+(:\d+)?([/?#]|$)/i.test(url) &&
      !/[\\\s]/.test(url) &&
      !url.split(/[/?#]/)[2].includes('@') &&
      !parsed.username &&
      !parsed.password &&
      !!parsed.host
  } catch {
    valid = false
  }
  check(valid, 400, 'Enter an HTTPS URL without credentials')
  return url
}
function pageArgs(q) {
  function int(value, def, max) {
    if (value === undefined) return def
    check(
      typeof value === 'string' && /^[1-9]\d*$/.test(value) && Number(value) <= max,
      400,
      'Invalid pagination'
    )
    return Number(value)
  }
  const page = int(q.page, 1, 100000),
    limit = int(q.limit, 20, 100)
  return { page, limit, skip: (page - 1) * limit }
}
function search(q) {
  return str(q.search ?? '', 100, 'search', false).toLowerCase()
}
async function paged(Model, query, q, sort = { createdAt: -1 }) {
  const { page, limit, skip } = pageArgs(q)
  const [items, total] = await Promise.all([
    Model.find(query)
      .sort({ ...sort, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Model.countDocuments(query),
  ])
  return { items, total, page, limit }
}
module.exports = { fields, only, validate, str, id, oneOf, repository, pageArgs, paged, search }
