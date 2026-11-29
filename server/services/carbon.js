import { open } from 'node:fs/promises'
import { join } from 'node:path'

export const carbonDevices = [
  { id: 'penthouse', name: 'Penthouse', scope: 'Processeur du serveur', source: 'Compteur CPU · RTE éCO₂mix' },
  { id: 'frigo', name: 'Frigo', scope: 'PC de montage' },
  { id: 'm3-pro', name: 'M3 Pro', scope: 'MacBook Pro' },
  { id: 'meross', name: 'Prises Meross', scope: 'Équipements du bureau' }
]

export const secondsPerDay = 86400
const maxSnapshotBytes = 16384
const numberFormat = new Intl.NumberFormat('fr-FR', { maximumSignificantDigits: 3 })
const dateFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const nonNegative = value => typeof value === 'number' && Number.isFinite(value) && value >= 0
const formatCarbon = grams => grams >= 1000
  ? numberFormat.format(grams / 1000) + ' kg CO₂e'
  : numberFormat.format(grams) + ' g CO₂e'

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

function sumReadings(rows, key) {
  const values = rows.map(row => row[key]).filter(value => value !== null)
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

export async function buildCarbonPage({ directory, days, selected, now }) {
  const dates = carbonDateRange(now, days)
  const cards = await Promise.all(carbonDevices.map(async device => {
    const snapshot = await readSnapshot(directory, device.id)
    const rows = dates.map(date => dailyReading(date, snapshot.get(date.day)))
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
  const focus = cards.find(card => card.selected)
  const maximum = Math.max(...focus.rows.map(row => row.carbon ?? 0), 0)
  return {
    cards,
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
