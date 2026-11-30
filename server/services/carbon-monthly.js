import { open } from 'node:fs/promises'
import { join } from 'node:path'
import initialReports from '../data/carbon-months.json' with { type: 'json' }

const kinds = { travel: 'Déplacements', meal: 'Repas dehors', lodging: 'Nuitées', event: 'Autres frais de mission' }
const categories = { client: 'Missions clients', 'pro-bono': 'Pro bono', other: 'Autres activités pro' }
const parisMonth = new Intl.DateTimeFormat('fr-FR', { year: 'numeric', month: 'numeric', timeZone: 'Europe/Paris' })
const monthFormat = new Intl.DateTimeFormat('fr-FR', { year: 'numeric', month: 'long', timeZone: 'UTC' })
const numberFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })
const comparisonFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })
const mealGrams = { vegetarian: 850, chicken: 1460, beef: 4970 }
const transportGramsPerKm = { car: 142.25341222954335, tgv: 2.93, ter: 27.69 }
const railSources = new Set(['tgv', 'ter', 'intercites', 'rer'].map(mode => 'https://impactco2.fr/outils/transport/' + mode))
const validMonth = value => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
const nonNegative = value => Number.isFinite(value) && value >= 0
const formatKg = grams => numberFormat.format(grams / 1000) + ' kg CO₂e'
const formatComparisonKg = grams => comparisonFormat.format(grams / 1000) + ' kg CO₂e'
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

function mealComparison(report) {
  const count = report.comparisons?.vegetarianMeals
  const hasCount = Number.isSafeInteger(count) && count > 0 && count * mealGrams.vegetarian <= report.kinds?.meal
  const forMeals = meals => ({
    vegetarian: formatComparisonKg(meals * mealGrams.vegetarian),
    chicken: formatComparisonKg(meals * mealGrams.chicken),
    beef: formatComparisonKg(meals * mealGrams.beef),
    chickenGap: formatComparisonKg(meals * (mealGrams.chicken - mealGrams.vegetarian)),
    beefGap: formatComparisonKg(meals * (mealGrams.beef - mealGrams.vegetarian))
  })
  return { perMeal: forMeals(1), month: hasCount ? { count, ...forMeals(count) } : null }
}

function trainComparison(report) {
  const train = report.comparisons?.train
  const hasTrain = nonNegative(train?.kilometers) && train.kilometers > 0 && nonNegative(train.grams) &&
    nonNegative(report.kinds?.travel) && train.grams <= report.kinds.travel
  const reference = {
    tgv: formatComparisonKg(100 * transportGramsPerKm.tgv),
    ter: formatComparisonKg(100 * transportGramsPerKm.ter),
    car: formatComparisonKg(100 * transportGramsPerKm.car)
  }
  if (!hasTrain) return { reference, month: null }
  const carGrams = train.kilometers * transportGramsPerKm.car
  if (!Number.isFinite(carGrams)) return { reference, month: null }
  return { reference, month: {
    kilometers: comparisonFormat.format(train.kilometers),
    train: formatComparisonKg(train.grams),
    car: formatComparisonKg(carGrams),
    gap: formatComparisonKg(carGrams - train.grams)
  } }
}

function reportForView(report) {
  const details = (values, labels) => Object.entries(labels)
    .filter(([key]) => nonNegative(values?.[key]) && values[key] > 0)
    .map(([key, label]) => ({ label, value: formatKg(values[key]) }))
  const videoMinutes = report.videoMinutes
  return {
    month: report.month,
    label: monthLabel(report.month),
    total: formatKg(report.totalGrams),
    kinds: details(report.kinds, kinds),
    categories: details(report.categories, categories),
    mealComparison: mealComparison(report),
    trainComparison: trainComparison(report),
    video: Number.isSafeInteger(videoMinutes) && videoMinutes >= 0
      ? Math.floor(videoMinutes / 60) + ' h ' + String(videoMinutes % 60).padStart(2, '0')
      : null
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
        amortized: formatComparisonKg(amounts.amortizedGrams),
        oneOff: formatComparisonKg(amounts.oneOffGrams),
        total: formatComparisonKg(amounts.amortizedGrams + amounts.oneOffGrams)
      }
    }
  }
  const [latest = null, ...previous] = [...reports.values()].sort((a, b) => b.month.localeCompare(a.month))
  return { latest, previous, material, pendingMonth: latest?.month === lastMonth ? null : monthLabel(lastMonth) }
}
