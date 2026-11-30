import { open } from 'node:fs/promises'
import { join } from 'node:path'
import initialReports from '../data/carbon-months.json' with { type: 'json' }

const kinds = { travel: 'Déplacements', meal: 'Repas dehors', lodging: 'Nuitées', event: 'Autres frais de mission' }
const categories = { client: 'Missions clients', 'pro-bono': 'Pro bono', other: 'Autres activités pro' }
const parisMonth = new Intl.DateTimeFormat('fr-FR', { year: 'numeric', month: 'numeric', timeZone: 'Europe/Paris' })
const monthFormat = new Intl.DateTimeFormat('fr-FR', { year: 'numeric', month: 'long', timeZone: 'UTC' })
const wholeNumber = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
const numberFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })
const mealGrams = { vegetarian: 850, chicken: 1460 }
const dieselCarGramsPerKm = 142.25341222954335
// Impact CO₂ 2.1.1, HD on French fixed access: 3 GB/h through the network, plus the data centres' hourly share.
const videoGramsPerHour = 3 * 9.26934695867389 + 0.5397964347088727
const railSources = new Set(['tgv', 'ter', 'intercites', 'rer'].map(mode => 'https://impactco2.fr/outils/transport/' + mode))
const validMonth = value => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
const nonNegative = value => Number.isFinite(value) && value >= 0
const formatKg = grams => numberFormat.format(grams / 1000) + ' kg CO₂e'
const formatIndicative = grams => grams < 1000
  ? wholeNumber.format(grams) + ' g CO₂e'
  : wholeNumber.format(grams / 1000) + ' kg CO₂e'
const emptyAmounts = fields => Object.fromEntries(Object.keys(fields).map(field => [field, 0]))

function monthLabel(month) {
  return monthFormat.format(new Date(month + '-01T00:00:00Z'))
}

function lastClosedMonth(now) {
  const parts = parisMonth.formatToParts(now)
  const year = Number(parts.find(part => part.type === 'year').value)
  const month = Number(parts.find(part => part.type === 'month').value)
  return new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7)
}

function materialAmounts(value) {
  const { amortizedGrams, oneOffGrams, partial } = value ?? {}
  if (!nonNegative(amortizedGrams) || !nonNegative(oneOffGrams) ||
      !Number.isFinite(amortizedGrams + oneOffGrams) || typeof partial !== 'boolean') return null
  return { amortizedGrams, oneOffGrams, partial }
}

export function projectMonthlyCarbon({ months, activities }) {
  const byMonth = new Map()
  for (const { month, videoMinutes = null, material } of months) {
    if (!validMonth(month) || byMonth.has(month) ||
        (videoMinutes !== null && (!Number.isSafeInteger(videoMinutes) || videoMinutes < 0))) {
      throw new Error('Invalid month or video duration')
    }
    const amounts = materialAmounts(material)
    if (material !== undefined && !amounts) throw new Error('Invalid material totals')
    byMonth.set(month, {
      month, videoMinutes, totalGrams: 0,
      kinds: emptyAmounts(kinds), categories: emptyAmounts(categories), comparisons: {},
      ...(amounts && { material: amounts })
    })
  }

  const seen = new Set()
  for (const entry of activities) {
    const row = byMonth.get(entry.month)
    const grams = entry.quantity * entry.factorGrams
    if (!row || typeof entry.id !== 'string' || !entry.id || seen.has(entry.id) ||
        !Object.hasOwn(kinds, entry.kind) || !Object.hasOwn(categories, entry.category) ||
        !nonNegative(entry.quantity) || !nonNegative(entry.factorGrams) || !Number.isFinite(grams)) {
      throw new Error('Invalid or duplicate activity')
    }
    seen.add(entry.id)
    row.totalGrams += grams
    row.kinds[entry.kind] += grams
    row.categories[entry.category] += grams
    if (entry.kind === 'meal' && entry.factorGrams === mealGrams.vegetarian && Number.isSafeInteger(entry.quantity)) {
      row.comparisons.vegetarianMeals = (row.comparisons.vegetarianMeals ?? 0) + entry.quantity
    }
    if (entry.kind === 'travel' && entry.quantity > 0 &&
        (entry.mode === 'train' || (entry.mode === undefined && railSources.has(entry.factorSource)))) {
      const train = row.comparisons.train ??= { kilometers: 0, grams: 0 }
      train.kilometers += entry.quantity
      train.grams += grams
    }
  }
  return { months: [...byMonth.values()].sort((a, b) => b.month.localeCompare(a.month)) }
}

export function projectMonthlyClients(register) {
  const { months } = projectMonthlyCarbon(register)
  const clientsByMonth = new Map(months.map(report => [report.month, new Map()]))
  for (const entry of register.activities) {
    const clients = clientsByMonth.get(entry.month)
    const label = typeof entry.client === 'string' && entry.client.trim()
      ? entry.client.trim()
      : categories[entry.category]
    const key = JSON.stringify([entry.category, label])
    const totals = clients.get(key) ?? {
      label, category: entry.category, totalGrams: 0, kinds: emptyAmounts(kinds)
    }
    const grams = entry.quantity * entry.factorGrams
    totals.totalGrams += grams
    totals.kinds[entry.kind] += grams
    clients.set(key, totals)
  }
  return { months: months.map(report => ({
    ...report,
    clients: [...clientsByMonth.get(report.month).values()].sort((a, b) => b.totalGrams - a.totalGrams)
  })) }
}

async function readMonthlySnapshot(directory) {
  if (!directory) return []
  try {
    const file = await open(join(directory, 'monthly.json'))
    try {
      const maxBytes = 65536
      const info = await file.stat()
      if (!info.isFile() || info.size > maxBytes) return []
      const buffer = Buffer.alloc(maxBytes + 1)
      const { bytesRead } = await file.read(buffer)
      if (bytesRead > maxBytes) return []
      const { months } = JSON.parse(buffer.toString('utf8', 0, bytesRead))
      return Array.isArray(months) ? months : []
    } finally {
      await file.close()
    }
  } catch {
    return []
  }
}

function addComparisonNotes(rows, report) {
  const meals = report.comparisons?.vegetarianMeals
  const meal = rows.find(row => row.key === 'meal')
  if (meal && Number.isSafeInteger(meals) && meals > 0 && meals * mealGrams.vegetarian <= report.kinds.meal) {
    const gap = meals * (mealGrams.chicken - mealGrams.vegetarian)
    const label = meals === 1 ? 'repas végétarien' : 'repas végétariens'
    meal.comparison = `Pour ${numberFormat.format(meals)} ${label}, environ ${formatIndicative(gap)} de moins qu’avec du poulet.`
  }

  const rail = report.comparisons?.train
  const travel = rows.find(row => row.key === 'travel')
  if (!travel || !nonNegative(rail?.kilometers) || rail.kilometers === 0 ||
      !nonNegative(rail.grams) || rail.grams > report.kinds.travel) return
  const gap = rail.kilometers * dieselCarGramsPerKm - rail.grams
  if (!Number.isFinite(gap)) return
  const distance = numberFormat.format(rail.kilometers)
  const difference = gap >= 0 ? 'de moins' : 'de plus'
  travel.comparison = `Pour ${distance} km en train, environ ${formatIndicative(Math.abs(gap))} ${difference} qu’en voiture diesel en solo à distance égale.`
}

function reportForView(report) {
  const details = (values, labels) => Object.entries(labels)
    .filter(([key]) => nonNegative(values?.[key]) && values[key] > 0)
    .map(([key, label]) => ({ key, label, value: formatKg(values[key]) }))
  const rows = details(report.kinds, kinds)
  addComparisonNotes(rows, report)
  const activities = details(report.categories, categories)
  const minutes = report.videoMinutes
  const videoGrams = Number.isSafeInteger(minutes) && minutes >= 0 ? minutes / 60 * videoGramsPerHour : null
  const video = videoGrams === null ? null : {
    duration: Math.floor(minutes / 60) + ' h ' + String(minutes % 60).padStart(2, '0'),
    hourlyRate: formatIndicative(videoGramsPerHour),
    value: videoGrams < 1000 ? formatIndicative(videoGrams) : formatKg(videoGrams)
  }
  if (activities.length && videoGrams > 0) activities.push({ label: 'Visio non attribuée', value: video.value })

  return {
    month: report.month,
    label: monthLabel(report.month),
    total: formatKg(report.totalGrams + (videoGrams ?? 0)),
    kinds: rows,
    categories: activities,
    video
  }
}

export async function buildMonthlyCarbon(directory, now) {
  const lastMonth = lastClosedMonth(now)
  const reports = new Map()
  let material = null
  for (const report of [...initialReports.months, ...await readMonthlySnapshot(directory)]) {
    if (!validMonth(report?.month) || report.month > lastMonth) continue
    if (nonNegative(report.totalGrams)) reports.set(report.month, reportForView(report))
    const amounts = materialAmounts(report.material)
    if (amounts && (!material || report.month >= material.month)) {
      material = {
        month: report.month, label: monthLabel(report.month), partial: amounts.partial,
        amortized: formatKg(amounts.amortizedGrams),
        oneOff: formatKg(amounts.oneOffGrams),
        total: formatKg(amounts.amortizedGrams + amounts.oneOffGrams)
      }
    }
  }
  const [latest = null, ...previous] = [...reports.values()].sort((a, b) => b.month.localeCompare(a.month))
  return { latest, previous, material, pendingMonth: latest?.month === lastMonth ? null : monthLabel(lastMonth) }
}
