import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { buildMonthlyCarbon, projectMonthlyCarbon, projectMonthlyClients } from '../../server/services/carbon-monthly.js'

test('the private register exports totals without client, itinerary or equipment identifiers', () => {
  const register = {
    months: [{ month: '2026-10', videoMinutes: 835,
      material: { amortizedGrams: 1850, oneOffGrams: 720, partial: true, inventory: 'Private equipment' } }],
    activities: [
      { id: 'invoice-1', month: '2026-10', category: 'client', kind: 'travel', mode: 'train', quantity: 450, factorGrams: 2.93, client: 'Private client' },
      { id: 'taxi-1', month: '2026-10', category: 'client', kind: 'travel', mode: 'car', quantity: 6, factorGrams: 142, itinerary: 'Private address' },
      { id: 'meal-1', month: '2026-10', category: 'pro-bono', kind: 'meal', quantity: 1, factorGrams: 850, location: 'Private location' }
    ]
  }
  const result = projectMonthlyCarbon(register)
  assert.deepEqual(result.months[0], {
    month: '2026-10',
    videoMinutes: 835,
    totalGrams: 3020.5,
    kinds: { travel: 2170.5, meal: 850, lodging: 0, event: 0 },
    categories: { client: 2170.5, 'pro-bono': 850, other: 0 },
    comparisons: { vegetarianMeals: 1, train: { kilometers: 450, grams: 1318.5 } },
    material: { amortizedGrams: 1850, oneOffGrams: 720, partial: true }
  })
  assert.doesNotMatch(JSON.stringify(result), /Private|invoice-1|taxi-1/)
  assert.deepEqual(projectMonthlyClients(register).months[0].clients.map(({ label, totalGrams }) => [label, totalGrams]), [
    ['Private client', 1318.5], ['Missions clients', 852], ['Pro bono', 850]
  ])
  register.activities.push(register.activities[0])
  assert.throws(() => projectMonthlyCarbon(register), /duplicate activity/)
})

test('the latest closed month follows Paris time and falls back to the bundled reports', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'site-carbon-monthly-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const report = projectMonthlyCarbon({
    months: [{ month: '2026-11', videoMinutes: 0 }],
    activities: [{ id: 'november', month: '2026-11', category: 'client', kind: 'travel', quantity: 100, factorGrams: 10 }]
  })
  await writeFile(join(directory, 'monthly.json'), JSON.stringify(report))
  const november = await buildMonthlyCarbon(directory, new Date('2026-11-30T22:59:00Z'))
  assert.equal(november.latest.month, '2026-10')
  assert.equal(november.latest.total, '12,94 kg CO₂e')
  assert.partialDeepStrictEqual(november.latest.video, { duration: '13 h 55', value: '395 g CO₂e', hourlyRate: '28 g CO₂e' })
  assert.equal(november.latest.categories.at(-1).label, 'Visio non attribuée')
  assert.equal(november.latest.kinds[1].comparison, 'Pour 7 repas végétariens, environ 4 kg CO₂e de moins qu’avec du poulet.')
  const december = await buildMonthlyCarbon(directory, new Date('2026-11-30T23:00:00Z'))
  assert.equal(december.latest.month, '2026-11')
  assert.equal(december.latest.total, '1 kg CO₂e')
  assert.partialDeepStrictEqual(december.latest.video, { duration: '0 h 00', value: '0 g CO₂e', hourlyRate: '28 g CO₂e' })
  assert.equal(december.latest.kinds[0].comparison, undefined)
  assert.deepEqual(december.previous.map(month => month.month), ['2026-10'])
  await writeFile(join(directory, 'monthly.json'), '{invalid-json')
  const fallback = await buildMonthlyCarbon(directory, new Date('2026-12-02T00:00:00Z'))
  assert.equal(fallback.latest.month, '2026-11')
  assert.equal(fallback.latest.video.duration, '15 h 10')
  assert.equal(fallback.pendingMonth, null)
  const january = await buildMonthlyCarbon(directory, new Date('2027-01-02T00:00:00Z'))
  assert.equal(january.pendingMonth, 'décembre 2026')
})

test('the rail comparison uses the same distance as the documented train subset', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'site-carbon-rail-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const activities = [
    { id: 'rail', month: '2026-11', category: 'client', kind: 'travel', mode: 'train', quantity: 100, factorGrams: 27.69 },
    { id: 'metro', month: '2026-11', category: 'client', kind: 'travel', quantity: 5, factorGrams: 10 }
  ]
  await writeFile(join(directory, 'monthly.json'), JSON.stringify(projectMonthlyCarbon({
    months: [{ month: '2026-11' }], activities
  })))
  const { latest } = await buildMonthlyCarbon(directory, new Date('2026-12-01T12:00:00Z'))
  assert.equal(latest.video, null)
  assert.equal(latest.total, '2,82 kg CO₂e')
  assert.equal(latest.kinds[0].value, '2,82 kg CO₂e')
  assert.equal(latest.kinds[0].comparison, 'Pour 100 km en train, environ 11 kg CO₂e de moins qu’en voiture diesel en solo à distance égale.')
})

test('the material total follows its latest documented month independently of professional activity', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'site-carbon-material-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await writeFile(join(directory, 'monthly.json'), JSON.stringify({ months: [
    { month: '2026-11', totalGrams: 5500, material: { amortizedGrams: -10, oneOffGrams: 0, partial: false } },
    { month: '2026-12', material: { amortizedGrams: 19800, oneOffGrams: 0, partial: false } }
  ] }))
  const december = await buildMonthlyCarbon(directory, new Date('2026-12-03T00:00:00Z'))
  assert.equal(december.latest.month, '2026-11')
  assert.partialDeepStrictEqual(december.material, {
    month: '2026-11', label: 'novembre 2026', amortized: '19,55 kg CO₂e', oneOff: '164,89 kg CO₂e',
    total: '184,44 kg CO₂e', partial: true
  })
  const january = await buildMonthlyCarbon(directory, new Date('2027-01-03T00:00:00Z'))
  assert.equal(january.latest.month, '2026-11')
  assert.partialDeepStrictEqual(january.material, {
    month: '2026-12', label: 'décembre 2026', amortized: '19,8 kg CO₂e', oneOff: '0 kg CO₂e',
    total: '19,8 kg CO₂e', partial: false
  })
  assert.equal(january.material.variation, undefined)
  assert.match(january.material.comparisonNote, /couverture.*novembre 2026/i)
})

test('monthly variations compare contiguous calendar months using grams before display rounding', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'site-carbon-variations-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await writeFile(join(directory, 'monthly.json'), JSON.stringify({ months: [
    { month: '2026-12', totalGrams: 2000, videoMinutes: 0,
      kinds: { travel: 1000, meal: 1000, lodging: 0, event: 0 }, categories: { client: 2000, other: 0 },
      material: { amortizedGrams: 0, oneOffGrams: 1200, partial: true } },
    { month: '2027-01', totalGrams: 2500, videoMinutes: 60,
      kinds: { travel: 1500, meal: 0, lodging: 1000, event: 0 }, categories: { client: 0, other: 2500 },
      material: { amortizedGrams: 300, oneOffGrams: 0, partial: true } }
  ] }))
  const view = await buildMonthlyCarbon(directory, new Date('2027-02-01T12:00:00Z'))
  const { latest, material } = view
  assert.equal(latest.variation, '+528,35 g CO₂e (+26,42 %) par rapport à décembre 2026')
  assert.equal(latest.kinds.find(row => row.key === 'travel').variation, '+500 g CO₂e (+50 %) par rapport à décembre 2026')
  const meals = latest.kinds.find(row => row.key === 'meal')
  assert.equal(meals.value, '0 kg CO₂e')
  assert.equal(meals.variation, '-1 kg CO₂e (-100 %) par rapport à décembre 2026')
  assert.equal(latest.kinds.find(row => row.key === 'lodging').variation, '+1 kg CO₂e par rapport à décembre 2026')
  assert.equal(latest.kinds.find(row => row.key === 'event'), undefined)
  assert.equal(latest.categories.find(row => row.key === 'client').variation, '-2 kg CO₂e (-100 %) par rapport à décembre 2026')
  assert.equal(latest.categories.find(row => row.key === 'other').variation, '+2,5 kg CO₂e par rapport à décembre 2026')
  assert.equal(latest.video.variation, '+28,35 g CO₂e par rapport à décembre 2026')
  assert.equal(latest.categories.at(-1).variation, latest.video.variation)
  assert.equal(material.variation, '-900 g CO₂e (-75 %) par rapport à décembre 2026')
  assert.equal(material.amortizedVariation, '+300 g CO₂e par rapport à décembre 2026')
  assert.equal(material.oneOffVariation, '-1,2 kg CO₂e (-100 %) par rapport à décembre 2026')
  assert.deepEqual(view.previousMaterial.map(report => report.month), ['2026-12', '2026-11', '2026-10'])
  assert.match(view.previousMaterial[0].variation, /novembre 2026$/)
  assert.match(view.previous[0].variation, /novembre 2026$/)
})

test('missing months or amounts never become zero and a change in video coverage prevents total comparison', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'site-carbon-gaps-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await writeFile(join(directory, 'monthly.json'), JSON.stringify({ months: [
    { month: '2027-02', totalGrams: 100, videoMinutes: 30,
      kinds: { travel: 100 }, material: { amortizedGrams: 10, oneOffGrams: 10, partial: true } },
    { month: '2027-03', totalGrams: 100, kinds: { travel: 90, meal: 10 },
      material: { amortizedGrams: 10, oneOffGrams: 10, partial: true } }
  ] }))
  const { latest, previous, material, previousMaterial } = await buildMonthlyCarbon(directory, new Date('2027-04-04T12:00:00Z'))
  assert.equal(latest.variation, undefined)
  assert.equal(latest.video, null)
  assert.match(latest.comparisonNote, /visio/i)
  assert.match(latest.kinds[0].variation, /février 2027$/)
  assert.equal(latest.kinds[1].variation, undefined)
  assert.equal(previous[0].variation, undefined)
  assert.match(previous[0].comparisonNote, /janvier 2027/)
  assert.equal(previousMaterial[0].variation, undefined)
  assert.match(previousMaterial[0].comparisonNote, /janvier 2027/)
  assert.equal(material.variation, '0 g CO₂e (0 %) par rapport à février 2027')
})

test('a live snapshot cannot publish editorial purchase lists', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'site-carbon-private-purchases-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const material = { amortizedGrams: 10, oneOffGrams: 2, partial: true,
    purchases: { items: [{ date: '2026-11-05', label: 'Private label', priceExVatCents: 500, carbonGrams: 2 }],
      excluded: [{ date: '2026-11-06', label: 'Private invoice' }] } }
  await writeFile(join(directory, 'monthly.json'), JSON.stringify({ months: [
    { month: '2026-11', material }, { month: '2026-12', material }
  ] }))
  const view = await buildMonthlyCarbon(directory, new Date('2027-01-03T00:00:00Z'))
  assert.equal(view.material.purchases, undefined)
  assert.equal(view.previousMaterial[0].purchases, undefined)
  assert.doesNotMatch(JSON.stringify(view), /Private/)
  assert.doesNotMatch(JSON.stringify(projectMonthlyCarbon({ months: [{ month: '2026-11', material }], activities: [] })), /purchases|Private/)
})

test('the material archive keeps only reviewed purchases when the live total matches', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'site-carbon-purchases-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await writeFile(join(directory, 'monthly.json'), JSON.stringify({ months: [
    { month: '2026-11', material: { amortizedGrams: 19547.8, oneOffGrams: 164891.03, partial: true,
      purchases: { items: [{ label: 'Private product' }], excluded: [{ label: 'Private cable' }] } } },
    { month: '2026-12', material: { amortizedGrams: 100, oneOffGrams: 0, partial: true } }
  ] }))
  const { previousMaterial } = await buildMonthlyCarbon(directory, new Date('2027-01-03T00:00:00Z'))
  const purchases = previousMaterial[0].purchases
  assert.equal(purchases.items.length, 6)
  assert.equal(purchases.excluded.length, 3)
  assert.deepEqual(purchases.items[0], {
    date: '2026-11-05', labelDate: '5 novembre', label: 'Micro sans fil USB-C Elgato Wave Go',
    price: '83,32\u00a0€', carbon: '16,9 kg CO₂e'
  })
  assert.deepEqual(purchases.excluded[0], {
    date: '2026-11-07', labelDate: '7 novembre', label: 'Câble HDMI 2.1 spiralé violet Alvin’s Cables'
  })
  assert.doesNotMatch(JSON.stringify(previousMaterial), /Private/)
})
