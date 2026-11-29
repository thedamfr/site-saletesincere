import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { carbonDateRange, secondsPerDay } from '../server/services/carbon.js'

const prometheus = 'http://observability-prometheus.observability.svc:9090'
const snapshot = 'https://kubernetes.default.svc/api/v1/namespaces/site-saletesincere/configmaps/site-carbon-penthouse'
const tokenPath = '/var/run/secrets/kubernetes.io/serviceaccount/token'
const stepSeconds = 30
const fields = {
  energy: 'sum(increase(penthouse_cpu_energy_joules_total{job="penthouse-energy"}[1d])) / 3600000',
  carbon: 'sum(sum_over_time(penthouse:cpu_electricity_estimated_grams_per_second[1d])) * 30',
  samples: 'sum(count_over_time(penthouse:cpu_electricity_estimated_grams_per_second[1d]))'
}

function prometheusQuery(now) {
  const dates = carbonDateRange(now, 30)
  const query = Object.entries(fields).map(([field, expression]) =>
    `label_replace((${expression}),"carbon_field","${field}","__name__",".*")`
  ).join(' or ')
  const params = new URLSearchParams({
    query, start: String(dates.at(-1).end), end: String(dates[0].end), step: String(secondsPerDay)
  })
  return '/api/v1/query_range?' + params.toString()
}

async function readInput(stream) {
  const chunks = []
  let size = 0
  for await (const chunk of stream) {
    size += chunk.length
    if (size > 65536) throw new Error('Prometheus response exceeds limit')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function project(result, now) {
  if (result?.status !== 'success' || result.data?.resultType !== 'matrix' ||
      !Array.isArray(result.data?.result) || result.warnings?.length) {
    throw new Error('Prometheus returned an incomplete response')
  }

  const dates = new Map(carbonDateRange(now, 30).map(date => [date.end, date.day]))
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
  const days = project(await readInput(process.stdin), new Date())
  await mkdir(directory, { recursive: true, mode: 0o750 })
  const temporary = join(directory, '.' + randomUUID() + '.tmp')
  try {
    await writeFile(temporary, JSON.stringify({ days }) + '\n', { flag: 'wx', mode: 0o640 })
    await rename(temporary, join(directory, 'penthouse.json'))
  } finally {
    await rm(temporary, { force: true })
  }
}

export async function publishSnapshot({ now, token, request = fetch }) {
  const response = await request(prometheus + prometheusQuery(now), {
    redirect: 'error',
    signal: AbortSignal.timeout(10000)
  })
  if (!response.ok) throw new Error(`Prometheus refused the query (${response.status})`)
  const days = project(await readInput(response.body), now)
  if (days.length === 0) throw new Error('No Penthouse data available. Previous snapshot retained.')

  const update = await request(snapshot, {
    method: 'PATCH',
    headers: {
      authorization: 'Bearer ' + token,
      'content-type': 'application/merge-patch+json'
    },
    body: JSON.stringify({ data: { 'penthouse.json': JSON.stringify({ days }) } }),
    redirect: 'error',
    signal: AbortSignal.timeout(10000)
  })
  await update.body?.cancel()
  if (!update.ok) throw new Error(`Kubernetes refused the update (${update.status})`)
  return days.length
}

if (import.meta.main) {
  try {
    if (process.argv.length === 3 && process.argv[2] === '--query') {
      process.stdout.write(prometheusQuery(new Date()) + '\n')
    } else if (process.argv.length === 4 && process.argv[2] === '--write') {
      await writeSnapshot(process.argv[3])
    } else if (process.argv.length === 3 && process.argv[2] === '--publish') {
      const token = (await readFile(tokenPath, 'utf8')).trim()
      const days = await publishSnapshot({ now: new Date(), token })
      console.log(`Penthouse snapshot published (${days} daily readings)`)
    } else {
      throw new Error('Use --query, --write <snapshot directory> or --publish')
    }
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
