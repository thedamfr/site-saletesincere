import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildApp } from '../../server.js'

const stagingHost = 'staging.saletesincere.fr'
const previewPaths = [
  '/contact',
  '/contact.css',
  '/contact.js',
  '/contact-model.js',
  '/contact-project.js',
  '/contact-qualification.js',
  '/contact-editorial.js',
  '/contact-metrics.js',
  '/llms.txt',
  '/skills/propose-charbon/SKILL.md',
  '/skills/qualify-project/SKILL.md',
  '/skills/propose-fissure/SKILL.md',
]

async function createApp(t, env = {}) {
  t.mock.property(process, 'env', {
    NODE_ENV: 'development',
    ...env,
  })
  const unexpectedAccess = async () => assert.fail('The preview must not use external services')
  const app = await buildApp({
    storageEnabled: false,
    databaseConfigured: false,
    databaseAdapter: { query: unexpectedAccess, connect: unexpectedAccess },
    podcastEpisodesFetcher: unexpectedAccess,
  })
  t.after(() => app.close())
  return app
}

test('staging renders the visitor contact without external services', async (t) => {
  const app = await createApp(t, {
    NODE_ENV: 'production',
    SALENEWS_PUBLIC_BASEURL: 'https://' + stagingHost,
  })
  const headers = { host: stagingHost }
  const page = await app.inject({ url: '/contact', headers })
  assert.equal(page.statusCode, 200)
  assert.match(page.body, /data-contact/)
  assert.doesNotMatch(page.body, /simulation|scénario|rejouer|preview|402618/i)
  assert.equal(page.headers['cache-control'], 'no-store')
  assert.match(page.headers['x-robots-tag'], /noindex/)
  assert.equal(page.headers['set-cookie'], undefined)
  const policy = page.headers['content-security-policy'].split(';').map((value) => value.trim())
  for (const directive of [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "connect-src 'self'",
    "form-action 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ])
    assert.ok(policy.includes(directive), directive)
  for (const url of previewPaths.slice(1)) {
    if (!['/contact-qualification.js', '/contact-model.js', '/contact-project.js', '/contact-editorial.js'].includes(url))
      assert.ok(page.body.includes(url))
    assert.equal((await app.inject({ url, headers })).statusCode, 200)
  }
  assert.equal((await app.inject({ method: 'POST', url: '/contact', headers })).statusCode, 404)
  assert.equal((await app.inject({ url: '/contact', headers: { host: 'saletesincere.fr' } })).statusCode, 404)
})

test('contact is off by default even if the request claims to be on staging', async (t) => {
  const app = await createApp(t)
  for (const host of ['localhost', stagingHost]) {
    for (const url of previewPaths) {
      assert.equal((await app.inject({ url, headers: { host } })).statusCode, 404, url)
    }
  }
})

test('the local opt-in never enables the public production deployment', async (t) => {
  const app = await createApp(t, { NODE_ENV: 'production', CONTACT_LOCAL: 'true' })
  for (const host of ['saletesincere.fr', 'localhost', stagingHost]) {
    for (const url of previewPaths) {
      assert.equal((await app.inject({ url, headers: { host } })).statusCode, 404, url)
    }
  }
  assert.equal((await app.inject('/style.css')).statusCode, 200)
})

test('local contact preview is restricted to loopback with an explicit opt-in', async (t) => {
  const app = await createApp(t, { CONTACT_LOCAL: 'true' })
  for (const url of previewPaths) {
    const headers = { host: '127.0.0.1:3000' }
    assert.equal((await app.inject({ url, headers, remoteAddress: '192.0.2.9' })).statusCode, 404, url)
    assert.equal((await app.inject({ url, headers: { host: 'saletesincere.fr' } })).statusCode, 404, url)
    assert.equal((await app.inject({ url, headers })).statusCode, 200, url)
  }
})

const production = {
  NODE_ENV: 'production',
  RELEASE_COMMIT: 'a'.repeat(40),
  RELEASE_DIGEST: 'sha256:' + 'b'.repeat(64),
}

test('OVH production serves the indexable page, public guides and links without an email relay', async (t) => {
  const app = await createApp(t, production)
  const headers = { host: 'saletesincere.fr' }
  const page = await app.inject({ url: '/contact', headers })
  assert.equal(page.statusCode, 200)
  assert.equal(page.headers['cache-control'], 'no-store')
  assert.equal(page.headers['x-robots-tag'], undefined)
  assert.doesNotMatch(page.body, /noindex|simulation/i)
  assert.match(page.body, /data-verification="off"/)
  for (const url of previewPaths.slice(1)) {
    assert.equal((await app.inject({ url, headers })).statusCode, 200, url)
  }
  const offer = await app.inject({ url: '/photographie', headers })
  assert.match(offer.body, /href="\/contact#photographie"/)
  for (const host of ['localhost', stagingHost, 'other.invalid']) {
    assert.equal((await app.inject({ url: '/contact', headers: { host } })).statusCode, 404)
  }
  const unavailable = await app.inject({
    method: 'POST', url: '/api/contact/code',
    headers: { ...headers, origin: 'https://saletesincere.fr' }, payload: { email: 'test@example.org' },
  })
  assert.equal(unavailable.statusCode, 503)
})

test('the production kill switch also disables contact assets and calls to action', async (t) => {
  const app = await createApp(t, { ...production, CONTACT_ENABLED: 'false' })
  const headers = { host: 'saletesincere.fr' }
  for (const url of previewPaths)
    assert.equal((await app.inject({ url, headers })).statusCode, 404, url)
  const offer = await app.inject({ url: '/photographie', headers })
  assert.doesNotMatch(offer.body, /data-contact-offer/)
})
