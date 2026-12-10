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

async function openCarbonSite(t, directory, now) {
  const app = await buildApp({
    databaseConfigured: false,
    initializeStorage: false,
    storageEnabled: false,
    carbonSnapshotDirectory: directory,
    now,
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
  return { page, base }
}

test('Golden Journey — footer, daily readings, change device and recover collection', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'site-carbon-e2e-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await writeFile(join(directory, 'penthouse.json'), JSON.stringify({ days: [
    { day: '2026-11-26', energyKwh: 1.5, co2Grams: 32, coveredSeconds: 86400 },
    { day: '2026-11-05', energyKwh: 2, co2Grams: 12, coveredSeconds: 43200 }
  ] }))
  const currentTime = new Date('2026-11-27T12:00:00Z')
  const { page, base } = await openCarbonSite(t, directory, () => currentTime)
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

// Match each amount and variation to its own heading, including when two rows share a value.
async function assertBreakdownRow(section, label, amount, variation) {
  const row = section.getByText(label, { exact: true }).locator('..')
  assert.equal(await row.getByText(amount, { exact: true }).isVisible(), true, label)
  const comparison = variation + ' par rapport à octobre 2026'
  assert.equal(await row.getByText(comparison, { exact: true }).isVisible(), true, `${label} — ${comparison}`)
}

test('Golden Journey — read November emissions, inspect purchases by keyboard and compare October on mobile', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'site-carbon-month-e2e-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const { page, base } = await openCarbonSite(t, directory, () => new Date('2026-12-01T10:00:00Z'))
  await page.setViewportSize({ width: 320, height: 900 })
  await page.goto(base + '/carbone')
  const monthly = page.getByRole('region', { name: 'Déplacements, repas et visio' })
  const november = monthly.locator(':scope > .carbon-month-grid')
  await monthly.locator('.carbon-month-header time[datetime="2026-11"]').waitFor()
  await november.getByText('9,13 kg CO₂e', { exact: true }).waitFor()
  assert.match(await november.innerText(), /1\s808 km en train/)
  assert.match(await november.innerText(), /4 repas végétariens/)
  assert.match(await november.innerText(), /15 h 10 planifiées/)
  assert.match(await november.innerText(), /-3,81 kg CO₂e \(-29,46 %\) par rapport à octobre 2026/)
  await assertBreakdownRow(november, 'Déplacements', '5,3 kg CO₂e', '-1,3 kg CO₂e (-19,68 %)')
  await assertBreakdownRow(november, 'Repas dehors', '3,4 kg CO₂e', '-2,55 kg CO₂e (-42,86 %)')
  await assertBreakdownRow(november, 'Visio et webinaires', '430 g CO₂e', '+35,43 g CO₂e (+8,98 %)')
  const activity = november.getByRole('group')
  await activity.getByText('Voir la répartition par activité', { exact: true }).press('Enter')
  assert.deepEqual(await activity.getByRole('term').allTextContents(), ['Missions clients', 'Pro bono', 'Autres activités pro', 'Visio non attribuée'])
  await assertBreakdownRow(activity, 'Missions clients', '8,7 kg CO₂e', '+23,44 g CO₂e (+0,27 %)')
  await assertBreakdownRow(activity, 'Pro bono', '0 kg CO₂e', '-3,02 kg CO₂e (-100 %)')
  await assertBreakdownRow(activity, 'Autres activités pro', '0 kg CO₂e', '-850 g CO₂e (-100 %)')
  await assertBreakdownRow(activity, 'Visio non attribuée', '430 g CO₂e', '+35,43 g CO₂e (+8,98 %)')

  const october = monthly.locator('details').filter({ has: page.locator('summary time[datetime="2026-10"]') })
  await october.locator(':scope > summary').press('Enter')
  await october.getByText('12,94 kg CO₂e', { exact: true }).waitFor()
  const material = page.getByRole('region', { name: 'Matériel', exact: true })
  await material.locator('.carbon-month-header time[datetime="2026-11"]').waitFor()
  const currentMaterial = material.locator(':scope > .carbon-month-grid')
  await currentMaterial.getByText('184,44 kg CO₂e', { exact: true }).waitFor()
  await currentMaterial.getByText('Estimation partielle', { exact: true }).waitFor()
  assert.match(await currentMaterial.innerText(), /\+155,38 kg CO₂e \(\+534,74 %\) par rapport à octobre 2026/)
  await assertBreakdownRow(currentMaterial, 'Amortissement', '19,55 kg CO₂e', '0 g CO₂e (0 %)')
  await assertBreakdownRow(currentMaterial, 'Achats ponctuels', '164,89 kg CO₂e', '+155,38 kg CO₂e (+1\u202f633,92 %)')

  const purchasesToggle = material.getByText('Voir le détail des achats', { exact: true })
  const purchases = purchasesToggle.locator('..')
  assert.equal(await purchases.getByRole('listitem').count(), 0)
  await purchasesToggle.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  assert.equal(await purchasesToggle.evaluate(element => element === document.activeElement), true)
  await page.keyboard.press('Enter')
  const included = purchases.getByRole('list').first().getByRole('listitem')
  const expectedItems = [
    ['2026-11-05', 'Micro sans fil USB-C Elgato Wave Go', '83,32 €', '16,9 kg CO₂e'],
    ['2026-11-08', 'Moniteur Viltrox DC-X2 avec cage et batterie NP-F550', '211,67 €', '42,95 kg CO₂e'],
    ['2026-11-10', 'Support de fond EMART 3 × 3,6 m avec sac', '56,65 €', '16,87 kg CO₂e'],
    ['2026-11-17', '2 batteries SmallRig VB99 Lite de 99 Wh', '157,28 €', '44,17 kg CO₂e'],
    ['2026-11-17', 'Plaque V-mount SmallRig 4505B', '76,45 €', '22,76 kg CO₂e'],
    ['2026-11-19', 'Station de recharge de bureau EcoFlow RAPID Pro 320 W', '75,62 €', '21,24 kg CO₂e']
  ]
  assert.equal(await included.count(), expectedItems.length)
  for (const [date, label, price, carbon] of expectedItems) {
    const item = included.filter({ has: page.getByText(label, { exact: true }) })
    assert.equal(await item.locator('time').getAttribute('datetime'), date)
    const priceRow = item.getByText('Prix HT du lot', { exact: true }).locator('..')
    const carbonRow = item.getByText('CO₂e estimé', { exact: true }).locator('..')
    assert.equal(await priceRow.getByText(price, { exact: true }).isVisible(), true, label)
    assert.equal(await carbonRow.getByText(carbon, { exact: true }).isVisible(), true, label)
  }
  await purchases.getByRole('heading', { name: 'Achats hors calcul' }).waitFor()
  const excluded = purchases.getByRole('list').nth(1).getByRole('listitem')
  const expectedExcluded = [
    ['2026-11-07', 'Câble HDMI 2.1 spiralé violet Alvin’s Cables'],
    ['2026-11-19', 'Câble USB-C spiralé SmallRig 4793'],
    ['2026-11-19', 'Câble Silkland 2-en-1 de 30 cm']
  ]
  assert.equal(await excluded.count(), expectedExcluded.length)
  for (const [date, label] of expectedExcluded) {
    const item = excluded.filter({ has: page.getByText(label, { exact: true }) })
    assert.equal(await item.locator('time').getAttribute('datetime'), date)
    assert.doesNotMatch(await item.innerText(), /€|CO₂e/)
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  await purchasesToggle.press('Space')
  assert.equal(await purchases.getByRole('listitem').count(), 0)
  await page.keyboard.press('Tab')
  const octoberMaterial = material.locator('details').filter({ has: page.locator('summary time[datetime="2026-10"]') })
  assert.equal(await octoberMaterial.locator(':scope > summary').evaluate(element => element === document.activeElement), true)
  await page.keyboard.press('Enter')
  await octoberMaterial.getByText('29,06 kg CO₂e', { exact: true }).waitFor()
  assert.match(await octoberMaterial.innerText(), /19,55 kg CO₂e/)
  assert.match(await octoberMaterial.innerText(), /9,51 kg CO₂e/)
  assert.doesNotMatch(await octoberMaterial.textContent(), /détail des achats|Elgato|SmallRig|EcoFlow|Viltrox|EMART|Câble/i)

  await writeFile(join(directory, 'monthly.json'), JSON.stringify({ months: [{
    month: '2026-11', material: { amortizedGrams: 0, oneOffGrams: 2000, partial: true,
      purchases: { items: [{ date: '2026-11-05', label: 'private-test-label', priceExVatCents: 500, carbonGrams: 2000 }],
        excluded: [{ date: '2026-11-06', label: 'private-test-invoice' }] } }
  }] }))
  await page.reload()
  await currentMaterial.getByText('2 kg CO₂e', { exact: true }).first().waitFor()
  assert.doesNotMatch(await page.content(), /private-test-label|private-test-invoice/)
  assert.equal(await material.getByText('Voir le détail des achats', { exact: true }).count(), 0)
  assert.equal((await page.request.get(base + '/monthly.json')).status(), 404)
})
