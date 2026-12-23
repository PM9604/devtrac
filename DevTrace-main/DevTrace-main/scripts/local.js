const startMongo = require('./mongo')
const concurrently = require('concurrently').default
async function main() {
  const db = await startMongo()
  try {
    const { result } = concurrently(['npm run dev -w backend', 'npm run dev -w frontend'], {
      killOthersOn: ['failure', 'success'],
    })
    await result
  } finally {
    await db.stop({ doCleanup: false })
  }
}
main().catch((err) => {
  console.error(err.message || 'DevTrace stopped')
  process.exitCode = 1
})
