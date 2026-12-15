import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chooseNext } from '../../public/contact-qualification.js'
const intro = { key: 'intro', text: 'On prépare un événement.' }
const topics = ['team', 'usage', 'timing', 'budget', 'decision', 'repeat']
const questions = topics.map((key) => ({ key }))
const photo = (values) => ({
  questions,
  facts: Object.fromEntries(Object.keys(values).map((key) => [key, 'Texte remplaçable'])),
  score: { rows: topics.map((key) => ({ points: values[key] ?? null })) },
})
const reply = (key, text = 'Une précision.') => ({ key, text })

test('Un message complet suffit. Une réponse anticipée retire le sujet.', () => {
  const full = photo(Object.fromEntries(topics.map((key) => [key, 0])))
  assert.equal(chooseNext([intro], full).reason, 'complete')
  assert.equal(chooseNext([intro], photo({ team: 20, budget: null })).next.key, 'usage')
  const known = chooseNext([intro], { questions, facts: { team: false, usage: 0 } })
  assert.equal(known.next.key, 'timing')
})

test('Six précisions photo, un accord après trois, aucune répétition et fin sans nouvelle demande', () => {
  const turns = [intro]
  const values = {}
  let previous
  for (const [i, key] of topics.entries()) {
    const result = photo(values)
    const choice = chooseNext(turns, result, { previous, extended: i > 3 })
    assert.equal(choice.count, i)
    assert.equal(choice.needsConsent, i === 3)
    if (i === 3) {
      assert.equal(choice.next, null)
      assert.equal(choice.reason, 'consent')
      assert.equal(chooseNext(turns, result, { previous, extended: 'non' }).next, null)
    }
    const asked = i === 3 ? chooseNext(turns, result, { previous, extended: true }) : choice
    assert.equal(asked.next.key, key)
    assert.equal(asked.reason, 'ask')
    previous = result
    turns.push(reply(key))
    values[key] = i % 2 ? 0 : 10
  }
  const done = chooseNext(turns, photo(values), { previous, extended: true })
  assert.equal(done.next, null)
  assert.equal(done.needsConsent, false)
  assert.equal(done.count, 6)
  assert.equal(done.reason, 'complete')
})

test('Ni plafond caché ni répétition des clés. Les sujets hors contexte sont écartés.', () => {
  const list = [...questions, { key: 'hidden', relevant: false }, { key: 'last' }, { key: 'last' }]
  const turns = [intro, ...topics.map((k) => reply(k))]
  const choice = chooseNext(turns, { questions: list, facts: { repeat: 0 } }, { extended: true })
  assert.equal(choice.next.key, 'last')
  assert.equal(choice.missing.length, 1)
  assert.equal(
    chooseNext([...turns, reply('last')], { questions: list, facts: {} }, { extended: true }).next,
    null,
  )
})

test('Passer ou terminer interrompt immédiatement, y compris au seuil de consentement', () => {
  const turns = [intro, reply('team'), reply('usage'), reply('timing')]
  const result = photo({ team: 20, usage: 20, timing: 10 })
  for (const choice of [
    chooseNext(turns, result, { finish: true }),
    chooseNext([...turns, { key: 'budget', skip: true }], result, { extended: true }),
    chooseNext([...turns, { key: 'budget', stop: true }], result, { extended: true }),
    chooseNext([intro, reply('team', 'Stop !')], result),
  ]) {
    assert.equal(choice.next, null)
    assert.equal(choice.needsConsent, false)
    assert.equal(choice.reason, 'stopped')
  }
})

test('Un refus, une inconnue et une réponse vide de faits sont trois sorties distinctes', () => {
  for (const [turn, reason] of [
    [reply('budget', 'Je préfère ne pas répondre.'), 'refused'],
    [reply('budget', 'Le montant est confidentiel.'), 'refused'],
    [reply('budget', 'Je ne sais pas encore.'), 'unknown'],
    [reply('budget', 'Aucune idée.'), 'unknown'],
    [{ ...reply('budget'), unknown: true }, 'unknown'],
    [{ ...reply('budget'), refused: true }, 'refused'],
    [reply('budget', 'Ça dépend.'), 'stalled'],
  ]) {
    const choice = chooseNext([intro, turn], photo({ budget: null }), { previous: photo({}) })
    assert.equal(choice.reason, reason)
    assert.equal(choice.next, null)
  }
})

test('Un fait nouveau sur un autre sujet permet de continuer. Une répétition suffit à conclure.', () => {
  const turns = [intro, reply('team', 'Je ne sais pas, mais les images iront à la presse.')]
  const result = photo({ team: null, usage: 20 })
  assert.equal(chooseNext(turns, result, { previous: photo({}) }).next.key, 'timing')
  assert.equal(
    chooseNext([intro, reply('team', 'La presse.')], result, { previous: photo({ usage: 20 }) }).reason,
    'stalled',
  )
  assert.equal(chooseNext([intro, reply('team')], { questions, facts: {} }).reason, 'stalled')
  assert.equal(
    chooseNext(
      [intro, reply('team')],
      { questions, facts: { usage: 1 } },
      { previous: { questions, facts: {} } },
    ).next.key,
    'timing',
  )
})

test('Un changement de score éditorial partiel compte, les libellés de l’interface sont sans effet', () => {
  const questions = ['decision', 'gesture', 'risk'].map((key) => ({ key }))
  const result = {
    questions,
    facts: { decision: 'choix', gesture: 'texte' },
    points: [1, 1, 0],
    verdict: 'Il y a un épisode',
  }
  const turns = [intro, reply('gesture')]
  assert.equal(chooseNext(turns, result, { previous: { ...result, points: [1, 0, 0] } }).next.key, 'risk')
  assert.equal(chooseNext(turns, result, { previous: { ...result, points: [1, 1, 0] } }).reason, 'stalled')
})

test('Fissure finit après le désaccord et le coût abordés, même sans scène supplémentaire', () => {
  const questions = ['angle', 'cost', 'scene'].map((key) => ({ key }))
  for (const points of [
    [1, 2, 2],
    [1, 2, 0],
  ]) {
    const result = { questions, facts: { angle: 'a', cost: 'b' }, points }
    assert.equal(chooseNext([intro], result).reason, 'complete')
  }
})

test('Une question en cours reste affichée pendant une correction sans franchir la limite de consentement', () => {
  const turns = [intro, reply('team')]
  const result = photo({ team: null })
  assert.equal(chooseNext(turns, result, { activeKey: 'timing' }).next.key, 'timing')
  assert.equal(chooseNext(turns, result, { activeKey: 'team' }).next, null)
  assert.equal(chooseNext(turns, result, { activeKey: 'timing', finish: true }).next, null)
  assert.equal(
    chooseNext([...turns, reply('usage'), reply('timing')], result, { activeKey: 'budget' }).needsConsent,
    true,
  )
})

test('Une récurrence sans effet sur la priorité ne justifie pas une nouvelle relance', () => {
  const values = { team: 20, usage: 20, timing: 10, budget: 20, decision: 20 }
  const result = photo(values)
  Object.assign(result.score, { min: 90, max: 100 })
  assert.equal(chooseNext([intro], result).reason, 'complete')
  Object.assign(result.score, { min: 75, max: 85 })
  assert.equal(chooseNext([intro], result).next.key, 'repeat')
  assert.equal(chooseNext([intro], { ...result, sufficient: true }).reason, 'complete')
})

test('Un troisième tour riche permet de proposer la suite, un troisième sans information arrête', () => {
  const turns = [intro, reply('team'), reply('usage'), reply('timing')]
  const previous = photo({ team: 20, usage: 20 })
  const rich = photo({ team: 20, usage: 20, timing: 10, budget: 20 })
  const stalled = photo({ team: 20, usage: 20, timing: null })
  assert.equal(chooseNext(turns, rich, { previous }).needsConsent, true)
  assert.equal(chooseNext(turns, rich, { previous, extended: true }).next.key, 'decision')
  assert.equal(chooseNext(turns, stalled, { previous }).reason, 'stalled')
  assert.equal(chooseNext(turns, stalled, { previous, extended: true }).next, null)
})

test('Une réponse de refus explicite l’emporte sur le reste de la phrase', () => {
  for (const text of [
    'Je ne souhaite pas donner de budget, mais la presse sera là.',
    'Je préfère garder ça pour moi.',
    'Je refuse de répondre.',
  ]) {
    assert.equal(
      chooseNext([intro, reply('budget', text)], photo({ usage: 20 }), { previous: photo({}) }).reason,
      'refused',
    )
  }
})
