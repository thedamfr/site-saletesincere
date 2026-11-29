import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { carbonDateRange, secondsPerDay } from '../server/services/carbon.js'

const stepSeconds = 30
const fields = {
  energy: 'sum(increase(penthouse_cpu_energy_joules_total{job="penthouse-energy"}[1d])) / 3600000',
  carbon: 'sum(sum_over_time(penthouse:cpu_electricity_estimated_grams_per_second[1d])) * 30',
  samples: 'sum(count_over_time(penthouse:cpu_electricity_estimated_grams_per_second[1d]))'
}

function printQuery() {
  const dates = carbonDateRange(new Date(), 30)
  const query = Object.entries(fields).map(([field, expression]) =>
    `label_replace((${expression}),"carbon_field","${field}","__name__",".*")`
  ).join(' or ')
  const params = new URLSearchParams({
    query, start: String(dates.at(-1).end), end: String(dates[0].end), step: String(secondsPerDay)
  })
  process.stdout.write('/api/v1/query_range?' + params.toString() + '\n')
}

async function readInput() {
  const chunks = []
  let size = 0
  for await (const chunk of process.stdin) {
    size += chunk.length
    if (size > 65536) throw new Error('Prometheus response exceeds limit')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function project(result) {
  if (result.status !== 'success' || result.data?.resultType !== 'matrix' ||
      !Array.isArray(result.data?.result) || result.warnings?.length) {
    throw new Error('Prometheus returned an incomplete response')
  }

  const dates = new Map(carbonDateRange(new Date(), 30).map(date => [date.end, date.day]))
  const seriesByField = new Map()
  for (const series of result.data.result) {
    const field = series.metric?.carbon_field
    if (!Object.hasOwn(fields, field) || seriesByField.has(field) ||
        !Array.isArray(series.values) || series.values.length > dates.size) {
      throw new Error('Unexpected Prometheus series')
    }
    const values = new Map()
    for (const [timestamp, raw] of series.values) {
      if (!dates.has(timestamp) || values.has(timestamp) || typeof raw !== 'string' || !raw.trim()) {
        throw new Error('Unexpected Prometheus sample')
      }
      const value = Number(raw)
      if (Number.isFinite(value) && value >= 0) values.set(timestamp, value)
    }
    seriesByField.set(field, values)
  }

  return [...dates].flatMap(([timestamp, day]) => {
    const energyKwh = seriesByField.get('energy')?.get(timestamp) ?? null
    const co2Grams = seriesByField.get('carbon')?.get(timestamp) ?? null
    const samples = seriesByField.get('samples')?.get(timestamp)
    const coveredSeconds = Number.isInteger(samples) ? samples * stepSeconds : 0
    const isCovered = co2Grams !== null && coveredSeconds > 0 && coveredSeconds <= secondsPerDay
    if (energyKwh === null && !isCovered) return []
    return [{ day, energyKwh, co2Grams: isCovered ? co2Grams : null, coveredSeconds: isCovered ? coveredSeconds : 0 }]
  })
}

async function writeSnapshot(directory) {
  const days = project(await readInput())
  await mkdir(directory, { recursive: true, mode: 0o750 })
  const temporary = join(directory, '.' + randomUUID() + '.tmp')
  try {
    await writeFile(temporary, JSON.stringify({ days }) + '\n', { flag: 'wx', mode: 0o640 })
    await rename(temporary, join(directory, 'penthouse.json'))
  } finally {
    await rm(temporary, { force: true })
  }
}

try {
  if (process.argv.length === 3 && process.argv[2] === '--query') printQuery()
  else if (process.argv.length === 4 && process.argv[2] === '--write') await writeSnapshot(process.argv[3])
  else throw new Error('Use --query or --write <snapshot directory>')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
