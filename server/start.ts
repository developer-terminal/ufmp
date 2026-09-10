import { connectDatabase, ensureIndexes } from './db.js'
import { env } from './env.js'
import app from './index.js'
import { ensureBootstrapUsers } from './authBootstrap.js'
import { ensureAcademicYearProgression } from './yearProgression.js'

connectDatabase()
  .then(async () => {
    await ensureIndexes()
    await ensureBootstrapUsers()
    try {
      const result = await ensureAcademicYearProgression()
      console.log(`[year] academic progression sync: scanned=${result.scanned} updated=${result.updated} feesApplied=${result.feesApplied}`)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      console.warn('[year] progression sync skipped:', message)
    }
    app.listen(env.PORT, () => console.log(`FeeFlow API running on port ${env.PORT}`))
  })
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error)
    console.error('[db] startup failed:', message)
    process.exit(1)
  })
