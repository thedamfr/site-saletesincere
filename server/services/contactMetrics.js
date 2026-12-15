// Only bounded counters live in this process. No event history or public read API.
export function registerContactMetrics(app, { canAccess }) {
  const offers = {
    projet: { views: 0, opens: 0 },
    photographie: { views: 0, opens: 0 },
    production: { views: 0, opens: 0 },
  }
  const actions = { continue: 0, verified: 0, abandon: 0, mail: 0 }

  app.decorate('contactMetrics', () => ({
    offers: Object.fromEntries(
      Object.entries(offers).map(([name, { views, opens }]) => [
        name,
        { views, opens, ctr: views ? opens / views : null },
      ]),
    ),
    actions: { ...actions },
  }))

  app.post(
    '/api/contact/metrics',
    {
      logLevel: 'silent',
      bodyLimit: 96,
      errorHandler(error, request, reply) {
        return reply.code([413, 429].includes(error.statusCode) ? error.statusCode : 400).send()
      },
      config: { rateLimit: { max: 600, timeWindow: 60000, keyGenerator: () => 'contact-metrics' } },
      async onRequest(request, reply) {
        if (!(await canAccess(request))) return reply.callNotFound()
        const { origin, 'sec-fetch-site': site } = request.headers
        // no-referrer may suppress the Origin header for same-origin requests.
        const local = ['localhost', '127.0.0.1', '[::1]'].includes(request.hostname)
        const sameOrigin =
          origin === 'https://' + request.host ||
          (local && origin === 'http://' + request.host) ||
          ((!origin || origin === 'null') && site === 'same-origin')
        if (!sameOrigin || (site && site !== 'same-origin')) return reply.code(403).send()
        if (request.url.includes('?')) return reply.code(400).send()
        if (!/^application\/json(?:;|$)/i.test(request.headers['content-type'] || ''))
          return reply.code(415).send()
      },
    },
    async (request, reply) => {
      const body = request.body
      if (!body || typeof body !== 'object' || Array.isArray(body)) return reply.code(400).send()
      const { offer, event } = body
      const fields = Object.keys(body).length
      if (
        fields === 2 &&
        typeof offer === 'string' &&
        Object.hasOwn(offers, offer) &&
        (event === 'view' || event === 'open')
      ) {
        offers[offer][event === 'view' ? 'views' : 'opens']++
        const views = Object.values(offers).reduce((sum, item) => sum + item.views, 0)
        if (event === 'view' && views % 100 === 0)
          app.log.info({ contactMetrics: app.contactMetrics() }, 'Contact metrics')
      } else if (fields === 1 && typeof event === 'string' && Object.hasOwn(actions, event)) {
        actions[event]++
      } else return reply.code(400).send()
      return reply.code(204).send()
    },
  )
}
