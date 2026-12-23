const fs = require('node:fs')
const { randomBytes } = require('node:crypto')

if (!fs.existsSync('backend/.env')) {
  const template = fs.readFileSync('backend/.env.example', 'utf8')
  fs.writeFileSync(
    'backend/.env',
    template
      .replace('MONGODB_URI=', 'MONGODB_URI=mongodb://127.0.0.1:27028/devtrace')
      .replace('JWT_SECRET=', 'JWT_SECRET=' + randomBytes(48).toString('hex')),
    { flag: 'wx', mode: 0o600 }
  )
}
if (!fs.existsSync('frontend/.env'))
  fs.copyFileSync('frontend/.env.example', 'frontend/.env', fs.constants.COPYFILE_EXCL)
