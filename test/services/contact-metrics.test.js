import { test } from 'node:test'
import assert from 'node:assert/strict'
import Fastify from 'fastify'
import rateLimit from '@fastify/rate-limit'
import { registerContactMetrics } from '../../server/services/contactMetrics.js'

function setup(t) {
  const app = Fastify()
  registerContactMetrics(app, { canAccess: (request) => request.hostname === 'staging.saletesincere.fr' })
  t.after(() => app.close())
  const send = (payload, headers = {}, url = '/api/contact/metrics') =>
    app.inject({
      method: 'POST',
      url,
      payload,
      headers: { host: 'staging.saletesincere.fr', origin: 'https://staging.saletesincere.fr', ...headers },
    })
  return { app, send }
}

test('commercial CTR is separate for each offer and from the four contact actions', async (t) => {
  const { app, send } = setup(t)
  assert.equal(app.contactMetrics().offers.projet.ctr, null)
  for (const event of ['view', 'view', 'open']) {
    const result = await send({ offer: 'photographie', event })
    assert.equal(result.statusCode, 204)
    assert.equal(result.headers['set-cookie'], undefined)
    assert.equal(result.body, '')
  }
  for (const event of ['continue', 'verified', 'abandon', 'mail']) {
    assert.equal((await send({ event })).statusCode, 204)
  }
  const snapshot = app.contactMetrics()
  assert.deepEqual(snapshot.offers.photographie, { views: 2, opens: 1, ctr: 0.5 })
  assert.deepEqual(snapshot.actions, { continue: 1, verified: 1, abandon: 1, mail: 1 })
  assert.equal(snapshot.offers.production.views, 0)
  snapshot.actions.mail = 0
  assert.equal(app.contactMetrics().actions.mail, 1)
  assert.equal((await app.inject('/api/contact/metrics')).statusCode, 404)
})

test('unknown fields, sources and events cannot affect totals, even on a valid page', async (t) => {
  const { app, send } = setup(t)
  const before = app.contactMetrics()
  for (const payload of [
    { event: 'view' },
    { event: 'open', offer: 'other' },
    { event: 'unknown' },
    { event: 'mail', text: 'test' },
    { event: 'abandon', offer: 'projet' },
    { event: 'view', offer: 'projet', score: 99 },
    { event: ['mail'] },
    { event: 'constructor' },
    { event: 'view', offer: '__proto__' },
  ])
    assert.equal((await send(payload)).statusCode, 400)
  const action = { event: 'verified' }
  assert.equal((await send(action, {}, '/api/contact/metrics?value=1')).statusCode, 400)
  assert.equal((await send(action, { host: 'saletesincere.fr' })).statusCode, 404)
  assert.equal((await send(action, { origin: 'https://elsewhere.example' })).statusCode, 403)
  assert.equal((await send(action, { origin: 'null' })).statusCode, 403)
  assert.equal((await send({ event: 'x'.repeat(200) })).statusCode, 413)
  assert.deepEqual(app.contactMetrics(), before)
  assert.equal((await send(action, { origin: 'null', 'sec-fetch-site': 'same-origin' })).statusCode, 204)
})

test('only an aggregate snapshot is logged at 100 views, never a request, address or failed payload', async (t) => {
  const entries = []
  const app = Fastify({ logger: { stream: { write: (msg) => entries.push(JSON.parse(msg)) } } })
  t.after(() => app.close())
  await app.register(rateLimit, { global: false })
  registerContactMetrics(app, { canAccess: () => true })
  const send = (payload) =>
    app.inject({
      method: 'POST',
      url: '/api/contact/metrics',
      payload,
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
    })
  await send({ event: 'mail', text: 'do not log' })
  const view = { event: 'view', offer: 'production' }
  for (let i = 1; i < 100; i++) await send(view)
  assert.equal(entries.length, 0)
  await send(view)
  assert.equal(entries.length, 1)
  assert.deepEqual(entries[0].contactMetrics, app.contactMetrics())
  assert.doesNotMatch(JSON.stringify(entries), /do not log|localhost:3000|127\.0\.0\.1|remoteAddress/)
})
