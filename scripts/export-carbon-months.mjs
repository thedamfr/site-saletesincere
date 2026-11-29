import { readFile } from 'node:fs/promises'
import { projectMonthlyCarbon, projectMonthlyClients } from '../server/services/carbon-monthly.js'

try {
  const [filename, mode] = process.argv.slice(2)
  if (!filename || process.argv.length > 4 || (mode !== undefined && mode !== '--private')) {
    throw new Error('Provide the path to the private register, optionally followed by --private')
  }
  const register = JSON.parse(await readFile(filename, 'utf8'))
  const report = mode === '--private' ? projectMonthlyClients(register) : projectMonthlyCarbon(register)
  process.stdout.write(JSON.stringify(report, null, 2) + '\n')
} catch (error) {
  console.error('Monthly export failed (' + error.name + ')')
  process.exitCode = 1
}
