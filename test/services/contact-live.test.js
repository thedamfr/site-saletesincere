import { test } from 'node:test'
import assert from 'node:assert/strict'
import { episodes } from '../../public/contact-editorial.js'
import { interview, proposal, mailto } from '../../public/contact-qualification.js'
const intro = (text) => ({ key: 'intro', text })

test('Un vrai récit, une relance au milieu puis un brouillon sans jugement', () => {
  const turns = [
    intro(
      'J’ai bloqué la diffusion. Deux nuits au montage, toute l’équipe est restée. Si j’en parle je risque de perdre mon seul client.',
    ),
  ]
  const first = interview('charbon', turns)
  assert.equal(first.interest, 3)
  assert.equal(first.next.key, 'gesture')
  turns.push({ key: 'gesture', text: 'J’ai repris chaque raccord son à la main. Personne ne l’a entendu.' })
  const last = interview('charbon', turns)
  assert.equal(last.interest, 5)
  assert.equal(last.next, null)
  const body = proposal({ path: 'charbon', turns, privacy: 2 })
  assert.match(body, /voix.*maquillée/)
  assert.doesNotMatch(body, /\/5|intérêt|validation|##/)
  const link = new URL(mailto('Projet\nbcc=x', 'Test + 100 € &bcc=non\nC#'))
  assert.equal(link.pathname, 'damien@saletesincere.fr')
  assert.equal(link.searchParams.size, 2)
  assert.equal(link.searchParams.get('body'), 'Test + 100 € &bcc=non\r\nC#')
})
test('Le budget inconnu reste inconnu. Après trois réponses riches le visiteur décide de poursuivre.', () => {
  const turns = [
    intro(
      'Je suis au marketing dans une boîte tech. Conférence tech à Lille pour 500 personnes. Les photos sont indispensables. Budget pas encore voté.',
    ),
  ]
  for (const [key, text] of [
    ['team', 'Deux scènes en parallèle.'],
    ['usage', 'Pour la presse.'],
    ['timing', 'Le soir même.'],
  ]) {
    assert.equal(interview('photo', turns).next.key, key)
    turns.push({ key, text })
  }
  assert.equal(interview('photo', turns).needsConsent, true)
  const result = interview('photo', turns, { extended: true })
  assert.equal(result.next.key, 'repeat')
  assert.equal(result.score.rows[3].points, null)
  assert.equal(result.score.min, 45)
  assert.equal(result.score.max, 95)
  assert.equal(interview('photo', [intro('Une salle. 1999 € HT pour le reportage.')]).score.rows[3].points, 0)
})
test('Les observations du modèle enrichissent les faits et la question ne peut rouvrir un sujet', () => {
  const turns = [
    {
      ...intro('Je suis projectionniste depuis longtemps.'),
      analysis: {
        next: 'gesture',
        question: 'Quelle intervention a sauvé la projection ?',
        facts: { decision: 'yes' },
      },
    },
  ]
  assert.equal(interview('charbon', turns).next.text, turns[0].analysis.question)
  turns.push({
    key: 'gesture',
    text: 'La copie a été sauvée.',
    analysis: { next: 'decision', question: 'Et alors ?', facts: { gesture: 'yes', hidden: 'yes' } },
  })
  assert.equal(interview('charbon', turns).next.key, 'risk')
  assert.equal(interview('charbon', turns).interest, 3)
})
test('Le projet de contenu distingue achat établi, partiel et hors périmètre', () => {
  const title = 'Un article technique pour les développeurs, chaque mois.'
  assert.equal(interview('contenu', [intro(title + ' Nous avons déjà acheté des articles.')]).verdict, 'A')
  assert.equal(interview('contenu', [intro(title)]).verdict, 'B')
  assert.equal(interview('contenu', [intro('Un billet gratuit sans budget.')]).verdict, 'C')
  assert.equal(interview('production', [intro('Un podcast')]).score, undefined)
})

test('Le budget annoncé comme inconnu et la date refusée ne sont pas reposés', () => {
  const result = interview('photo', [
    intro(
      'Une conférence, une seule salle, photos pour les sponsors. Je ne veux pas donner de date. Budget encore inconnu.',
    ),
  ])
  assert.equal(result.score.rows[3].points, null)
  assert.ok(result.missing.every((q) => !['timing', 'budget'].includes(q.key)))
})
test('Si la personne ne signale aucun risque, le suggérer une seconde fois ne sert à rien', () => {
  const result = interview('charbon', [intro('J’ai annulé la répétition. Je ne risque rien.')])
  assert.ok(!result.missing.find((t) => t.key === 'risk'))
  assert.ok(result.interest < 5)
})

test('Une conviction au coût partiellement compris ne devient pas une prise de position gratuite', () => {
  const partial = {
    ...intro('Je ne suis pas d’accord avec la conclusion de cette émission.'),
    analysis: { facts: { angle: 'yes', cost: 'partial' } },
  }
  const result = interview('fissure', [partial], { episode: { id: 'debt' } })
  assert.equal(result.next.key, 'cost')
  assert.notEqual(result.facts.cost, false)
})

test('Charbon situe une panne vécue sans inventer de décision ni de risque de témoigner', () => {
  const opening = intro(
    'Je faisais le support. La prod a sauté, plus de caisses. Seul le directeur avait les droits pour redémarrer.',
  )
  const pressure =
    'On a demandé à ce que je lui explique ce qui se passait, devant tout le monde dans le magasin.'
  for (const turns of [
    [intro(opening.text + ' ' + pressure)],
    [opening, { key: 'decision', text: pressure }],
  ]) {
    const result = interview('charbon', turns)
    assert.equal(result.interest, 3)
    assert.equal(result.verdict, 'Il y a quelque chose à creuser')
    assert.match(result.explanation, /main|agir|droit/)
    assert.equal(result.facts.risk, undefined)
    assert.equal(result.facts.decision, undefined)
    assert.equal(result.facts.gesture, undefined)
    assert.equal(result.next.key, 'response')
    assert.match(result.next.text, /répondu.*magasin/)
    const after = interview('charbon', [
      ...turns,
      { key: 'response', text: 'Je lui ai dit que je ne pouvais pas intervenir.' },
    ])
    assert.equal(after.next.key, 'gesture')
    assert.match(after.next.text, /blocage|ensuite/)
  }
})

test('Un récit déjà raconté ne déclenche pas la même question et un indice isolé ne vaut pas une scène', () => {
  const account = 'On m’a demandé de rendre des comptes. Je leur ai répondu que j’attendais le feu vert.'
  const full = interview('charbon', [intro('La chaîne était à l’arrêt. Je n’avais pas la main. ' + account)])
  assert.equal(full.interest, 3)
  assert.ok(full.missing.every((q) => q.key !== 'response'))
  for (const text of [
    account,
    'Il y a eu un incident. Seule la direction avait les droits.',
    'Je travaille pour une grande marque. Le directeur est venu. Je tremblais.',
    'On m’a licencié à l’époque. Aujourd’hui je peux en parler sans problème.',
  ]) {
    const result = interview('charbon', [intro(text)])
    assert.equal(result.interest, null, text)
    assert.ok(result.next)
  }
})

test('La confirmation du Wafer distingue pollution, divergence et coût de la position', () => {
  const episode = episodes.find((e) => e.id === 'water')
  const turns = [intro("Je pense que l'IA ça pollue")]
  const result = interview('fissure', turns, { episode })
  assert.equal(result.facts.angle, undefined)
  assert.equal(result.next.key, 'angle')
  assert.match(result.next.text, /eau/)
  turns.push({
    key: 'angle',
    text: 'Pour moi le problème, ce sont les émissions de CO2, même sans prélèvement d’eau.',
  })
  const next = interview('fissure', turns, { episode })
  assert.equal(next.interest, 3)
  assert.equal(next.next.key, 'cost')
  assert.ok(!proposal({ path: 'fissure', turns }).includes(episode.title))
})

test('Annoncer une thèse ou un désaccord ne précise pas ce qui est contesté', () => {
  const episode = episodes.find((e) => e.id === 'water')
  for (const text of [
    'Je ne suis pas d’accord avec cet épisode sur l’IA.',
    'Ma thèse est que l’IA pollue.',
  ]) {
    assert.equal(interview('fissure', [intro(text)], { episode }).next.key, 'angle')
  }
})

test('La relance en situation de blocage accepte une réponse anticipée ou une réplique directe', () => {
  const opening = intro(
    'Au guichet tout était en panne. Je n’ai pas les droits. On m’a demandé des explications.',
  )
  const turns = [opening, { key: 'response', text: '« Il faut attendre la responsable. »' }]
  assert.equal(interview('charbon', turns).next?.key, 'gesture')
  const known = interview('charbon', [intro(opening.text + ' Je lui ai demandé de patienter.')])
  assert.equal(known.next?.key, 'gesture')
  assert.equal(interview('charbon', [opening, { key: 'response', text: 'Je ne sais pas.' }]).next, null)
  const removed = interview('charbon', [intro('Je travaille au guichet.')])
  assert.equal(removed.interest, null)
  assert.equal(removed.next.key, 'decision')
})

test('Le modèle local peut compléter la scène sur plusieurs tours, chaque indice reste indépendant', () => {
  const opening = { ...intro('Le four a lâché en plein service.'), analysis: { facts: { incident: 'yes' } } }
  const partial = interview('charbon', [opening])
  assert.equal(partial.interest, null)
  assert.match(partial.next.text, /attendait|sur le moment/)
  const turns = [
    opening,
    {
      key: partial.next.key,
      text: 'Je ne pouvais pas toucher au tableau électrique. C’est moi qui ai dû répondre à la salle.',
      analysis: {
        facts: { blocked: 'yes', accountable: 'yes' },
        next: 'decision',
        question: 'Quel choix as-tu fait ?',
      },
    },
  ]
  const result = interview('charbon', turns)
  assert.equal(result.interest, 3)
  assert.equal(result.next.key, 'response')
  assert.equal(interview('charbon', [{ ...opening, analysis: undefined }, turns[1]]).interest, null)
})

test('Les désaccords précis sur le métier, la relecture et les serveurs ne nécessitent pas une formule type', () => {
  for (const [id, text] of [
    ['coding', 'Depuis que je délègue le code à Claude, j’ai retrouvé le plaisir de programmer.'],
    ['tokens', 'Même sans relire la réponse, mon équipe gagne du temps.'],
    ['orbit', 'En orbite, la chaleur n’est pas un obstacle au déploiement des serveurs.'],
  ]) {
    const episode = episodes.find((e) => e.id === id)
    const result = interview('fissure', [intro(text)], { episode })
    assert.equal(result.interest, 3, text)
    assert.equal(result.next.key, 'cost')
  }
})

test('Les réponses courtes ne perdent pas le contexte de la question', () => {
  const opening = intro('Tout était en panne. Je n’avais pas la main. On m’a demandé des explications.')
  for (const text of [
    'Qu’il fallait attendre le retour de la responsable.',
    'De patienter.',
    'Rien, j’étais tétanisé.',
  ]) {
    const result = interview('charbon', [opening, { key: 'response', text }])
    assert.equal(result.interest, 3)
    assert.equal(result.next?.key, 'gesture', text)
  }
  const episode = episodes.find((e) => e.id === 'water')
  const opinion = intro('L’IA ça pollue.')
  for (const text of [
    'Le CO₂.',
    'Les émissions de CO2',
    'La consommation d’électricité.',
    'Pour moi, c’est la sécheresse locale.',
  ]) {
    const result = interview('fissure', [opinion, { key: 'angle', text }], { episode })
    assert.equal(result.interest, 3, text)
    assert.equal(result.next?.key, 'cost')
  }
  for (const text of [
    'Je ne sais pas.',
    'Je suis d’accord avec toi sur le CO₂.',
    'Pas le carbone.',
    'Ça pollue.',
  ]) {
    assert.equal(interview('fissure', [opinion, { key: 'angle', text }], { episode }).interest, 1, text)
  }
})

test('Un avis sur le plaisir de coder peut aller dans le même sens que le Wafer', () => {
  const episode = episodes.find((e) => e.id === 'coding')
  const result = interview(
    'fissure',
    [intro('Depuis que je délègue à Claude je n’ai plus de plaisir à coder.')],
    { episode },
  )
  assert.notEqual(result.facts.angle, true)
})
