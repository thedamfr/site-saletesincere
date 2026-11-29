import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { buildApp } from '../../server.js'

test('the carbon page distinguishes measured zero, partial coverage and unavailable devices', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'site-carbon-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await writeFile(join(directory, 'penthouse.json'), JSON.stringify({
    days: [
      { day: '2026-11-26', energyKwh: 0, co2Grams: 0, coveredSeconds: 43200 },
      { day: '2026-11-10', energyKwh: 1, co2Grams: 20, coveredSeconds: 86400 },
      { day: '2026-11-27', energyKwh: 999, co2Grams: 999, coveredSeconds: 60 }
    ]
  }))
  await writeFile(join(directory, 'frigo.json'), 'invalid data')
  const app = await buildApp({
    databaseConfigured: false,
    initializeStorage: false,
    storageEnabled: false,
    carbonSnapshotDirectory: directory,
    now: () => new Date('2026-11-27T12:00:00Z')
  })
  t.after(() => app.close())

  const page = await app.inject('/carbone')
  assert.equal(page.statusCode, 200)
  assert.match(page.body, /0 g CO₂e/)
  assert.match(page.body, /50\s*%/)
  assert.doesNotMatch(page.body, /999 g CO₂e|20 g CO₂e|invalid data/)
  for (const device of ['Penthouse', 'Frigo', 'M3 Pro', 'Prises Meross']) {
    assert.ok(page.body.includes(device))
  }

  const extended = await app.inject('/carbone?jours=30')
  assert.equal(extended.statusCode, 200)
  assert.match(extended.body, /20 g CO₂e/)
  const fridge = await app.inject('/carbone?poste=frigo')
  assert.match(fridge.body, /Aucun relevé disponible/)
  assert.doesNotMatch(fridge.body, /invalid data/)
})
