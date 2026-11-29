import { buildCarbonPage, carbonDevices } from '../services/carbon.js'
import { buildMonthlyCarbon } from '../services/carbon-monthly.js'

export function registerCarbonPage(app, { directory, now, pageLimiter }) {
  app.get('/carbone', {
    config: { rateLimit: pageLimiter },
    schema: {
      querystring: {
        type: 'object',
        properties: {
          jours: { type: 'string', enum: ['7', '30'], default: '7' },
          poste: { type: 'string', enum: carbonDevices.map(device => device.id), default: 'penthouse' }
        }
      }
    }
  }, async (request, reply) => {
    const { jours, poste } = request.query
    const currentTime = now()
    const [page, monthly] = await Promise.all([
      buildCarbonPage({ directory, days: Number(jours), selected: poste, now: currentTime }),
      buildMonthlyCarbon(directory, currentTime)
    ])
    return reply.header('Cache-Control', 'public, max-age=60').view('carbon.hbs', { ...page, monthly })
  })
}
