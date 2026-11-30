import assert from 'node:assert/strict'
import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { chromium } from 'playwright'

process.env.DOTENV_CONFIG_PATH = '/dev/null'
process.env.DISABLE_WORKER = 'true'
process.env.DISABLE_STORAGE = 'true'
process.env.DISABLE_WALL = 'true'
const { buildApp } = await import('../../server.js')

test('Golden Journey — footer, daily readings, change device and recover collection', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'site-carbon-e2e-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await writeFile(join(directory, 'penthouse.json'), JSON.stringify({ days: [
    { day: '2026-11-26', energyKwh: 1.5, co2Grams: 32, coveredSeconds: 86400 },
    { day: '2026-11-05', energyKwh: 2, co2Grams: 12, coveredSeconds: 43200 }
  ] }))
  const app = await buildApp({
    databaseConfigured: false,
    initializeStorage: false,
    storageEnabled: false,
    carbonSnapshotDirectory: directory,
    now: () => new Date('2026-11-27T12:00:00Z'),
    podcastEpisodesFetcher: async () => []
  })
  t.after(() => app.close())
  const base = await app.listen({ port: 0, host: '127.0.0.1' })
  const browser = await chromium.launch({
    chromiumSandbox: true,
    channel: process.env.E2E_BROWSER_CHANNEL || undefined,
    executablePath: process.env.E2E_BROWSER_EXECUTABLE || undefined
  })
  t.after(() => browser.close())
  const page = await browser.newPage({ javaScriptEnabled: false })
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, route => route.abort())
  await page.goto(base)
  await page.getByRole('contentinfo').getByRole('link', { name: 'Bilan carbone' }).click()
  assert.equal(new URL(page.url()).pathname, '/carbone')
  await page.getByRole('heading', { name: 'Mon bilan carbone' }).waitFor()
  const sections = page.getByRole('main').getByRole('heading', { level: 2 })
  assert.deepEqual(await sections.allTextContents(), [
    'Consommation en fonctionnement', 'Relevés de Penthouse', 'Déplacements, repas et visio', 'Matériel'
  ])
  const monthly = page.getByRole('region', { name: 'Déplacements, repas et visio' })
  const travel = monthly.getByRole('term').filter({ hasText: /^Déplacements$/ }).locator('..')
  const meals = monthly.getByRole('term').filter({ hasText: /^Repas dehors$/ }).locator('..')
  const video = monthly.getByRole('term').filter({ hasText: /Visio et webinaires/ }).locator('..')
  await monthly.getByText('12,94 kg CO₂e', { exact: true }).waitFor()
  assert.match(await travel.innerText(), /6,6 kg CO₂e/)
  assert.match(await travel.innerText(), /2\s251 km en train, environ 314 kg CO₂e de moins qu’en voiture diesel en solo à distance égale/)
  assert.match(await meals.innerText(), /5,95 kg CO₂e/)
  assert.match(await meals.innerText(), /7 repas végétariens, environ 4 kg CO₂e de moins qu’avec du poulet/)
  assert.match(await video.innerText(), /395 g CO₂e/)
  assert.match(await video.innerText(), /13 h 55 planifiées dans mon agenda/)
  assert.match(await video.getByRole('link').innerText(), /28 g CO₂e par heure en HD sur réseau fixe/)
  assert.match(await video.innerText(), /switch Ethernet 10 Gbit\/s du bureau sera mesuré à la prise/)
  assert.doesNotMatch(await video.innerText(), /Wi-Fi|basse définition/i)
  assert.match(await video.getByRole('link').getAttribute('href'), /^https:\/\/impactco2\.fr\//)
  assert.doesNotMatch(await monthly.innerText(), /bœuf|Que changent le train/)
  await monthly.getByText('Voir la répartition par activité', { exact: true }).click()
  await monthly.getByText('Missions clients', { exact: true }).waitFor()
  await monthly.getByText('Visio non attribuée', { exact: true }).waitFor()
  const material = page.getByRole('region', { name: 'Matériel', exact: true })
  await material.locator('time[datetime="2026-10"]').waitFor()
  await material.getByText('29,06 kg CO₂e', { exact: true }).waitFor()
  await material.getByText('Estimation partielle', { exact: true }).waitFor()
  assert.match(await material.getByText('Amortissement', { exact: true }).locator('..').textContent(), /19,55 kg CO₂e/)
  assert.match(await material.getByText('Achats ponctuels', { exact: true }).locator('..').textContent(), /9,51 kg CO₂e/)
  const hosted = page.getByRole('region', { name: 'Ce qui tourne sur Penthouse' })
  assert.equal(await hosted.count(), 0)
  await page.getByRole('link', { name: '30 jours', exact: true }).click()
  assert.equal(await hosted.count(), 0)
  await page.getByRole('link', { name: '7 jours', exact: true }).click()
  await page.getByRole('link', { name: 'Voir les relevés et les applications de Penthouse' }).click()
  assert.equal(new URL(page.url()).searchParams.get('poste'), 'penthouse')
  await hosted.getByRole('link', { name: 'Studio Sincère', exact: true }).waitFor()
  await hosted.getByRole('link', { name: 'Grand Tour des Hauts-de-France', exact: true }).waitFor()
  await hosted.getByText('La répartition par application est indisponible sur cette période.').waitFor()
  assert.doesNotMatch(await page.content(), /Leboncoin|M3 Pro reconditionné/)
  assert.equal((await page.request.get(base + '/monthly.json')).status(), 404)
  assert.equal(await page.getByRole('row').count(), 8)
  assert.match(await page.getByRole('row').nth(1).textContent(), /1,5 kWh\s*32 g CO₂e\s*100\s*%/)
  await page.getByRole('link', { name: '30 jours', exact: true }).click()
  assert.equal(await page.getByRole('row').count(), 31)
  await page.getByText('44 g CO₂e', { exact: true }).waitFor()

  const updatedPenthouse = join(directory, 'penthouse.new')
  await writeFile(updatedPenthouse, JSON.stringify({ days: [
    { day: '2026-11-26', energyKwh: 1.5, co2Grams: 32, coveredSeconds: 86400,
      attribution: { apps: { colossus: 4, studio: 0, 'private-namespace': 9 }, idleGrams: 22 } },
    { day: '2026-11-05', energyKwh: 2, co2Grams: 12, coveredSeconds: 43200,
      attribution: { apps: { colossus: 2 }, idleGrams: 8 } }
  ] }))
  await rename(updatedPenthouse, join(directory, 'penthouse.json'))
  await page.reload()
  await hosted.getByText('6 g CO₂e', { exact: true }).waitFor()
  await hosted.getByText('38 g CO₂e', { exact: true }).waitFor()
  await hosted.getByText('dont 30 g CO₂e au repos estimé', { exact: true }).waitFor()
  await hosted.getByText('0 g CO₂e', { exact: true }).waitFor()
  await hosted.getByText('Donnée indisponible', { exact: true }).first().waitFor()
  const codex = hosted.locator('dl > div').filter({ has: page.getByText('Codex', { exact: true }) })
  await codex.getByText('Donnée indisponible', { exact: true }).waitFor()
  assert.match(await codex.textContent(), /sur Penthouse dans le groupe de l’instance distante/)
  assert.doesNotMatch(await page.content(), /private-namespace/)
  assert.equal((await page.request.get(base + '/penthouse.json')).status(), 404)
  await page.getByRole('link', { name: '7 jours', exact: true }).first().click()
  await hosted.getByText('4 g CO₂e', { exact: true }).waitFor()
  await hosted.getByText('28 g CO₂e', { exact: true }).waitFor()
  assert.match(await hosted.textContent(), /1 jour avec une répartition sur 7/)

  await writeFile(updatedPenthouse, JSON.stringify({ days: [
    { day: '2026-11-26', energyKwh: 1.5, co2Grams: 32, coveredSeconds: 86400,
      attribution: { apps: { colossus: 4, studio: 0, codex: 0 }, idleGrams: 22, codexCoveredSeconds: 3600 } },
    { day: '2026-11-05', energyKwh: 2, co2Grams: 12, coveredSeconds: 43200,
      attribution: { apps: { colossus: 2, codex: 1 }, idleGrams: 8, codexCoveredSeconds: 1800 } }
  ] }))
  await rename(updatedPenthouse, join(directory, 'penthouse.json'))
  await page.reload()
  await codex.getByText('0 g CO₂e', { exact: true }).waitFor()
  await codex.getByText('Mesure sur 1 h', { exact: true }).waitFor()
  await page.getByRole('link', { name: '30 jours', exact: true }).click()
  await codex.getByText('1 g CO₂e', { exact: true }).waitFor()
  await codex.getByText('Mesure sur 1 h et 30 min', { exact: true }).waitFor()
  const shared = hosted.locator('dl > div').filter({ has: page.getByText('Infrastructure partagée', { exact: true }) })
  await shared.getByText('37 g CO₂e', { exact: true }).waitFor()
  await shared.getByText('dont 30 g CO₂e au repos estimé', { exact: true }).waitFor()
  await page.getByText('44 g CO₂e', { exact: true }).waitFor()
  await page.getByRole('link', { name: '7 jours', exact: true }).click()

  await page.getByRole('link', { name: 'Voir les relevés de Frigo', exact: true }).click()
  await page.getByRole('heading', { name: 'Relevés de Frigo' }).waitFor()
  assert.equal(await hosted.count(), 0)
  await page.getByText('Aucun relevé disponible pour cet équipement sur cette période.').waitFor()

  const privateFile = join(directory, 'frigo.new')
  await writeFile(privateFile, JSON.stringify({
    internal: 'private-collector.example',
    days: [{ day: '2026-11-26', energyKwh: 3, co2Grams: 0, coveredSeconds: 86400 }]
  }))
  await rename(privateFile, join(directory, 'frigo.json'))
  await page.reload()
  await page.getByText('0 g CO₂e', { exact: true }).first().waitFor()
  assert.doesNotMatch(await page.content(), /private-collector\.example/)
  assert.equal((await page.request.get(base + '/frigo.json')).status(), 404)
  assert.equal((await page.request.get(base + '/carbone?poste=unknown')).status(), 400)

  await page.getByRole('link', { name: 'Voir les relevés et les applications de Penthouse' }).click()
  await hosted.getByText('4 g CO₂e', { exact: true }).waitFor()
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
  }

  await writeFile(join(directory, 'monthly.json'), JSON.stringify({ months: [
    { month: '2026-09', totalGrams: 1000, kinds: { travel: 1000 } },
    { month: '2026-08', totalGrams: 1000, kinds: { travel: 1000 }, videoMinutes: 0 }
  ] }))
  await page.reload()
  const september = monthly.locator('details').filter({ has: page.locator('summary time[datetime="2026-09"]') })
  await september.locator('summary').click()
  const unknownVideo = september.getByRole('term').filter({ hasText: /Visio et webinaires/ }).locator('..')
  assert.match(await unknownVideo.innerText(), /Hors total/)
  assert.match(await unknownVideo.innerText(), /Durée non renseignée dans mon agenda/)
  assert.doesNotMatch(await unknownVideo.innerText(), /0 g CO₂e/)
  const august = monthly.locator('details').filter({ has: page.locator('summary time[datetime="2026-08"]') })
  await august.locator('summary').click()
  const zeroVideo = august.getByRole('term').filter({ hasText: /Visio et webinaires/ }).locator('..')
  assert.match(await zeroVideo.innerText(), /0 g CO₂e/)
  assert.match(await zeroVideo.innerText(), /0 h 00 planifiées dans mon agenda/)
})
