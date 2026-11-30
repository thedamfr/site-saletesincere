import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { buildMonthlyCarbon, projectMonthlyCarbon, projectMonthlyClients } from '../../server/services/carbon-monthly.js'

test('the private register exports totals without client, itinerary or equipment identifiers', () => {
  const register = {
    months: [{ month: '2026-10', videoMinutes: 835 }],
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
    comparisons: { vegetarianMeals: 1, train: { kilometers: 450, grams: 1318.5 } }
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
  assert.equal(november.latest.total, '12,5 kg CO₂e')
  assert.deepEqual(november.latest.mealComparison.month, {
    count: 7, vegetarian: '5,95 kg CO₂e', chicken: '10,22 kg CO₂e', beef: '34,79 kg CO₂e',
    chickenGap: '4,27 kg CO₂e', beefGap: '28,84 kg CO₂e'
  })
  const december = await buildMonthlyCarbon(directory, new Date('2026-11-30T23:00:00Z'))
  assert.equal(december.latest.month, '2026-11')
  assert.equal(december.latest.trainComparison.month, null)
  assert.equal(december.latest.mealComparison.month, null)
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
  assert.deepEqual(latest.trainComparison.month, {
    kilometers: '100', train: '2,77 kg CO₂e', car: '14,23 kg CO₂e', gap: '11,46 kg CO₂e'
  })
  assert.deepEqual(latest.kinds, [{ label: 'Déplacements', value: '2,8 kg CO₂e' }])
})
