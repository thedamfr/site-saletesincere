import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildApp } from '../../server.js'

const stagingHost = 'staging.saletesincere.fr'
const previewPaths = ['/contact', '/contact-preview.css', '/contact-preview.js', '/contact-qualification.js']

async function createApp(t, env = {}) {
  t.mock.property(process, 'env', {
    NODE_ENV: 'development',
    ...env
  })
  const unexpectedAccess = async () => assert.fail('The preview must not use external services')
  const app = await buildApp({
    storageEnabled: false,
    databaseConfigured: false,
    databaseAdapter: { query: unexpectedAccess, connect: unexpectedAccess },
    podcastEpisodesFetcher: unexpectedAccess
  })
  t.after(() => app.close())
  return app
}

test('staging renders the contact simulation without external services or tracking', async t => {
  const app = await createApp(t, {
    NODE_ENV: 'production',
    SALENEWS_PUBLIC_BASEURL: 'https://' + stagingHost
  })
  const headers = { host: stagingHost }
  const page = await app.inject({ url: '/contact', headers })
  assert.equal(page.statusCode, 200)
  assert.match(page.body, /data-contact-preview/)
  assert.equal(page.headers['cache-control'], 'no-store')
  assert.match(page.headers['x-robots-tag'], /noindex/)
  assert.equal(page.headers['set-cookie'], undefined)
  const policy = page.headers['content-security-policy'].split(';').map(value => value.trim())
  for (const directive of [
    "default-src 'none'", "script-src 'self'", "style-src 'self'", "connect-src 'none'",
    "form-action 'none'", "base-uri 'none'", "frame-ancestors 'none'"
  ]) assert.ok(policy.includes(directive), directive)
  for (const url of previewPaths.slice(1)) {
    if (url !== '/contact-qualification.js') assert.ok(page.body.includes(url))
    assert.equal((await app.inject({ url, headers })).statusCode, 200)
  }
  assert.equal((await app.inject({ method: 'POST', url: '/contact', headers })).statusCode, 404)
  assert.equal((await app.inject({ url: '/contact', headers: { host: 'saletesincere.fr' } })).statusCode, 404)
})

test('contact is off by default even if the request claims to be on staging', async t => {
  const app = await createApp(t)
  for (const host of ['localhost', stagingHost]) {
    for (const url of previewPaths) {
      assert.equal((await app.inject({ url, headers: { host } })).statusCode, 404, url)
    }
  }
})

test('the local opt-in never enables the public production deployment', async t => {
  const app = await createApp(t, { NODE_ENV: 'production', CONTACT_PREVIEW: 'true' })
  for (const host of ['saletesincere.fr', 'localhost', stagingHost]) {
    for (const url of previewPaths) {
      assert.equal((await app.inject({ url, headers: { host } })).statusCode, 404, url)
    }
  }
  assert.equal((await app.inject('/style.css')).statusCode, 200)
})

test('local contact preview is restricted to loopback with an explicit opt-in', async t => {
  const app = await createApp(t, { CONTACT_PREVIEW: 'true' })
  for (const url of previewPaths) {
    const headers = { host: '127.0.0.1:3000' }
    assert.equal((await app.inject({ url, headers, remoteAddress: '192.0.2.9' })).statusCode, 404, url)
    assert.equal((await app.inject({ url, headers: { host: 'saletesincere.fr' } })).statusCode, 404, url)
    assert.equal((await app.inject({ url, headers })).statusCode, 200, url)
  }
})
