import { test } from 'node:test'
import assert from 'node:assert/strict'
import Fastify from 'fastify'
import {
  contactVerificationAvailable,
  registerContactVerification,
} from '../../server/services/contactVerification.js'

const host = 'staging.saletesincere.fr'
const email = 'reader@example.test'

function setup(t, overrides = {}) {
  const inbox = []
  let time = 0
  const app = Fastify()
  t.after(() => app.close())
  registerContactVerification(app, {
    canAccess: (request) => request.hostname === host,
    sendCode: async (message) => {
      inbox.push(message)
    },
    now: () => time,
    ...overrides,
  })
  const post = (path, payload, headers = {}, remoteAddress = '192.0.2.2') =>
    app.inject({
      method: 'POST',
      url: '/api/contact/' + path,
      remoteAddress,
      payload,
      headers: { host, origin: 'https://' + host, 'content-type': 'application/json', ...headers },
    })
  return {
    post,
    inbox,
    advance: (ms) => {
      time += ms
    },
    request: (address = email) => post('code', { email: address }),
    verify: (challenge, code) => post('verify', { challenge, code }),
  }
}

test('a contact challenge and its six-digit code verify exactly once without disclosing either contact detail', async (t) => {
  const { request, inbox, verify } = setup(t)
  const response = await request(' Reader@Example.Test ')
  assert.equal(response.statusCode, 200)
  assert.equal(response.headers['cache-control'], 'no-store')
  assert.deepEqual(Object.keys(response.json()), ['challenge'])
  const { challenge } = response.json()
  assert.match(challenge, /^[a-zA-Z0-9_-]{43}$/)
  assert.equal(inbox.length, 1)
  assert.equal(inbox[0].email, email)
  const { code } = inbox[0]
  assert.match(code, /^\d{6}$/)
  const results = await Promise.all([verify(challenge, code), verify(challenge, code)])
  assert.deepEqual(results.map((r) => r.statusCode).sort(), [200, 400])
  assert.deepEqual(results.find((r) => r.statusCode === 200).json(), { verified: true })
})

test('both endpoints reject off-site requests, non-JSON, extra data and invalid inputs before any delivery', async (t) => {
  const { post, inbox } = setup(t)
  for (const route of ['code', 'verify']) {
    assert.equal((await post(route, {}, { host: 'saletesincere.fr' })).statusCode, 404)
    for (const origin of ['', 'null', 'https://saletesincere.fr', 'http://' + host]) {
      assert.equal((await post(route, { email }, { origin })).statusCode, 403)
    }
    assert.equal((await post(route, { email }, { 'sec-fetch-site': 'cross-site' })).statusCode, 403)
    assert.equal((await post(route, '{}', { 'content-type': 'text/plain' })).statusCode, 415)
    const malformed = await post(route, '{"private":')
    assert.equal(malformed.statusCode, 400)
    assert.doesNotMatch(malformed.body, /private/)
    assert.equal((await post(route, 'x'.repeat(1025))).statusCode, 413)
  }
  for (const payload of [
    {},
    { email, story: 'private' },
    { email: 123 },
    { email: 'bad' },
    { email: 'bad..mail@example.test' },
    { email: 'a@b.c\r\nBcc: other@example.test' },
  ]) {
    const response = await post('code', payload)
    assert.equal(response.statusCode, 400)
    assert.equal(response.headers['cache-control'], 'no-store')
    assert.doesNotMatch(response.body, /private|@/)
  }
  assert.equal(inbox.length, 0)
  const { challenge } = (await post('code', { email })).json()
  const wrongTypes = [
    { challenge, code: 123456 },
    { challenge, code: inbox[0].code, draft: 'private' },
  ]
  for (const payload of wrongTypes) assert.equal((await post('verify', payload)).statusCode, 400)
})

test('five incorrect attempts or ten minutes invalidate a code, including at the boundary', async (t) => {
  const { request, inbox, verify, advance } = setup(t)
  const { challenge } = (await request()).json()
  const code = inbox[0].code
  const wrong = code === '000000' ? '000001' : '000000'
  for (let i = 0; i < 5; i++) assert.equal((await verify(challenge, wrong)).statusCode, 400)
  assert.equal((await verify(challenge, code)).statusCode, 400)
  const second = (await request('second@example.test')).json()
  const third = (await request('third@example.test')).json()
  advance(599_999)
  assert.equal((await verify(second.challenge, inbox[1].code)).statusCode, 200)
  advance(1)
  assert.equal((await verify(third.challenge, inbox[2].code)).statusCode, 400)
})

test('requests share cooldown and rolling address quota, and resending invalidates the first challenge', async (t) => {
  const { request, inbox, verify, advance, post } = setup(t)
  const results = await Promise.all([request(), request()])
  assert.deepEqual(results.map((r) => r.statusCode).sort(), [200, 429])
  const first = results.find((r) => r.statusCode === 200).json()
  advance(59_999)
  const blocked = await post('code', { email: email.toUpperCase() }, {}, '192.0.2.3')
  assert.equal(blocked.statusCode, 429)
  assert.equal(blocked.headers['retry-after'], '1')
  advance(1)
  const second = (await request()).json()
  assert.notEqual(first.challenge, second.challenge)
  assert.equal((await verify(first.challenge, inbox[0].code)).statusCode, 400)
  assert.equal((await verify(second.challenge, inbox[0].code)).statusCode, 400)
  assert.equal((await verify(second.challenge, inbox[1].code)).statusCode, 200)
  advance(60_000)
  assert.equal((await request()).statusCode, 200)
  advance(60_000)
  assert.equal((await request()).statusCode, 429)
  assert.equal(inbox.length, 3)
  advance(420_000)
  assert.equal((await request()).statusCode, 200)
})

test('the origin network quota applies across addresses despite arbitrary forwarding headers', async (t) => {
  const { request, post, inbox, advance } = setup(t)
  for (let i = 0; i < 20; i++) assert.equal((await request('user' + i + '@example.test')).statusCode, 200)
  assert.equal((await post('code', { email }, { 'x-forwarded-for': '192.0.2.3' })).statusCode, 429)
  assert.equal(inbox.length, 20)
  assert.equal((await post('code', { email }, {}, '192.0.2.3')).statusCode, 200)
  advance(600_000)
  assert.equal((await request()).statusCode, 200)
})

test('newsletter credentials and staging defaults cannot activate contact delivery', async (t) => {
  t.mock.property(process, 'env', {
    BREVO_API_KEY: 'newsletter-only',
    BREVO_BASEURL: 'http://newsletter.invalid',
    CONTACT_BREVO_SENDER_EMAIL: 'owner@example.test',
  })
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => assert.fail('Unexpected outbound call'))
  assert.equal(contactVerificationAvailable(), false)
  process.env.CONTACT_BREVO_API_KEY = 'staging-sandbox-only'
  assert.equal(contactVerificationAvailable(), false)
  const { request } = setup(t, { sendCode: undefined })
  assert.equal((await request()).statusCode, 503)
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('Brevo uses the dedicated sender and transactional endpoint and requires an accepted message ID', async (t) => {
  t.mock.property(process, 'env', {
    CONTACT_BREVO_API_KEY: 'fixture-only',
    CONTACT_BREVO_SENDER_EMAIL: 'owner@example.test',
    BREVO_BASEURL: 'http://newsletter.invalid',
  })
  let outcome = 201
  let delivery = { messageId: '<message@example.test>' }
  const outbound = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    outbound.push({ url, options })
    return Response.json(delivery, { status: outcome })
  })
  assert.equal(contactVerificationAvailable(), true)
  const { request, verify } = setup(t, { sendCode: undefined })
  const result = await request()
  assert.equal(result.statusCode, 200)
  const { url, options } = outbound[0]
  assert.equal(url, 'https://api.brevo.com/v3/smtp/email')
  assert.equal(options.method, 'POST')
  assert.equal(options.redirect, 'error')
  assert.ok(options.signal instanceof AbortSignal)
  assert.equal(options.headers['api-key'], 'fixture-only')
  const mail = JSON.parse(options.body)
  assert.equal(mail.sender.email, 'owner@example.test')
  assert.deepEqual(mail.to, [{ email }])
  const [code] = mail.textContent.match(/\b\d{6}\b/)
  assert.equal((await verify(result.json().challenge, code)).statusCode, 200)
  delivery = {}
  for (outcome of [201, 200, 400, 503]) {
    const failure = await request('test' + outcome + '@example.test')
    assert.equal(failure.statusCode, 503)
    assert.deepEqual(failure.json(), { error: 'unavailable' })
  }
})

test('a provider exception exposes no contact data and triggers no automatic retry', async (t) => {
  let calls = 0
  const { request } = setup(t, {
    sendCode: async ({ email, code }) => {
      calls++
      throw new Error(email + code)
    },
  })
  const failure = await request()
  assert.equal(failure.statusCode, 503)
  assert.deepEqual(failure.json(), { error: 'unavailable' })
  assert.equal((await request()).statusCode, 429)
  assert.equal(calls, 1)
})

test('a contact access predicate that denies the request cannot trigger a delivery', async (t) => {
  const { request, inbox } = setup(t, { canAccess: async () => false })
  assert.equal((await request()).statusCode, 404)
  assert.equal(inbox.length, 0)
})

test('the two POST routes accept the local origin and never log contact or parser details', async (t) => {
  const records = []
  const app = Fastify({ logger: { stream: { write: (record) => records.push(record) } } })
  t.after(() => app.close())
  let otp
  registerContactVerification(app, {
    canAccess: (request) => request.ip === '127.0.0.1',
    sendCode: async ({ code }) => {
      otp = code
    },
  })
  const post = (path, payload) =>
    app.inject({
      method: 'POST',
      url: '/api/contact/' + path,
      payload,
      headers: {
        host: '127.0.0.1:3000',
        origin: 'http://127.0.0.1:3000',
        'content-type': 'application/json',
      },
    })
  const { challenge } = (await post('code', { email })).json()
  assert.equal((await post('verify', { challenge, code: otp })).statusCode, 200)
  assert.equal((await post('code', '{"email":"sensitive@example.test"')).statusCode, 400)
  assert.equal(records.length, 0)
})
