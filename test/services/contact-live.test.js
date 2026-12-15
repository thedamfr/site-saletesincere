import { test } from 'node:test'
import assert from 'node:assert/strict'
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
  const turns = [intro('Conférence tech à Lille. Budget pas encore voté.')]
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
  assert.equal(result.next.key, 'decision')
  assert.equal(result.score.rows[3].points, null)
  assert.equal(result.score.min, 45)
  assert.equal(result.score.max, 95)
  assert.equal(interview('photo', [intro('Une salle. 1999 € HT.')]).score.rows[3].points, 0)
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
