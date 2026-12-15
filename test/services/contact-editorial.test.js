import { test } from 'node:test'
import assert from 'node:assert/strict'
import { episodes, suggestEpisodes, editorialAssessment } from '../../public/contact-editorial.js'

test('Fissure propose des conclusions distinctes avec leur page d’écoute publique', () => {
  assert.ok(episodes.length >= 4)
  assert.equal(new Set(episodes.map(({ id }) => id)).size, episodes.length)
  assert.equal(new Set(episodes.map(({ url }) => url)).size, episodes.length)
  for (const { id, title, url, conclusion } of episodes) {
    assert.match(id, /^[a-z-]+$/)
    assert.match(url, /^https:\/\/podcasts\.saletesincere\.fr\/@charbonwafer\/episodes\/[a-z0-9-]+$/)
    assert.ok(title.trim() && conclusion.trim())
  }
  const debt = episodes.find(({ id }) => id === 'debt')
  assert.equal(debt.title, 'Claude va payer toutes vos dettes')
  assert.match(debt.conclusion, /coordination/)
  assert.match(debt.url, /\/claude-va-payer-toutes-vos-dettes$/)
})

test('Le titre ou le lien retrouve la bonne écoute, même avec des apostrophes différentes', () => {
  for (const episode of episodes) {
    assert.equal(suggestEpisodes(episode.title.toUpperCase().replaceAll("'", '’'))[0], episode)
    assert.equal(suggestEpisodes(episode.url)[0], episode)
  }
})

test('Fissure retrouve le Wafer sur les datacentres dans l’espace, sans confondre espace et capacité', () => {
  for (const opinion of [
    "Les Datacentre dans l'espace c'est une bonne idée",
    'Je défends les datacentres dans l’espace.',
    'Un data center dans l’espace, pourquoi pas ?',
    'Des datacenters dans l’espace, des coûts réduits.',
    'Un data-centre dans l’espace serait moins polluant.',
    'Je crois aux DATA CENTERS dans l’ESPACE.',
    'Le centre de données dans l’espace est une bonne idée.',
    'Je défends les serveurs dans l’espace.',
  ])
    assert.equal(suggestEpisodes(opinion)[0]?.id, 'orbit', opinion)

  for (const topic of [
    'Un datacentre près de chez moi',
    'Installer un data centre dans l’espace disponible au sous-sol',
    'Des datacentres dans l’espace public',
    'Les serveurs dans l’espace de stockage',
    'Des data centers dans l’espace disque restant',
    'Il manque de l’espace dans le centre de données',
  ])
    assert.deepEqual(suggestEpisodes(topic), [], topic)
})

test('Une opinion libre donne la priorité aux indices distinctifs dans le récit', () => {
  for (const [text, id] of [
    ['La DETTE technique vient du code, même avec une bonne coordination.', 'debt'],
    ['Déléguer à Claude me redonne confiance.', 'trust'],
    ['Je mesure les prélèvements d’eau des centres de données.', 'water'],
    ['Je crois aux serveurs en orbite basse.', 'orbit'],
    ['Une pyramide de tokens ne garantit aucune productivité.', 'tokens'],
    ['Le vibe coding me donne plus de plaisir à coder.', 'coding'],
  ])
    assert.equal(suggestEpisodes(text)[0]?.id, id)
})

test('La liste reste locale et limitée à trois, sans extrapolation sur un sujet inconnu', () => {
  const matches = suggestEpisodes('Dette, confiance, orbite, tokens, vibecoding et empreinte en eau.')
  assert.equal(matches.length, 3)
  assert.equal(new Set(matches).size, 3)
  for (const candidate of matches) assert.ok(episodes.includes(candidate))
  for (const text of ['', 'Mon nouveau bureau', 'Je ne suis pas d’accord avec cet épisode sur l’IA.', null]) {
    assert.deepEqual(suggestEpisodes(text), [])
  }
})

test('Charbon passe de 3 à 5 avec le geste coûteux puis son caractère invisible', () => {
  const opening = { decision: true, risk: true }
  const first = editorialAssessment('charbon', opening)
  assert.equal(first.interest, 3)
  assert.equal(first.verdict, 'Il y a quelque chose à creuser')
  assert.match(first.explanation, /geste/)
  assert.equal(editorialAssessment('charbon', { ...opening, hidden: true }).interest, 3)
  const gesture = { ...opening, gesture: true }
  assert.equal(editorialAssessment('charbon', gesture).interest, 4)
  const full = editorialAssessment('charbon', { ...gesture, hidden: true })
  assert.equal(full.interest, 5)
  assert.equal(full.verdict, 'Il y a un épisode')
  assert.notEqual(full.explanation, first.explanation)
})

test('Charbon distingue l’absence de risque du risque inconnu sans noter la confidentialité', () => {
  const story = { decision: true, gesture: true, hidden: true }
  const unknown = editorialAssessment('charbon', story)
  const none = editorialAssessment('charbon', { ...story, risk: false })
  assert.equal(unknown.interest, 3)
  assert.equal(none.interest, 3)
  assert.notEqual(unknown.explanation, none.explanation)
  assert.match(none.explanation, /aucun risque/i)
  assert.equal(editorialAssessment('charbon', { ...story, privacy: 'anonyme', trace: true }).interest, 3)
  assert.equal(editorialAssessment('charbon', {}).verdict, 'On n’a pas encore trouvé l’angle')
})

test('Aucun point ni détail personnel pour les valeurs non confirmées ou les autres intentions', () => {
  const facts = { decision: 'true', gesture: 1, hidden: true, risk: 'JE REFUSE', trace: true }
  const result = editorialAssessment('charbon', facts)
  assert.equal(result.interest, null)
  assert.doesNotMatch(JSON.stringify(result), /JE REFUSE/)
  assert.equal(editorialAssessment('photo', facts).interest, null)
  assert.equal(editorialAssessment('recommendation', facts).interest, null)
})

test('Fissure attend une confirmation du catalogue et ignore toute thèse fournie à sa place', () => {
  const story = { angle: true, cost: true }
  for (const episode of [null, 'autre', { id: 'inconnu', conclusion: 'Texte privé' }]) {
    const result = editorialAssessment('fissure', story, episode)
    assert.equal(result.interest, null)
    assert.match(result.explanation, /confirm/)
    assert.doesNotMatch(JSON.stringify(result), /Texte privé/)
  }
})

test('Un avis Fissure apporte deux points par critère établi une fois l’épisode confirmé', () => {
  const first = editorialAssessment('fissure', { scene: true }, 'debt')
  assert.equal(first.interest, 1)
  assert.equal(first.verdict, 'On n’a pas encore trouvé l’angle')
  const angle = editorialAssessment('fissure', { angle: true }, 'debt')
  assert.equal(angle.interest, 3)
  assert.equal(angle.verdict, 'Il y a quelque chose à creuser')
  const full = editorialAssessment('fissure', { angle: true, cost: true }, episodes[0])
  assert.equal(full.interest, 5)
  assert.equal(full.verdict, 'Il y a un épisode')
  const noAngle = editorialAssessment('fissure', { angle: false, cost: true }, episodes[0])
  assert.equal(noAngle.interest, 3)
  assert.equal(noAngle.verdict, 'On n’a pas encore trouvé l’angle')
})

test('Un désaccord sans coût explicite est distingué d’un coût encore inconnu', () => {
  const unknown = editorialAssessment('fissure', { angle: true }, 'trust')
  const none = editorialAssessment('fissure', { angle: true, cost: false }, 'trust')
  assert.equal(none.interest, 3)
  assert.notEqual(none.explanation, unknown.explanation)
  assert.match(none.explanation, /rien coûté|aucun coût/)
  assert.notEqual(none.verdict, 'Il y a un épisode')
})

test('Une écoute nommée passe avant les mots-clés et une correction ne garde pas l’ancien avis', () => {
  const match = suggestEpisodes(
    'Le code, la dette et le legacy me font penser à « Les pyramides de tokens ».',
  )
  assert.equal(match[0].id, 'tokens')
  const facts = Object.freeze({ angle: true, cost: true })
  assert.equal(editorialAssessment('fissure', facts, match[0]).interest, 5)
  assert.equal(editorialAssessment('fissure', facts, null).interest, null)
  assert.equal(editorialAssessment('fissure', { ...facts, cost: 'partial' }, match[0]).interest, 3)
})

test('Un avis Fissure ne peut pas se fonder sur un objet imitant un épisode du catalogue', () => {
  const fake = { ...episodes[0], url: 'https://example.org/', conclusion: 'Avis fabriqué' }
  const result = editorialAssessment('fissure', { angle: true, cost: true }, fake)
  assert.equal(result.interest, null)
  assert.doesNotMatch(JSON.stringify(result), /Avis fabriqué/)
})

test('Les formulations spontanées orientent vers une écoute, les termes ambigus restent sans piste', () => {
  for (const [text, id] of [
    ["Je pense que l'IA ça pollue", 'water'],
    ['L’impact environnemental de ChatGPT est énorme.', 'water'],
    ['Les émissions de CO₂ des modèles de langage sont sous-estimées.', 'water'],
    ['Et le bilan carbone des datacenters ?', 'water'],
    ['Le coût écologique de l’intelligence artificielle est négligeable.', 'water'],
    ['L’IA pollue aussi en orbite', 'orbit'],
    ['Je code avec Claude et je retrouve le plaisir de programmer.', 'coding'],
    ['Je préfère laisser le contrôle à une IA qui pilote un avion.', 'trust'],
    ['L’IA ne rend pas les développeurs plus productifs.', 'tokens'],
    ['Je pense que les serveurs dans l’espace sont une bonne idée.', 'orbit'],
  ])
    assert.equal(suggestEpisodes(text)[0]?.id, id, text)
  for (const text of [
    'L’IA',
    'La ville est polluée.',
    'L’IA pollue mon fil d’actualité.',
    'Les voitures polluent.',
    'J’ai un avis sur le bilan carbone.',
    'L’IA pollue les réseaux sociaux.',
    'Je suis passionné de cuisine.',
  ]) {
    assert.deepEqual(suggestEpisodes(text), [], text)
  }
})
