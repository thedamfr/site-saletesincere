import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'

const minute = 60_000
const lifetime = 10 * minute
const maxEntries = 4096

function normalizeEmail(value) {
  if (typeof value !== 'string' || /[\r\n]/.test(value)) return null
  const email = value.trim().toLowerCase()
  const [local, domain, extra] = email.split('@')
  if (!domain || extra !== undefined || email.length > 254 || local.length > 64) return null
  if (!/^[\w!#$%&'*+/=?^_`{|}~-]+(?:\.[\w!#$%&'*+/=?^_`{|}~-]+)*$/.test(local)) return null
  return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain) ? email : null
}

function configuredSender() {
  const apiKey = process.env.CONTACT_BREVO_API_KEY?.trim()
  const sender = normalizeEmail(process.env.CONTACT_BREVO_SENDER_EMAIL)
  if (!sender || !apiKey || apiKey === 'staging-sandbox-only') return null

  return async ({ email, code }) => {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(8_000),
      headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { email: sender, name: 'Saleté Sincère' },
        to: [{ email }],
        subject: 'Ton code de vérification Saleté Sincère',
        textContent: `Ton code de vérification est ${code}. Il est valable 10 minutes pour continuer ton échange sur Saleté Sincère. Si tu n’as rien demandé, ignore ce message.`,
      }),
    })
    const result = await response.json()
    if (response.status !== 201 || typeof result?.messageId !== 'string' || !result.messageId.trim()) {
      throw new Error('Unconfirmed contact email')
    }
  }
}

export function contactVerificationAvailable() {
  return Boolean(configuredSender())
}

function fail(reply, status, error) {
  return reply.code(status).send({ error })
}

function requestsWithinWindow(record, time) {
  return record?.times.filter((stamp) => stamp > time - lifetime) ?? []
}

export function registerContactVerification(
  app,
  { canAccess, sendCode = configuredSender(), now = Date.now } = {},
) {
  const key = randomBytes(32)
  const digest = (value) => createHmac('sha256', key).update(value).digest()
  const challenges = new Map()
  const addresses = new Map()
  const networks = new Map()
  const sweep = setInterval(() => {
    const time = now()
    for (const map of [challenges, addresses, networks]) {
      for (const [id, entry] of map) {
        if (entry.expiresAt <= time) map.delete(id)
        else if (entry.times) entry.times = requestsWithinWindow(entry, time)
      }
    }
  }, minute).unref()
  app.addHook('onClose', async () => {
    clearInterval(sweep)
    challenges.clear()
    addresses.clear()
    networks.clear()
  })
  const options = {
    logLevel: 'silent',
    bodyLimit: 1024,
    async onRequest(request, reply) {
      reply.header('Cache-Control', 'no-store')
      if ((await canAccess?.(request)) !== true) return fail(reply, 404, 'not_found')
      // TLS terminates before Fastify on staging. Only local development uses HTTP.
      const local = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(request.host)
      const origin = (local ? request.protocol : 'https') + '://' + request.host
      const site = request.headers['sec-fetch-site']
      if (request.headers.origin !== origin || (site && site !== 'same-origin')) {
        return fail(reply, 403, 'invalid_origin')
      }
      if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] || '')) {
        return fail(reply, 415, 'invalid_request')
      }
    },
    errorHandler(error, request, reply) {
      // Parser exceptions may contain the original body. Keep them out of the global logger.
      return fail(reply, error.statusCode === 413 ? 413 : 400, 'invalid_request')
    },
  }

  app.post('/api/contact/code', options, async (request, reply) => {
    const email = normalizeEmail(request.body?.email)
    if (!email || Object.keys(request.body).length !== 1) return fail(reply, 400, 'invalid_request')
    if (!sendCode) return fail(reply, 503, 'unavailable')
    const time = now()
    const address = digest('email:' + email).toString('hex')
    const network = digest('ip:' + request.ip).toString('hex')
    const previous = addresses.get(address)
    const emails = requestsWithinWindow(previous, time)
    const sends = requestsWithinWindow(networks.get(network), time)
    const retryAt = Math.max(
      emails.length ? emails.at(-1) + minute : 0,
      emails.length >= 3 ? emails[0] + lifetime : 0,
      sends.length >= 20 ? sends[0] + lifetime : 0,
      (!previous && addresses.size >= maxEntries) || (!networks.has(network) && networks.size >= maxEntries)
        ? time + minute
        : 0,
    )
    if (retryAt > time) {
      reply.header('Retry-After', Math.ceil((retryAt - time) / 1000))
      return fail(reply, 429, 'rate_limited')
    }

    // Reserve both quotas and retire the previous challenge before awaiting delivery.
    const challenge = randomBytes(32).toString('base64url')
    const expiresAt = time + lifetime
    const old = challenges.get(previous?.challenge)
    if (old) challenges.delete(previous.challenge)
    addresses.set(address, { times: [...emails, time], expiresAt, challenge })
    networks.set(network, { times: [...sends, time], expiresAt })
    let code
    do {
      code = String(randomInt(1_000_000)).padStart(6, '0')
    } while (old && timingSafeEqual(old.proof, digest(previous.challenge + code)))
    try {
      await sendCode({ email, code })
    } catch {
      return fail(reply, 503, 'unavailable')
    }
    if (addresses.get(address)?.challenge !== challenge || now() >= expiresAt)
      return fail(reply, 503, 'unavailable')
    challenges.set(challenge, { proof: digest(challenge + code), expiresAt, attempts: 5 })
    return { challenge }
  })

  app.post('/api/contact/verify', options, async (request, reply) => {
    const { challenge, code } = request.body || {}
    if (
      typeof challenge !== 'string' ||
      !/^[\w-]{43}$/.test(challenge) ||
      typeof code !== 'string' ||
      !/^\d{6}$/.test(code) ||
      Object.keys(request.body).length !== 2
    ) {
      return fail(reply, 400, 'invalid_code')
    }
    const entry = challenges.get(challenge)
    if (!entry || entry.expiresAt <= now()) return fail(reply, 400, 'invalid_code')
    if (!timingSafeEqual(entry.proof, digest(challenge + code))) {
      if (--entry.attempts === 0) challenges.delete(challenge)
      return fail(reply, 400, 'invalid_code')
    }
    challenges.delete(challenge)
    return { verified: true }
  })
}
