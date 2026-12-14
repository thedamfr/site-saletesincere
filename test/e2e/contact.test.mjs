import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const staging = process.env.CONTACT_E2E_TARGET === 'staging'
process.env.DOTENV_CONFIG_PATH = '/dev/null'
process.env.DISABLE_WORKER = 'true'
process.env.NODE_ENV = 'development'
process.env.SALENEWS_PUBLIC_BASEURL = ''

test('Golden Journeys du contact simulé', async (t) => {
  let origin = 'https://staging.saletesincere.fr'
  if (!staging) {
    const { buildApp } = await import('../../server.js')
    const app = await buildApp({
      contactPreview: true,
      storageEnabled: false,
      wallEnabled: false,
      databaseConfigured: false,
    })
    t.after(() => app.close())
    origin = await app.listen({ host: '127.0.0.1', port: 0 })
  }
  const browser = await chromium.launch({
    channel: process.env.E2E_BROWSER_CHANNEL || 'chromium',
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    chromiumSandbox: true,
    headless: true,
  })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 1200, height: 960 } })
  page.setDefaultTimeout(4500)
  const unexpected = []
  page.on('pageerror', (err) => unexpected.push(err.name))
  await page.route('**/*', (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (
      url.origin === origin &&
      req.method() === 'GET' &&
      [
        '/site-header.css?v=1',
        '/site-footer.css?v=1',
        '/contact',
        '/contact-preview.css',
        '/contact-preview.js',
        '/contact-qualification.js',
        '/images/logo-noname-web.svg',
        '/images/logo-salete-sincere-horizontal.png',
      ].includes(url.pathname + url.search)
    )
      return route.continue()
    unexpected.push(req.resourceType())
    return route.abort()
  })
  const load = async () => {
    const res = await page.goto(origin + '/contact')
    assert.equal(res.status(), 200)
    assert.match(res.headers()['x-robots-tag'] || '', /noindex/i)
    await page.waitForSelector('#ss-case option', { state: 'attached' })
  }
  const select = (id) => page.selectOption('#ss-case', id)
  const click = (action) =>
    page
      .locator('[data-do="' + action + '"]')
      .first()
      .click()
  const draft = async () => {
    const body = await page.inputValue('#ss-text')
    const link = new URL(await page.getAttribute('#ss-send', 'href'))
    assert.equal(link.protocol, 'mailto:')
    assert.equal(link.pathname, 'damien@saletesincere.fr')
    assert.deepEqual([...link.searchParams.keys()], ['subject', 'body'])
    assert.equal(link.searchParams.get('body'), body.replace(/\n/g, '\r\n'))
    assert.equal(link.searchParams.get('subject'), await page.inputValue('#ss-subject'))
    assert.doesNotMatch(body, /[0-5]\/5|À qualifier|402618|Passer et préparer/)
    return body
  }
  const score = () => page.getAttribute('[data-points]', 'data-points')
  const capture = async (name) => {
    const dir = process.env.CONTACT_E2E_OUTPUT
    if (!dir) return
    await mkdir(dir, { recursive: true })
    await page.screenshot({ path: join(dir, name + '.png'), fullPage: true, animations: 'disabled' })
  }
  await load()
  await capture('relance')
  await t.test('Charbon, passer ou préciser le geste sans imposer des détails privés', async () => {
    assert.equal(await score(), '3')
    await page.fill('#ss-text', 'Information privée à écarter')
    await click('skip')
    assert.doesNotMatch(await draft(), /privée à écarter/)
    assert.equal(await score(), '3')
    await click('relive')
    await click('example-0')
    assert.equal(await score(), '5')
    assert.match(await draft(), /raccord/)
    await click('replay')
    assert.equal(await page.locator('textarea').count(), 0)
    await click('private-2')
    await click('begin')
    await click('skip')
    assert.match(await draft(), /maquillée/)
    await page.selectOption('#ss-privacy', { label: 'Anonyme' })
    assert.match(await draft(), /voix naturelle/)
    await select('intro')
    await click('intro-mail')
    assert.match(await draft(), /avec son accord/)
  })
  await t.test('Charbon, garder la main quand le récit prend forme après trois relances', async () => {
    await select('charbon-long')
    await click('private-1')
    await click('begin')
    await click('continue')
    await click('fill')
    await click('verify')
    for (let i = 0; i < 3; i++) await click('example-0')
    await capture('continuer')
    await click('extend')
    assert.match(await page.textContent('#ss-question'), /équipe/)
    await click('example-0')
    assert.match(await draft(), /validation/)
    assert.equal(await score(), '5')
  })
  await t.test('Photo, continuer après trois réponses utiles ou conclure immédiatement', async () => {
    await select('photo-long')
    await click('begin')
    await click('continue')
    await click('verify')
    await page.waitForSelector('[role=alert]')
    await click('fill')
    await click('verify')
    const topics = new Set()
    const answer = async () => {
      const question = await page.textContent('#ss-question')
      assert.equal(topics.has(question), false)
      topics.add(question)
      await click('example-0')
    }
    for (let i = 0; i < 3; i++) await answer()
    assert.equal(await page.locator('main [data-points]').count(), 0)
    await click('extend')
    await answer()
    await answer()
    assert.equal(topics.size, 5)
    assert.match(await draft(), /valide directement/)
    await select('conference')
    await click('example-0')
    await click('skip')
    assert.match(await draft(), /3 000/)
    await select('conference')
    await page.fill('#ss-text', 'Ça dépend.')
    await click('reply')
    await draft()
    await select('unknown')
    await click('begin')
    await draft()
  })
  await t.test('Fissure, suggestion confirmée et coût explicite', async () => {
    await select('fissure-debt')
    await click('begin')
    await click('match-debt')
    assert.equal(await score(), '5')
    assert.match(await draft(), /dette technique/)
    await select('fissure-live')
    assert.equal(await score(), '3')
    await click('example-1')
    assert.equal(await score(), '3')
    await draft()
  })
  await t.test('Repli, texte inerte et aucune persistance après rechargement', async () => {
    await page.setViewportSize({ width: 360, height: 800 })
    await select('charbon-live')
    await page.fill('#ss-text', 'Réponse en cours')
    await click('manual')
    await page.fill('#ss-text', 'Brouillon du formulaire')
    await page.getByLabel('Un premier échange').check()
    await click('back')
    assert.equal(await page.inputValue('#ss-text'), 'Réponse en cours')
    await click('manual')
    assert.equal(await page.inputValue('#ss-text'), 'Brouillon du formulaire')
    assert.equal(await page.getByLabel('Un premier échange').isChecked(), true)
    await select('off')
    await click('begin')
    await page.getByText('Revenons à ta demande.').waitFor()
    await select('coach')
    await click('outage')
    await page.fill('#ss-text', '<img src=x onerror=alert(0)>')
    await click('prepare')
    assert.equal(await page.locator('main img').count(), 0)
    await page.fill('#ss-text', 'Initiales privées & café\nC++ #1? &bcc=nobody@example.org')
    await draft()
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.reload()
    await page.waitForSelector('#ss-question')
    await capture('mobile')
    assert.equal(await page.inputValue('#ss-text'), '')
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0)
    assert.equal(new URL(page.url()).search, '')
  })
  assert.deepEqual(unexpected, [])
})
