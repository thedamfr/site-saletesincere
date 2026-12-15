import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import Handlebars from 'handlebars'

const read = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8')

test('contact events are deduplicated and limited to visible invitations and explicit actions', () => {
  const document = new EventTarget()
  const links = ['production', 'production', 'photographie'].map((contactOffer) =>
    Object.assign(new EventTarget(), { dataset: { contactOffer } }),
  )
  document.querySelectorAll = () => links
  document.visibilityState = 'hidden'
  const requests = []
  let show
  class IntersectionObserver {
    constructor(callback) {
      show = (target, visible) =>
        callback([{ target, isIntersecting: visible, intersectionRatio: Number(visible) }])
    }
    observe() {}
  }
  runInNewContext(read('public/contact-metrics.js'), {
    document,
    navigator: {},
    IntersectionObserver,
    fetch: async (url, options) => {
      requests.push({ url, options })
      throw new Error('Offline')
    },
  })
  show(links[0], true)
  show(links[2], false)
  assert.equal(requests.length, 0)
  document.visibilityState = 'visible'
  document.dispatchEvent(new Event('visibilitychange'))
  show(links[1], true)
  links[1].dispatchEvent(new Event('click'))
  links[0].dispatchEvent(new Event('click'))
  show(links[2], true)
  for (const detail of [
    'continue',
    'verified',
    'verified',
    'mail',
    { text: 'private' },
    'view',
    'unrelated',
  ]) {
    document.dispatchEvent(new CustomEvent('contact:metric', { detail }))
  }
  for (const { url, options } of requests) {
    assert.equal(url, '/api/contact/metrics')
    assert.equal(options.method, 'POST')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.referrerPolicy, 'no-referrer')
    assert.equal(options.keepalive, true)
  }
  assert.deepEqual(
    requests.map(({ options }) => JSON.parse(options.body)),
    [
      { event: 'view', offer: 'production' },
      { event: 'open', offer: 'production' },
      { event: 'view', offer: 'photographie' },
      { event: 'continue' },
      { event: 'verified' },
      { event: 'mail' },
    ],
  )
})

test('the public pages keep the existing email and navigation when Contact is disabled', () => {
  const engine = Handlebars.create()
  engine.registerHelper('eq', (a, b) => a === b)
  for (const name of ['header', 'footer'])
    engine.registerPartial(name, read('server/views/partials/' + name + '.hbs'))
  for (const [view, offer] of Object.entries({
    landing: 'projet',
    photography: 'photographie',
    'production-podcast': 'production',
    podcast: null,
  })) {
    const render = engine.compile(read('server/views/' + view + '.hbs'))
    const original = render({})
    assert.match(original, /href="\/#contact"/)
    assert.doesNotMatch(original, /href="\/(contact|skills)|contact-metrics\.js|data-contact-offer/)
    const html = render({ contactEnabled: true })
    assert.match(html, /href="\/contact"/)
    assert.deepEqual(html.match(/href="mailto:[^"]*"/g), original.match(/href="mailto:[^"]*"/g))
    if (offer) {
      if (view === 'landing') {
        const offers = html.split('aria-labelledby="offers-title"')[1].split('</section>')[0]
        assert.ok(offers.includes('href="/contact#projet"'))
        assert.ok(html.includes('href="/contact#formulaire"'))
      }
      assert.ok(html.includes('href="/contact#' + offer + '"'))
      assert.ok(html.includes('data-contact-offer="' + offer + '"'))
      assert.match(html, /src="\/contact-metrics\.js"/)
      assert.match(html, /href="\/skills\/qualify-project\/SKILL.md"/)
    } else {
      for (const name of ['charbon', 'fissure']) {
        assert.ok(html.includes('href="/contact#' + name + '"'))
        assert.ok(html.includes('href="/skills/propose-' + name + '/SKILL.md"'))
      }
      assert.doesNotMatch(html, /contact-metrics\.js|data-contact-offer/)
    }
  }
})

test('agent guides can be located directly from the public index without installation', () => {
  const index = read('public/llms.txt')
  for (const name of ['qualify-project', 'propose-charbon', 'propose-fissure']) {
    const path = '/skills/' + name + '/SKILL.md'
    assert.ok(index.includes('(' + path + ')'))
    const instructions = read('public' + path)
    assert.ok(instructions.startsWith('---\nname: ' + name + '\ndescription: '))
    assert.ok(instructions.includes('damien@saletesincere.fr'))
  }
})
