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
      { id: 'invoice-1', month: '2026-10', category: 'client', kind: 'travel', quantity: 450, factorGrams: 2.93, client: 'Private client' },
      { id: 'meal-1', month: '2026-10', category: 'pro-bono', kind: 'meal', quantity: 1, factorGrams: 850, location: 'Private location' }
    ]
  }
  const result = projectMonthlyCarbon(register)
  assert.deepEqual(result.months[0], {
    month: '2026-10',
    videoMinutes: 835,
    totalGrams: 2168.5,
    kinds: { travel: 1318.5, meal: 850, lodging: 0, event: 0 },
    categories: { client: 1318.5, 'pro-bono': 850, other: 0 }
  })
  assert.doesNotMatch(JSON.stringify(result), /Private|invoice-1/)
  assert.deepEqual(projectMonthlyClients(register).months[0].clients.map(({ label, totalGrams }) => [label, totalGrams]), [
    ['Private client', 1318.5], ['Pro bono', 850]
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
  const december = await buildMonthlyCarbon(directory, new Date('2026-11-30T23:00:00Z'))
  assert.equal(december.latest.month, '2026-11')
  assert.deepEqual(december.previous.map(month => month.month), ['2026-10'])
  await writeFile(join(directory, 'monthly.json'), '{invalid-json')
  const fallback = await buildMonthlyCarbon(directory, new Date('2026-12-02T00:00:00Z'))
  assert.equal(fallback.latest.month, '2026-10')
  assert.equal(fallback.pendingMonth, 'novembre 2026')
})
