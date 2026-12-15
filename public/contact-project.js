export const editorialPurchase =
  /\b(?:achete|paye|commande|finance|fait appel a) (?:(?:une?|notre) (?:agence|prestataire|freelance) pour (?:rediger|ecrire|produire|realiser|creer) )?(?:une? |des |la |le |les |de la |du |nos |notre )?(?:articles?|contenus?|webinaires?|podcasts?|videos?|series?|redact\w+|production|episodes?|livres? blancs?)\b/

export function eventFunding(text) {
  return /\b(?:budget|enveloppe|financement) (?:global\w*|total\w*|de l evenement|du salon|de la conference|du festival|du congres)\b/.test(
    text,
  )
}
export function galleryPlan(turns) {
  let plan
  for (const { source, key } of turns) {
    for (const part of source.split(/[.!?;]|\bmais\b/)) {
      if (/\b(?:sans|pas de|plus de|aucune|ni|renonce a la|annule la) (?:galerie|portraits?)\b/.test(part))
        plan = 'cancelled'
      else if (/\bgalerie (?:d art|marchande|commerciale|de produits?)\b/.test(part)) continue
      else if (/\b(?:galerie|portraits?)\b[^.!?]{0,40}\b(?:participants?|visiteurs?|invites?)\b/.test(part))
        plan = 'participants'
      else if (
        /\bgalerie (?:photo|en ligne|privee|publique)\b/.test(part) ||
        (key === 'usage' && /\bgalerie\b/.test(part))
      )
        plan = 'gallery'
    }
  }
  return plan
}
const profileQuestions = [
  {
    key: 'company',
    label: 'Activité',
    text: 'Dans ta boîte, vous faites quoi au quotidien ?',
    why: 'Ça aide à choisir une référence proche de ton activité.',
    categories: ['tech', 'consulting', 'vendor', 'independent', 'other', 'unknown'],
    rule: 'Activité de la structure de la personne. tech pour un produit ou service numérique, consulting pour le conseil ou une ESN, vendor pour un fournisseur de technologies, de logiciel ou de cloud, independent pour un projet personnel ou indépendant, other pour une autre activité décrite.',
  },
  {
    key: 'role',
    label: 'Rôle',
    text: 'Et toi, de quoi tu t’occupes sur ce projet ?',
    why: 'Ça permet d’adapter la proposition à ton travail.',
    categories: ['marketing', 'hr', 'techLead', 'other', 'unknown'],
    rule: 'Fonction de la personne qui écrit. marketing pour le marketing ou la communication, hr pour les RH ou le recrutement, techLead pour les responsables de décisions techniques, other pour un autre rôle précisé.',
  },
]

// Conservative cues for devices without the model. A client or target audience isn't the sender.
const companies = {
  consulting: /\b(?:esn|ssii|(?:societe|cabinet|boite|agence) de conseil)\b/,
  vendor:
    /\b(?:vendors?|fournisseur (?:de |d )?(?:cloud|technologies?|infra|solutions?)|editeur (?:saas|de logiciels?|de solutions?)|(?:vend|vendons|edite|editons) (?:une? |du )?(?:solution|logiciel|saas))\b/,
  tech: /\b(?:(?:boite|societe|entreprise|startup|start-up) (?:de la )?(?:tech|numerique|technologique)|(?:developpe|developpons) (?:une?|notre) (?:appli\w*|plateforme|produit))\b/,
  independent: /\b(?:independant\w*|freelance|a mon compte|en solo)\b/,
  other: /\b(?:association|mairie|collectivite|ecole|universite|agence|industrie|banque)\b/,
}
const roles = {
  hr: /\b(?:rh|drh|rrh|recrutement|recrut\w+|ressources humaines|talent acquisition|marque employeur)\b/,
  marketing: /\b(?:marketing|communication|cmo|growth|acquisition)\b/,
  techLead:
    /\b(?:cto|dsi|tech lead|head of engineering|vp engineering|direction technique|(?:directeur|directrice|responsable|decideur|decideuse|decisionnaire) tech(?:nique)?|dirige la technique)\b/,
}
function guidedProfile(key, source) {
  const profile = {}
  for (const part of source.split(/[.,;!?]|\bet (?=je |on |nous |j )/)) {
    const line = part.trim()
    if (!line || /\b(?:pas|jamais|plus) (?:chez|dans|une?|au|en|de|le|la)\b/.test(line)) continue
    const self =
      /\b(?:je (?:suis|bosse|travaille|gere|pilote|dirige|fais|recrute)|j (?:interviens|occupe)|je m occupe|mon role|mon poste)\b/.test(
        line,
      )
    const title =
      /^(?:(?:au|aux|en|cote|responsable|directeur|directrice) )?(?:rh|marketing|cto|drh|dsi|tech lead|recrutement)\b/.test(
        line,
      )
    const own = line.split(
      /\b(?:clients?|prestataires?|avec|visons|vise|toucher|public|pour les|pour des|destine aux|a destination)\b/,
    )[0]
    const affiliation =
      /^(?:chez |(?:dans )?(?:notre|ma) (?:esn|boite|societe|agence|entreprise|structure)\b|nous sommes |on est |on (?:vend|developpe|edite) |nous (?:vendons|developpons|editons) |(?:une? )?(?:esn|boite tech|vendor|societe de conseil)\b)/.test(
        own,
      )
    if (affiliation || self || title || key === 'company') {
      for (const [type, pattern] of Object.entries(companies))
        if (pattern.test(own)) {
          profile.company = type
          break
        }
    }
    if (self || title || key === 'role') {
      const job = own
        .replace(
          /\b(?:chez|dans|pour) (?:une? |la |mon |ma |notre )?(?:agence|entreprise|boite|societe|cabinet)\b.*$/,
          '',
        )
        .split(/\b(?:pour|nos|notre|qui cherche|qui recrute)\b/)[0]
      for (const [type, pattern] of Object.entries(roles))
        if (pattern.test(job)) {
          profile.role = type
          break
        }
    }
  }
  if (/\b(?:projet perso(?:nnel)?|a titre personnel|a mon compte)\b/.test(source))
    profile.company = 'independent'
  // Free descriptions outside the common cases are useful too, with no forced classification.
  if (
    (key === 'company' || key === 'role') &&
    !Object.keys(profile).length &&
    source.length > 2 &&
    !/^(?:oui|non|bof|ca depend|ras|aucune idee|je (?:ne )?sais pas|pas encore|inconnu|a definir)/.test(
      source,
    )
  )
    profile[key] = 'other'
  return profile
}

function tailorQuestions(path, questions, { company, role }, context, gallery) {
  const audience = path === 'photo' ? 'usage' : path === 'contenu' ? 'affinity' : 'goal'
  const prompts = {}
  if (company === 'consulting') prompts.role = 'Et toi, tu t’occupes de quoi dans cette société de conseil ?'
  if (company === 'vendor')
    prompts.role = 'Et toi, tu t’occupes de quoi dans l’équipe qui propose cette solution ?'
  if (company === 'tech') prompts.role = 'Et toi, de quoi tu t’occupes dans l’équipe ?'
  if (role === 'hr')
    prompts[audience] = 'Tu veux parler à des candidats, à tes équipes ou à un autre public ?'
  if (role === 'marketing')
    prompts[audience] =
      company === 'vendor'
        ? 'Quels utilisateurs de votre solution veux-tu toucher en priorité ?'
        : 'Quel public veux-tu toucher en priorité ?'
  if (role === 'techLead') prompts[audience] = 'À qui veux-tu montrer le travail de ton équipe technique ?'
  if (company === 'consulting')
    prompts.credibility = 'Quelle mission illustre le mieux le savoir-faire de vos consultants ?'
  if (company === 'vendor') prompts.credibility = 'Quel usage concret de votre solution pourrait-on montrer ?'
  if (path === 'photo') {
    prompts.usage =
      role === 'hr'
        ? 'Que feras-tu des photos après l’événement, côté candidats, équipe ou galerie des participants ?'
        : 'Où les images vont-elles vivre après l’événement, en galerie pour les participants, dans la presse ou ailleurs ?'
  }
  if (gallery)
    prompts.timing = 'Quand les participants devraient-ils pouvoir retrouver leurs photos dans la galerie ?'
  if (context.metrics === true && path === 'contenu')
    prompts.credibility =
      'Quelle histoire de terrain pourrait donner envie à ces personnes de passer à l’action ?'
  if (context.process === true && path === 'accompagnement')
    prompts.when = 'Quand te faudrait-il une première version à faire circuler ?'
  return questions.map((q) => {
    if (q.key === 'block' && context.pain === true) return { ...q, relevant: false }
    if (q.key === 'role' && company === 'independent') return { ...q, relevant: false }
    return prompts[q.key] ? { ...q, text: prompts[q.key] } : q
  })
}

// MEDDIC is read from the brief only. These observations never extend the interview.
const signals = [
  [
    'metrics',
    'Résultat attendu ou mesure de réussite.',
    /\b(?:objectif|vise|esper\w*|obtenir|atteindre|generer|doubler)\b[^.!?]{0,40}\b(?:candidatures?|inscriptions?|contacts?|vues?|clics?|telechargements?|ventes?|conversions?)\b/,
  ],
  [
    'buyer',
    'Fonction qui engage la dépense, seulement si la validation est explicite.',
    /\b(?:signe|valide|approuve|engage) (?:le|la|les|notre) (?:devis|depense|contrat|budget)\b/,
  ],
  [
    'criteria',
    'Ce qui rend une proposition préférable à une autre.',
    /\b(?:notre priorite|la priorite|decisif|decisive|indispensable|imperatif|on tient a|on privilegie)\b/,
  ],
  [
    'process',
    'Étape annoncée avant le choix ou la publication.',
    /\b(?:passe en comite|appel d offres|avant validation|circuit de validation|mise en concurrence|comparent? (?:les|des|deux) offres)\b/,
  ],
  [
    'pain',
    'Difficulté vécue ou échec d’une tentative précédente.',
    /\b(?:trop de temps|trop cher|manque de|du mal a|on n arrive pas|n a pas marche|n a pas fonctionne|nous bloque)\b/,
  ],
  [
    'champion',
    'Soutien actif en interne, distinct du rôle et de la signature.',
    /\b(?:porte|defend\w*|soutien\w*|pousse) (?:ce|cette|le|la|notre) (?:projet|idee|dossier|sujet)\b/,
  ],
].map(([key, rule, pattern]) => ({ key, rule, pattern, context: true, observeOnly: true }))

const photoContext = [
  {
    key: 'scale',
    context: true,
    label: 'Événement',
    text: 'Tu peux me donner une idée de l’ampleur de l’événement ?',
    hint: 'La jauge, les partenaires ou l’ordre de grandeur du budget global de l’événement, par exemple.',
    why: 'Le format de l’événement aide à imaginer la couverture sur place.',
    rule: 'Taille ou financement global de l’événement, distinct du prix des photos.',
    pattern:
      /\b(?:\d+|cent|mille|cinquante|plusieurs|quelques) (?:personnes|participants?|invites?|inscrits?|visiteurs?|partenaires?|sponsors?|places)|\b(?:budget (?:global|total|de l evenement|du salon)|(?:salon|evenement|conference|congres|festival|sommet) (?:a|de) \d)/,
  },
  {
    key: 'importance',
    context: true,
    label: 'Place des photos',
    text: 'Si tu ne pouvais garder qu’une image de cette journée, qu’est-ce qu’elle devrait raconter ?',
    why: 'Ce moment aidera à préparer le reportage.',
    rule: 'Importance des images, scène à ne pas manquer, priorité donnée aux photos.',
    pattern:
      /\b(?:incontournable|indispensable|essentiel\w*|important\w*|priorit\w*|imperatif|ne pas (?:rater|manquer)|absolument)\b[^.!?]{0,65}\b(?:photos?|images?|reportage|portraits?|galerie|couvrir|immortaliser)\b|\b(?:photos?|images?|reportage|portraits?|galerie)\b[^.!?]{0,65}\b(?:indispensable\w*|important\w*|essentiel\w*|priorit\w*|secondaire\w*)\b/,
  },
]
function readContext(turns, questions) {
  const facts = {}
  for (const { key, source, analysis } of turns) {
    for (const q of questions) {
      if (q.key === 'buyer' && eventFunding(source) && !/devis|contrat/.test(source)) continue
      const level = analysis?.facts?.[q.key]
      if (level) facts[q.key] = level === 'unknown' ? null : level === 'partial' ? 'partial' : level === 'yes'
      else if (
        q.pattern.test(source) ||
        (key === q.key &&
          !q.observeOnly &&
          source.length > 2 &&
          !/^(?:oui|non|bof|ca depend|ras|aucune idee|je (?:ne )?sais pas)/.test(source))
      )
        facts[q.key] = true
    }
  }
  return facts
}

export function commercialContext(path, result, turns, proof) {
  const profile = {}
  for (const { key, source, analysis } of turns) {
    const fallback = guidedProfile(key, source)
    for (const q of profileQuestions) {
      const category = analysis?.facts?.[q.key] ?? fallback[q.key]
      if (q.categories.includes(category)) profile[q.key] = category === 'unknown' ? null : category
    }
  }
  const photo = path === 'photo'
  const context = readContext(turns, photo ? [...signals, ...photoContext] : signals)
  const topics = [...result.questions]
  if (photo) {
    const [scale, importance] = photoContext
    topics.unshift(scale)
    topics.splice(topics.findIndex((q) => q.key === 'usage') + 1, 0, importance)
  }
  const gallery = photo && galleryPlan(turns) === 'participants'
  const questions = tailorQuestions(
    path,
    [...profileQuestions, ...topics, ...signals],
    profile,
    context,
    gallery,
  )
  const intro = gallery
    ? 'On peut prévoir une galerie où chacun retrouve son portrait, séparée des photos destinées à votre communication.'
    : result.intro
  const reference = path === 'contenu' && profile.company === 'consulting' ? proof.webinar : result.proof
  return { ...result, intro, facts: { ...result.facts, ...profile, ...context }, questions, proof: reference }
}
