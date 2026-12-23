require('dotenv').config({ quiet: true })
const env = process.env
function number(name, fallback, max) {
  const n = Number(env[name] ?? fallback)
  if (!Number.isSafeInteger(n) || n < (name === 'TRUST_PROXY_HOPS' ? 0 : 1) || n > max)
    throw new Error('Invalid ' + name + ' (maximum ' + max + ')')
  return n
}
if (!/^mongodb(\+srv)?:\/\/.+/.test(env.MONGODB_URI || ''))
  throw new Error('MONGODB_URI is required. Configure backend/.env or run npm run setup.')
if (!env.JWT_SECRET || env.JWT_SECRET.trim().length < 32)
  throw new Error('Set JWT_SECRET to a random secret of at least 32 characters.')
if (!['development', 'test', 'production'].includes(env.NODE_ENV))
  throw new Error('Set NODE_ENV to development, test or production')
const production = env.NODE_ENV === 'production'
if (
  !/^https?:\/\//.test(env.CLIENT_URL) ||
  new URL(env.CLIENT_URL).origin !== env.CLIENT_URL ||
  (production && !env.CLIENT_URL.startsWith('https:'))
)
  throw new Error(
    'Set CLIENT_URL to the exact web origin without a trailing slash. Production requires HTTPS.'
  )
const expires = env.JWT_EXPIRES_IN || '1d'
if (!/^[1-9]\d{0,5}[smhd]$/.test(expires))
  throw new Error('JWT_EXPIRES_IN must be a duration such as 12h')
module.exports = {
  production,
  expires,
  uri: env.MONGODB_URI,
  secret: env.JWT_SECRET,
  origin: env.CLIENT_URL,
  port: number('PORT', 5000, 65535),
  proxy: number('TRUST_PROXY_HOPS', 0, 5),
  projects: number('MAX_PROJECTS_PER_USER', 20, 200),
  services: number('MAX_SERVICES_PER_PROJECT', 100, 500),
  edges: number('MAX_DEPENDENCIES_PER_PROJECT', 500, 3000),
}
