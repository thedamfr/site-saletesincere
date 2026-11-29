import assert from 'node:assert/strict'
import { test } from 'node:test'
import { publishSnapshot } from '../../scripts/export-carbon-penthouse.mjs'

const now = new Date('2026-11-29T00:10:00Z')
const end = Date.parse('2026-11-29T00:00:00Z') / 1000

function prometheusResult(result) {
  return Response.json({ status: 'success', data: { resultType: 'matrix', result } })
}

test('the publisher writes only daily data to the dedicated ConfigMap', async () => {
  const requests = []
  const request = async (url, options) => {
    requests.push({ url, options })
    if (requests.length === 1) {
      return prometheusResult([
        { metric: { carbon_field: 'energy', internal: 'not-public' }, values: [[end, '1.5']] },
        { metric: { carbon_field: 'carbon' }, values: [[end, '0']] },
        { metric: { carbon_field: 'samples' }, values: [[end, '1440']] }
      ])
    }
    return Response.json({})
  }

  assert.equal(await publishSnapshot({ now, token: 'fixture-token', request }), 1)
  assert.equal(requests.length, 2)
  const query = new URL(requests[0].url)
  assert.equal(query.pathname, '/api/v1/query_range')
  assert.equal(query.searchParams.get('end'), String(end))
  assert.equal(query.searchParams.get('step'), '86400')
  assert.equal(requests[0].options.headers, undefined)

  const update = requests[1]
  assert.equal(new URL(update.url).pathname, '/api/v1/namespaces/site-saletesincere/configmaps/site-carbon-penthouse')
  assert.equal(update.options.method, 'PATCH')
  assert.equal(update.options.headers.authorization, 'Bearer fixture-token')
  assert.deepEqual(JSON.parse(update.options.body), {
    data: { 'penthouse.json': JSON.stringify({ days: [
      { day: '2026-11-28', energyKwh: 1.5, co2Grams: 0, coveredSeconds: 43200 }
    ] }) }
  })
})

test('the publisher retains the previous snapshot if Prometheus loses its data', async () => {
  let requests = 0
  const request = async () => {
    requests++
    return prometheusResult([])
  }
  await assert.rejects(publishSnapshot({ now, token: 'fixture-token', request }), /Previous snapshot retained/)
  assert.equal(requests, 1)
})

test('the publisher adds matching daily application and idle totals without service labels', async () => {
  let published
  const request = async (url, options) => {
    if (options.method === 'PATCH') {
      published = JSON.parse(JSON.parse(options.body).data['penthouse.json'])
      return Response.json({})
    }
    return prometheusResult([
      { metric: { carbon_field: 'carbon' }, values: [[end, '10'], [end - 86400, '3']] },
      { metric: { carbon_field: 'samples' }, values: [[end, '2880'], [end - 86400, '2880']] },
      { metric: { carbon_field: 'app_colossus', namespace: 'private-app' }, values: [[end, '2'], [end - 86400, '4']] },
      { metric: { carbon_field: 'app_studio' }, values: [[end, '0']] },
      { metric: { carbon_field: 'idle' }, values: [[end, '6'], [end - 86400, '1']] }
    ])
  }

  assert.equal(await publishSnapshot({ now, token: 'fixture-token', request }), 2)
  assert.deepEqual(published, { days: [
    { day: '2026-11-28', energyKwh: null, co2Grams: 10, coveredSeconds: 86400,
      attribution: { apps: { colossus: 2, studio: 0 }, idleGrams: 6 } },
    { day: '2026-11-27', energyKwh: null, co2Grams: 3, coveredSeconds: 86400 }
  ] })
})

test('the publisher moves only the measured Codex share out of shared infrastructure', async () => {
  const previous = end - 86400
  const older = previous - 86400
  let published
  const request = async (url, options) => {
    if (options.method === 'PATCH') {
      published = JSON.parse(JSON.parse(options.body).data['penthouse.json'])
      return Response.json({})
    }
    const query = new URL(url).searchParams.get('query')
    assert.match(query, /penthouse_codex_cpu_seconds_total\{job="penthouse-codex"\}/)
    assert.match(query, /count_over_time\(penthouse_codex_cpu_seconds_total/)
    return prometheusResult([
      { metric: { carbon_field: 'carbon' }, values: [[end, '10'], [previous, '10'], [older, '10']] },
      { metric: { carbon_field: 'samples' }, values: [[end, '2880'], [previous, '2880'], [older, '2880']] },
      { metric: { carbon_field: 'app_colossus' }, values: [[end, '2'], [previous, '2'], [older, '2']] },
      { metric: { carbon_field: 'app_codex', internal: 'private-process' }, values: [[end, '1'], [previous, '0'], [older, '5']] },
      { metric: { carbon_field: 'codex_samples' }, values: [[end, '120'], [previous, '10'], [older, '10']] },
      { metric: { carbon_field: 'idle' }, values: [[end, '6'], [previous, '6'], [older, '6']] }
    ])
  }

  await publishSnapshot({ now, token: 'fixture-token', request })
  assert.deepEqual(published.days.map(day => [day.co2Grams, day.attribution]), [
    [10, { apps: { colossus: 2, codex: 1 }, idleGrams: 6, codexCoveredSeconds: 3600 }],
    [10, { apps: { colossus: 2, codex: 0 }, idleGrams: 6, codexCoveredSeconds: 300 }],
    [10, { apps: { colossus: 2 }, idleGrams: 6 }]
  ])
})

test('the publisher fails if Kubernetes refuses the update', async () => {
  const request = async (url, options) => options.method === 'PATCH'
    ? new Response(null, { status: 403 })
    : prometheusResult([{ metric: { carbon_field: 'energy' }, values: [[end, '1.5']] }])
  await assert.rejects(publishSnapshot({ now, token: 'fixture-token', request }), /Kubernetes refused the update \(403\)/)
})
