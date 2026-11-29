import { open } from 'node:fs/promises'
import { join } from 'node:path'

export const carbonDevices = [
  { id: 'penthouse', name: 'Penthouse', scope: 'Processeur du serveur', source: 'Compteur CPU · RTE éCO₂mix', hasApps: true },
  { id: 'frigo', name: 'Frigo', scope: 'PC de montage' },
  { id: 'm3-pro', name: 'M3 Pro', scope: 'MacBook Pro' },
  { id: 'meross', name: 'Prises Meross', scope: 'Équipements du bureau' }
]
export const penthouseApplications = ['colossus', 'website', 'studio', 'openSource', 'chaufferie', 'gthf', 'codex']

export const secondsPerDay = 86400
const maxSnapshotBytes = 16384
const numberFormat = new Intl.NumberFormat('fr-FR', { maximumSignificantDigits: 3 })
const dateFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const nonNegative = value => typeof value === 'number' && Number.isFinite(value) && value >= 0
const formatCarbon = grams => grams >= 1000
  ? numberFormat.format(grams / 1000) + ' kg CO₂e'
  : numberFormat.format(grams) + ' g CO₂e'
const shareFormat = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumSignificantDigits: 3 })
const durationFormat = new Intl.DurationFormat('fr-FR', { style: 'short' })

export function carbonDateRange(now, days) {
  const midnight = Math.floor(now.getTime() / (secondsPerDay * 1000)) * secondsPerDay
  return Array.from({ length: days }, (_, index) => {
    const end = midnight - index * secondsPerDay
    const day = new Date((end - secondsPerDay) * 1000).toISOString().slice(0, 10)
    return { day, end, label: dateFormat.format(new Date(day)) }
  })
}

async function readSnapshot(directory, device) {
  if (!directory) return new Map()
  try {
    const file = await open(join(directory, device + '.json'))
    try {
      const info = await file.stat()
      if (!info.isFile() || info.size > maxSnapshotBytes) return new Map()
      const buffer = Buffer.alloc(maxSnapshotBytes + 1)
      const { bytesRead } = await file.read(buffer)
      if (bytesRead > maxSnapshotBytes) return new Map()
      const { days } = JSON.parse(buffer.toString('utf8', 0, bytesRead))
      if (!Array.isArray(days) || days.length > 30) return new Map()
      return new Map(days.filter(row => row && typeof row.day === 'string').map(row => [row.day, row]))
    } finally {
      await file.close()
    }
  } catch {
    return new Map()
  }
}

function dailyReading(date, reading) {
  const energy = nonNegative(reading?.energyKwh) ? reading.energyKwh : null
  const seconds = reading?.coveredSeconds
  const carbonAvailable = nonNegative(reading?.co2Grams) &&
    Number.isInteger(seconds) && seconds > 0 && seconds <= secondsPerDay
  return {
    ...date,
    energy,
    carbon: carbonAvailable ? reading.co2Grams : null,
    seconds: carbonAvailable ? seconds : 0
  }
}

export function normalizePenthouseAttribution(attribution, carbon, coveredSeconds) {
  if (!nonNegative(carbon) || !nonNegative(attribution?.idleGrams)) return null
  const apps = Object.fromEntries(penthouseApplications.filter(id => id !== 'codex').flatMap(id => {
    const grams = attribution.apps?.[id]
    return nonNegative(grams) ? [[id, grams]] : []
  }))
  const appTotal = Object.values(apps).reduce((sum, grams) => sum + grams, 0)
  let shared = carbon - appTotal
  if (shared < 0 || attribution.idleGrams > shared + 0.000001) return null

  const codex = attribution.apps?.codex
  const codexCoveredSeconds = attribution.codexCoveredSeconds
  const hasCodex = nonNegative(codex) && Number.isInteger(codexCoveredSeconds) &&
    codexCoveredSeconds > 0 && codexCoveredSeconds <= coveredSeconds && codex <= shared &&
    attribution.idleGrams <= shared - codex + 0.000001
  if (hasCodex) {
    apps.codex = codex
    shared -= codex
  }
  if (Object.keys(apps).length === 0) return null
  return { apps, idleGrams: Math.min(attribution.idleGrams, shared), ...(hasCodex ? { codexCoveredSeconds } : {}) }
}

function sumReadings(rows, key) {
  const values = rows.map(row => row[key]).filter(nonNegative)
  if (values.length === 0) return null
  const sum = values.reduce((total, value) => total + value, 0)
  return Number.isFinite(sum) ? sum : null
}

function formatEnergy(kwh) {
  return kwh === null ? null : numberFormat.format(kwh) + ' kWh'
}

function formatCoverage(seconds, duration) {
  return new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1 }).format(seconds / duration)
}

function describeAttribution(rows, days) {
  const attributed = rows.filter(row => row.attribution)
  if (attributed.length === 0) return { available: false }

  const total = sumReadings(attributed, 'carbon')
  if (total === null) return { available: false }
  const values = {}
  let shared = total
  const formatEstimate = grams => ({
    amount: formatCarbon(grams),
    share: total > 0 ? shareFormat.format(grams / total) : null
  })
  const dailyApps = attributed.map(row => row.attribution.apps)
  for (const id of penthouseApplications) {
    const grams = sumReadings(dailyApps, id)
    if (grams === null) continue
    shared -= grams
    values[id] = formatEstimate(grams)
  }
  if (values.codex) {
    const duration = attributed.reduce((sum, row) => sum + (row.attribution.codexCoveredSeconds ?? 0), 0)
    values.codex.coverage = durationFormat.format({
      hours: Math.floor(duration / 3600),
      minutes: Math.floor(duration % 3600 / 60),
      seconds: duration % 60
    })
  }
  const idle = attributed.reduce((sum, row) => sum + row.attribution.idleGrams, 0)
  return {
    available: true,
    coveredDays: attributed.length,
    multipleDays: attributed.length > 1,
    days,
    values,
    shared: { ...formatEstimate(Math.max(0, shared)), idle: formatCarbon(idle) }
  }
}

export async function buildCarbonPage({ directory, days, selected, now }) {
  const dates = carbonDateRange(now, days)
  const cards = await Promise.all(carbonDevices.map(async device => {
    const snapshot = await readSnapshot(directory, device.id)
    const rows = dates.map(date => {
      const reading = snapshot.get(date.day)
      const row = dailyReading(date, reading)
      if (device.id === 'penthouse') row.attribution = normalizePenthouseAttribution(reading?.attribution, row.carbon, row.seconds)
      return row
    })
    const carbon = sumReadings(rows, 'carbon')
    const energy = sumReadings(rows, 'energy')
    const coverage = rows.reduce((total, row) => total + row.seconds, 0)
    return {
      ...device,
      selected: device.id === selected,
      available: carbon !== null || energy !== null,
      carbon: carbon === null ? null : formatCarbon(carbon),
      energy: formatEnergy(energy),
      coverage: carbon === null ? null : formatCoverage(coverage, days * secondsPerDay),
      rows
    }
  }))
  const focus = cards.find(card => card.selected) ?? cards[0]
  const maximum = Math.max(...focus.rows.map(row => row.carbon ?? 0), 0)
  return {
    cards,
    hosted: focus.selected && focus.hasApps ? describeAttribution(focus.rows, days) : null,
    days,
    range: { first: dates.at(-1), last: dates[0] },
    periods: [7, 30].map(period => ({ period, current: days === period, selected })),
    selected: focus,
    history: focus.rows.map(row => ({
      ...row,
      energy: formatEnergy(row.energy),
      carbon: row.carbon === null ? null : formatCarbon(row.carbon),
      bar: maximum ? row.carbon / maximum : 0,
      coverage: row.carbon === null ? null : formatCoverage(row.seconds, secondsPerDay)
    }))
  }
}
