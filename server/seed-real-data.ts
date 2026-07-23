/**
 * @deprecated Use `npm run reset:students -- --confirm` instead.
 * Thin wrapper for backwards compatibility.
 */
import { spawnSync } from 'node:child_process'

const args = process.argv.slice(2)
const result = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/reset-students-72.ts', ...args], {
  stdio: 'inherit',
  shell: false,
})

process.exit(result.status ?? 1)
