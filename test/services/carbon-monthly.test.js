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

test('the latest closed month follows Paris time and preserves the October fallback', async (t) => {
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
  assert.deepEqual(november.latest.video, { duration: '13 h 55', value: '395 g CO₂e', hourlyRate: '28 g CO₂e' })
  assert.equal(november.latest.categories.at(-1).label, 'Visio non attribuée')
  assert.equal(november.latest.kinds[1].comparison, 'Pour 7 repas végétariens, environ 4 kg CO₂e de moins qu’avec du poulet.')
  const december = await buildMonthlyCarbon(directory, new Date('2026-11-30T23:00:00Z'))
  assert.equal(december.latest.month, '2026-11')
  assert.equal(december.latest.total, '1 kg CO₂e')
  assert.deepEqual(december.latest.video, { duration: '0 h 00', value: '0 g CO₂e', hourlyRate: '28 g CO₂e' })
  assert.equal(december.latest.kinds[0].comparison, undefined)
  assert.deepEqual(december.previous.map(month => month.month), ['2026-10'])
  await writeFile(join(directory, 'monthly.json'), '{invalid-json')
  const fallback = await buildMonthlyCarbon(directory, new Date('2026-12-02T00:00:00Z'))
  assert.equal(fallback.latest.month, '2026-10')
  assert.equal(fallback.pendingMonth, 'novembre 2026')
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
  assert.deepEqual(december.material, {
    month: '2026-10', label: 'octobre 2026', amortized: '19,55 kg CO₂e', oneOff: '9,51 kg CO₂e',
    total: '29,06 kg CO₂e', partial: true
  })
  const january = await buildMonthlyCarbon(directory, new Date('2027-01-03T00:00:00Z'))
  assert.equal(january.latest.month, '2026-11')
  assert.deepEqual(january.material, {
    month: '2026-12', label: 'décembre 2026', amortized: '19,8 kg CO₂e', oneOff: '0 kg CO₂e',
    total: '19,8 kg CO₂e', partial: false
  })
})
