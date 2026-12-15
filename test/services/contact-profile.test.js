import { test } from 'node:test'
import assert from 'node:assert/strict'
import { interview, proposal } from '../../public/contact-qualification.js'

const intro = (text) => ({ key: 'intro', text })

test('Les quatre offres demandent le contexte manquant une fois, en texte libre', () => {
  for (const path of ['photo', 'contenu', 'production', 'accompagnement']) {
    const turns = [intro('On cherche quelqu’un pour nous accompagner.')]
    const first = interview(path, turns)
    assert.equal(first.next.key, 'company', path)
    assert.match(first.next.text, /boîte/)
    turns.push({ key: 'company', text: 'On est une société de conseil.' })
    const second = interview(path, turns)
    assert.equal(second.facts.company, 'consulting')
    assert.equal(second.next.key, 'role')
    turns.push({ key: 'role', text: 'Je suis au marketing.' })
    const third = interview(path, turns)
    assert.equal(third.facts.role, 'marketing')
    assert.ok(third.next)
    assert.ok(!third.missing.some((q) => q.categories))
    assert.ok(proposal({ path, turns }).endsWith(turns.map((t) => t.text).join('\n\n')))
  }
})

test('Le métier et la boîte anticipés orientent la relance sans modifier la note', () => {
  for (const [text, company, role, next] of [
    ['Je suis au marketing chez un fournisseur cloud.', 'vendor', 'marketing', /utilis|produit/],
    ['Je travaille dans une boîte tech, je suis DRH.', 'tech', 'hr', /candidat/],
    ['Je suis CTO dans un cabinet de conseil.', 'consulting', 'techLead', /technique/],
    ['Je m’occupe du recrutement dans une ESN.', 'consulting', 'hr', /candidat/],
    ['Notre boîte développe une appli. Je pilote le marketing.', 'tech', 'marketing', /public|touch/],
    ['Je dirige la technique chez un éditeur de logiciels.', 'vendor', 'techLead', /technique/],
  ]) {
    const value = interview('contenu', [intro(text)])
    assert.equal(value.facts.company, company, text)
    assert.equal(value.facts.role, role, text)
    assert.equal(value.facts.affinity, undefined, text)
    assert.equal(value.facts.credibility, undefined, text)
    assert.equal(value.next.key, 'affinity', text)
    assert.match(value.next.text, next, text)
    assert.equal(value.verdict, 'B')
    if (company === 'consulting') assert.match(value.proof[0], /webinaire/i)
  }
})
test('Le statut dans l’entreprise et le pouvoir de signer un devis restent distincts', () => {
  for (const text of [
    'Je suis CTO chez un fournisseur cloud.',
    'Je suis à la direction technique.',
    'Je suis décisionnaire tech.',
    'Je valide les photos.',
    'Je dirige la communication dans un cabinet de conseil.',
  ]) {
    const result = interview('photo', [intro(text)])
    assert.equal(result.score.min, 0, text)
    assert.equal(result.score.max, 100, text)
    assert.equal(result.score.rows.length, 6)
    assert.equal(result.facts.decision, undefined, text)
  }
  assert.equal(interview('photo', [intro('Je suis CTO et je valide le devis.')]).score.rows[4].points, 20)
})
test('Une référence, une cible ou un client ne décrivent pas la personne qui écrit', () => {
  for (const text of [
    'J’ai vu ton webinaire dans une ESN.',
    'Je travaille chez moi et je prépare une série pour les CTO.',
    'Mon client chez un fournisseur cloud veut parler aux RH.',
    'Notre CTO valide le devis, moi je prépare le brief.',
    'Je bosse avec le marketing de mon client dans une boîte tech.',
    'Je ne suis pas au marketing.',
    'On est une association, pas une ESN.',
  ]) {
    const result = interview('contenu', [intro(text)])
    assert.ok(!['vendor', 'consulting', 'tech'].includes(result.facts.company), text)
    assert.ok(!['marketing', 'techLead', 'hr'].includes(result.facts.role), text)
  }
})

test('Un prospect peut répondre par une fonction, une activité ou les deux à la fois', () => {
  for (const [text, company, role] of [
    ['Je travaille chez un fournisseur cloud au marketing.', 'vendor', 'marketing'],
    ['Dans notre ESN, je pilote la communication.', 'consulting', 'marketing'],
    ['Je suis dans une ESN, côté marketing.', 'consulting', 'marketing'],
    ['Je suis responsable marketing dans une agence de recrutement.', 'other', 'marketing'],
    ['Dans notre boîte tech, je m’occupe des RH.', 'tech', 'hr'],
    ['CTO dans une ESN', 'consulting', 'techLead'],
    ['Je suis décideur tech dans une boîte de conseil.', 'consulting', 'techLead'],
    ['Responsable marketing dans une boîte tech', 'tech', 'marketing'],
    ['Je suis responsable RH dans une ESN.', 'consulting', 'hr'],
    ['Je fais du recrutement dans un cabinet de conseil.', 'consulting', 'hr'],
    ['Je suis en RH et on vend une solution SaaS.', 'vendor', 'hr'],
    ['Je suis responsable marketing chez un vendor cloud.', 'vendor', 'marketing'],
  ]) {
    const value = interview('production', [intro(text)])
    assert.equal(value.facts.company, company, text)
    assert.equal(value.facts.role, role, text)
    assert.equal(value.next.key, 'goal', text)
  }
  for (const [text, company] of [
    ['ESN', 'consulting'],
    ['Une boutique de vêtements', 'other'],
    ['On développe un produit', 'tech'],
    ['Une entreprise numérique', 'tech'],
    ['Un vendor', 'vendor'],
  ]) {
    const value = interview('contenu', [intro('Un partenariat'), { key: 'company', text }])
    assert.equal(value.facts.company, company, text)
    assert.equal(value.next.key, 'role')
  }
  assert.equal(
    interview('production', [intro('Je travaille à mon compte, je fais un podcast personnel.')]).next.key,
    'goal',
  )
  assert.equal(
    interview('accompagnement', [intro('Je prépare ce texte à titre personnel.')]).next.key,
    'goal',
  )
})
test('Les observations du modèle priment sur les indices et une correction remplace les faits précédents', () => {
  const who = {
    key: 'intro',
    text: 'Je pilote la visibilité d’une plateforme hébergée.',
    analysis: {
      facts: { company: 'vendor', role: 'marketing' },
      next: 'company',
      question: 'Quelle entreprise ?',
    },
  }
  const value = interview('contenu', [who])
  assert.match(value.next.text, /utilis/)
  assert.equal(value.facts.company, 'vendor')
  assert.equal(value.facts.role, 'marketing')
  const changed = interview('contenu', [intro('Je suis aux RH dans une ESN.')])
  assert.match(changed.next.text, /candidat/)
  assert.match(changed.proof[0], /webinaire/i)
  assert.doesNotMatch(proposal({ path: 'contenu', turns: [who] }), /vendor|marketing|priorité/)
  assert.equal(interview('photo', [intro('Je suis au marketing.')]).next.key, 'company')
  assert.equal(interview('photo', [intro('Je travaille dans une boîte tech.')]).next.key, 'role')
})
test('Pas de boucle, pas de profil dans un témoignage et aucun achat déduit de frais logistiques', () => {
  const turns = [intro('Un projet de podcast.'), { key: 'company', text: 'Je préfère ne pas répondre.' }]
  assert.equal(interview('production', turns).next, null)
  for (const path of ['charbon', 'fissure'])
    assert.ok(
      !interview(path, [intro('Je suis CTO chez un fournisseur cloud.')]).questions.some((q) => q.categories),
    )
  for (const text of [
    'Je suis RH dans une ESN. On a déjà payé les frais de déplacement pour ce webinaire technique destiné aux développeurs.',
    'On a déjà payé une salle et des micros pour ce webinaire technique.',
    'Est-ce que tu as déjà fait appel à des développeurs pour écrire un cas client ?',
  ]) {
    assert.equal(interview('contenu', [intro(text)]).facts.purchase, undefined)
  }
})

test('Un secteur professionnel ne remplace ni la cible du podcast ni la pertinence éditoriale', () => {
  const turns = [intro('Je travaille pour une ESN, je suis au marketing.')]
  assert.equal(interview('production', turns).next.key, 'goal')
  assert.equal(
    interview('contenu', [intro('Je suis CTO dans une boîte tech, on veut un article.')]).next.key,
    'affinity',
  )
  const tech = interview('contenu', [
    intro('Un webinaire sur le cloud pour les développeurs. Je suis RH dans une ESN.'),
  ])
  assert.equal(tech.next.key, 'credibility')
  assert.match(tech.next.text, /mission/)
  const sparse = interview('contenu', [
    intro('Je prépare un webinaire.'),
    { key: 'company', text: 'On est une ESN et je gère la communication.' },
  ])
  assert.equal(sparse.next.key, 'affinity')
  assert.match(sparse.next.text, /public/)
})
test('Consentement après trois précisions et profil sans poids dans les lignes photo', () => {
  const turns = [
    intro('J’organise une conférence pour 200 personnes.'),
    { key: 'company', text: 'Nous sommes une ESN.' },
    { key: 'role', text: 'Marketing' },
    { key: 'team', text: 'Deux scènes simultanées.' },
  ]
  const value = interview('photo', turns)
  assert.equal(value.needsConsent, true)
  assert.equal(value.score.min, 20)
  assert.equal(value.score.rows[0].points, 20)
  assert.equal(interview('photo', turns, { extended: true }).next.key, 'usage')
})

test('Une cible encore générale peut être précisée sans valoir une affinité tech', () => {
  const turns = [intro('Je travaille aux RH dans une ESN.'), { key: 'affinity', text: 'Des candidats.' }]
  const result = interview('contenu', turns)
  assert.equal(result.next?.key, 'credibility')
  assert.notEqual(result.facts.affinity, true)
  assert.equal(interview('production', [turns[0], { key: 'goal', text: 'Mes clients.' }]).next?.key, 'block')
})

test('Le budget global, les sponsors et l’effectif situent l’événement sans financer le reportage', () => {
  for (const text of [
    'Le budget de l’événement est de 80 000 € HT.',
    'Budget global 50 k€.',
    'Un salon à 90 000 € avec 8 sponsors.',
    'On attend 350 participants et 6 partenaires.',
  ]) {
    const value = interview('photo', [
      { ...intro(text), analysis: { facts: { budget: 'yes', usage: 'yes' } } },
    ])
    assert.equal(value.facts.scale, true, text)
    assert.equal(value.score.rows[3].points, null, text)
    assert.equal(value.score.rows[1].points, null, text)
    assert.ok(!value.missing.some((q) => ['budget', 'decision', 'scale'].includes(q.key)))
  }
  for (const text of [
    'Budget global de 80 000 € dont 1 800 € HT pour la photo.',
    'Pour le reportage, on a prévu 1 800 € HT.',
    'Budget photo de 1 800 € HT.',
  ]) {
    assert.equal(interview('photo', [intro(text)]).score.rows[3].points, 0, text)
  }
  assert.equal(interview('photo', [intro('Budget de 3 000 € HT.')]).score.rows[3].points, null)
  assert.equal(interview('photo', [intro('3 000 € HT pour les photos.')]).score.rows[3].points, 20)
})
test('Les indices MEDDIC sont relevés sans question de vente, sans note de profil ni jargon dans le mail', () => {
  const turns = [
    intro(
      'Je suis CTO dans une boîte tech. On vise 80 inscriptions. Notre DAF signe le devis. La priorité est la qualité du son. On passe en comité en mars. Le montage nous prend trop de temps. Je porte le projet en interne.',
    ),
  ]
  const keys = ['metrics', 'buyer', 'criteria', 'process', 'pain', 'champion']
  for (const path of ['photo', 'production', 'contenu', 'accompagnement']) {
    const value = interview(path, turns)
    for (const key of keys) assert.equal(value.facts[key], true, key)
    assert.ok(value.missing.every((q) => !keys.includes(q.key)))
    assert.ok(
      value.missing.every(
        (q) => !/budget|enveloppe|montant|devis|décid|décision|champion|MEDDIC/i.test(q.text),
      ),
    )
    assert.equal(proposal({ path, turns }), 'Bonjour Damien,\n\n' + turns[0].text)
  }
  const weak = interview('contenu', [intro('Je suis CTO dans une boîte tech.')])
  for (const key of keys) assert.equal(weak.facts[key], undefined, key)
})
test('La galerie destinée aux participants et son importance guident la suite sans présumer une diffusion presse', () => {
  const turns = [intro('Je suis au marketing chez un fournisseur cloud. On organise un salon.')]
  const opening = interview('photo', turns)
  assert.equal(opening.next.key, 'scale')
  turns.push({ key: 'scale', text: 'Il y aura 500 visiteurs et 5 sponsors.' })
  assert.equal(interview('photo', turns).next.key, 'team')
  turns.push({ key: 'team', text: 'Deux scènes.' })
  assert.match(interview('photo', turns).next.text, /galerie/)
  turns.push({ key: 'usage', text: 'Une galerie pour les participants.' })
  const value = interview('photo', turns, { extended: true })
  assert.equal(value.score.rows[1].points, 10)
  assert.equal(value.next.key, 'importance')
  assert.match(value.intro, /portrait|galerie/)
  turns.push({ key: 'importance', text: 'Sans ces photos, on perdrait le souvenir de la rencontre.' })
  assert.equal(interview('photo', turns, { extended: true }).next.key, 'timing')
  assert.equal(interview('photo', turns, { extended: true }).score.rows[1].points, 10)
})
test('Les indices anticipés font avancer la discussion sur la photo et restent corrigibles', () => {
  const text =
    'Je suis aux RH dans une ESN. 450 personnes, deux scènes en parallèle. Une galerie pour les participants est indispensable.'
  const value = interview('photo', [intro(text)])
  assert.equal(value.next.key, 'timing')
  assert.equal(value.facts.importance, true)
  const changed = interview('photo', [intro('Je suis aux RH dans une ESN. On organise un sommet.')])
  assert.equal(changed.next.key, 'scale')
  const inferred = interview('contenu', [
    {
      ...intro('Je suis aux RH dans une ESN.'),
      analysis: {
        facts: { pain: 'yes', buyer: 'unknown', metrics: 'partial' },
        next: 'buyer',
        question: 'Qui décide ?',
      },
    },
  ])
  assert.equal(inferred.facts.pain, true)
  assert.equal(inferred.facts.buyer, null)
  assert.equal(inferred.facts.metrics, 'partial')
  assert.equal(inferred.next.key, 'affinity')
})

test('Le parcours réutilise les indices spontanés sans réclamer une réponse déjà donnée', () => {
  const initial = 'Je travaille aux RH dans une boîte tech. On prépare un podcast pour les candidats.'
  const value = interview('production', [intro(initial + ' On manque de temps pour rédiger.')])
  assert.equal(value.facts.pain, true)
  assert.equal(value.next?.key, 'when')
  const story =
    'Je suis CTO dans une ESN. 300 visiteurs, une seule salle, galerie participants. Les images du débat sont indispensables.'
  const gallery = interview('photo', [intro(story)])
  assert.match(gallery.next.text, /galerie/)
  const noGallery = interview('photo', [intro('Je suis CTO dans une ESN. On ne veut pas de galerie.')])
  assert.doesNotMatch(noGallery.intro, /galerie/)
  assert.equal(noGallery.score.rows[1].points, null)
  const omitted = interview('photo', [
    intro(
      'Je pilote la communication dans une ESN. On attend 900 visiteurs. Budget total du salon en arbitrage.',
    ),
  ])
  assert.equal(omitted.score.rows[3].points, null)
})

test('Le métier, le budget du salon et les usages explicites restent séparés', () => {
  const mixed = interview('photo', [
    intro('Je suis au marketing dans une agence de presse. Je valide le budget global de l’événement.'),
  ])
  for (const key of ['usage', 'buyer', 'decision']) assert.equal(mixed.facts[key], undefined, key)
  const first = intro('Je suis aux RH dans une ESN. 400 personnes. Deux scènes simultanées.')
  for (const text of [
    'Pour les candidats.',
    'Pour mon équipe.',
    'Pour les participants.',
    'Pour nos 5 partenaires.',
  ]) {
    const value = interview('photo', [first, { key: 'usage', text }])
    assert.equal(value.next?.key, 'importance', text)
    assert.equal(value.score.rows[1].points, text.includes('partenaires') ? 20 : 10)
  }
})

test('Le lieu et les partenaires de l’événement ne donnent pas les destinataires des images', () => {
  for (const [key, text] of [
    ['company', 'Une galerie d’art.'],
    ['scale', 'On attend 400 personnes pour cet événement avec 5 sponsors.'],
  ]) {
    const value = interview('photo', [intro('Une exposition.'), { key, text }])
    assert.equal(value.facts.usage, undefined, text)
    assert.ok(value.missing.some((q) => q.key === 'usage'))
    assert.doesNotMatch(value.intro, /portrait/)
  }
})
test('Seule une galerie pour les participants encore prévue oriente le conseil et le délai', () => {
  const opening = 'Je suis aux RH dans une ESN. 370 visiteurs. Une seule salle. Les photos sont importantes.'
  for (const turns of [
    [intro(opening + ' Une galerie de produits destinée à la presse.')],
    [
      intro(opening + ' Une galerie pour les participants.'),
      { key: 'importance', text: 'Finalement, pas de galerie. Les photos serviront à la presse.' },
    ],
  ]) {
    const value = interview('photo', turns)
    assert.equal(value.score.rows[1].points, 20)
    assert.equal(value.next?.key, 'timing')
    assert.doesNotMatch(value.intro + value.next.text, /portrait|galerie/)
  }
  const removed = interview('photo', [
    intro(opening + ' Une galerie pour les participants.'),
    { key: 'importance', text: 'Finalement, pas de galerie.' },
  ])
  assert.equal(removed.facts.usage, undefined)
})
test('Achat explicite confié à une agence ou frais logistiques', () => {
  const read = (text) => interview('contenu', [intro(text)]).facts.purchase
  assert.equal(read('Nous avons déjà payé une agence pour rédiger nos articles.'), true)
  assert.equal(read('Nous avons déjà payé une agence pour réserver une salle.'), undefined)
})
