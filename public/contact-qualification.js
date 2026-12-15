import { commercialContext, editorialPurchase, eventFunding, galleryPlan } from './contact-project.js'
import { editorialAssessment } from './contact-editorial.js?v=2'
function chooseNext(turns, result, options = {}) {
  const count = turns.filter((t) => t.key !== 'intro').length
  const asked = new Set(turns.map((t) => t.key))
  const last = turns.at(-1) || {}
  const text = (last.text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const { facts, questions, points, score } = result
  const seen = new Set()
  const missing = questions.filter((q) => {
    if (
      q.observeOnly ||
      q.relevant === false ||
      asked.has(q.key) ||
      Object.hasOwn(facts, q.key) ||
      seen.has(q.key)
    )
      return false
    seen.add(q.key)
    return true
  })
  const choice = (reason, next = null) => ({
    next,
    count,
    missing,
    needsConsent: reason === 'consent',
    reason,
  })

  if (
    options.finish ||
    last.skip ||
    last.stop ||
    /^(stop|arretons la|on s arrete la|je passe|passer|je veux arreter)[.! ]*$/.test(text)
  )
    return choice('stopped')
  if (
    last.refused ||
    /\b(?:je prefere (?:passer|ne pas|garder ca)|(?:je refuse de|je ne (?:veux|souhaite|peux|prefere) pas) (?:le |la |en |te |vous )?(?:dire|parler|preciser|indiquer|donner|repondre|partager|divulguer|communiquer)|sans commentaire|(?:c est|reste|est|budget) confidentiel|^confidentiel\b)/.test(
      text,
    )
  )
    return choice('refused')

  // A scene illustrates the angle. Recurrence alone only helps if it can change the priority band.
  const only = missing.length === 1 && missing[0].key
  const fixedPriority =
    score &&
    Number.isFinite(score.min) &&
    Number.isFinite(score.max) &&
    ![40, 60, 80].some((limit) => score.min < limit && limit <= score.max)
  const active = missing.find((q) => q.key === options.activeKey)
  if (
    result.sufficient ||
    !missing.length ||
    (!active && (only === 'scene' || (only === 'repeat' && fixedPriority)))
  )
    return choice('complete')

  if (count && !active) {
    const before = options.previous
    const unknown =
      last.unknown ||
      /\b(?:je (?:ne )?sais pas|aucune idee|j ignore|pas encore (?:fixe|decide|connu|defini)|a definir|inconnu)\b/.test(
        text,
      )
    // Progress is measured on structured observations. A zero grade is a real answer.
    const scored = questions.filter((q) => !q.categories && !q.context)
    const learned = questions.some((q) => {
      const { key } = q
      if (!before && key !== last.key) return false
      if (score?.rows && !q.categories && !q.context) {
        const i = scored.indexOf(q)
        const value = score.rows[i]?.points
        return value != null && value !== before?.score?.rows?.[i]?.points
      }
      if (points) {
        const j = { decision: 0, gesture: 1, risk: 2, angle: 1, cost: 2 }[key]
        return points[j] > (before?.points?.[j] ?? 0)
      }
      return (
        Object.hasOwn(facts, key) &&
        facts[key] != null &&
        !Object.hasOwn(before?.facts || {}, key) &&
        !(unknown && key === last.key)
      )
    })
    if (!learned) return choice(unknown ? 'unknown' : 'stalled')
  }
  if (count >= 3 && options.extended !== true) return choice('consent')
  return choice('ask', active || missing[0])
}
// An event's funding, a ticket price or an isolated amount says nothing about the photo fee.
function photoAmount(line) {
  const before =
    /(?:\b(?:budget|enveloppe|prix|tarif) |^|\bpour |, )(?:la |le |les |du |des |de la |pour (?:la |le |les )?)?(?:photos?|photographe|reportage|prestation photo)\b(?: (?:de|est de|on a prevu|on prevoit|a|environ|ht|:)){0,3}\s*$/
  const after =
    /^\s*(?:pour |consacres? a |reserves? a |de )(?:la |le |les )?(?:photos?|photographe|reportage|prestation photo)\b/
  for (const amount of line.matchAll(
    /\b(\d+(?:[,.]\d+)?)\s*(k)?\s*(?:€|euros?\b|eur\b|ht\b|ttc\b)(?:\s*(?:ht|ttc))?/g,
  )) {
    if (before.test(line.slice(0, amount.index)) || after.test(line.slice(amount.index + amount[0].length)))
      return amount
  }
  return null
}
function photo(turns, observations) {
  const questions = [
    [
      'team',
      'Équipe',
      'Quels moments faudra-t-il couvrir en même temps ?',
      'Les lieux et les horaires qui se chevauchent déterminent la taille de l’équipe.',
    ],
    [
      'usage',
      'Usages',
      'À qui serviront les images en priorité ?',
      'Ça change les moments à saisir et les formats à livrer.',
    ],
    [
      'timing',
      'Faisabilité',
      'Quand te faudra-t-il les premières images ?',
      'Une livraison pendant l’événement demande de prévoir du temps de sélection sur place.',
    ],
    ['budget', 'Budget', null, null],
    ['decision', 'Décision', null, null],
    [
      'repeat',
      'Récurrence',
      'Est-ce un rendez-vous régulier ou une édition unique ?',
      'Une série peut gagner à garder le même regard d’une édition à l’autre.',
    ],
  ].map(([key, label, text, why]) => ({ key, label, text, why, rule: photoRules[key], observeOnly: !text }))
  const weights = { team: 20, usage: 20, timing: 10, budget: 20, decision: 20, repeat: 10 }
  const facts = {},
    values = {}
  const set = (key, fact, grade = null) => {
    facts[key] = fact
    values[key] = grade === null ? null : weights[key] * grade
  }
  const hints = {
    team: /photograph|salles?|scenes?|simultan|parallele|effectif/,
    usage: /usage|diffusion|destinataire|utilisation|serviront/,
    timing: /delai|livraison|echeance|date|quand/,
    budget: /budget|enveloppe|montant|tarif|prix/,
    decision: /decision|decide|valide|tranche|choisit|signataire/,
    repeat: /recurren|frequence|periodicite|prochaine edition/,
  }
  const gallery = galleryPlan(turns.map((t) => ({ ...t, source: normalize(t.text || '') })))
  let tech = false
  for (const { key, text = '', skip } of turns) {
    if (skip) {
      if (key in weights && !(key in facts)) set(key, 'Non précisé')
      continue
    }
    const line = text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/’/g, "'")
      .replace(/\b(photos?|reportage|photographe), (?=on a prevu|on prevoit)/g, '$1 ')
      .replace(/(\d)[\s.](?=\d{3}\b)/g, '$1')
    tech ||= /\btech\b|dotjs|dotai|developpeur/.test(line)
    if (key in weights && !(key in facts)) set(key, 'À préciser')
    for (const part of line.split(
      /[;!?\n]|[.,](?!\d)|\bmais\b|\bet (?=je |on |nous |le budget|l'enveloppe|la date|le delai)/,
    )) {
      const s = part.trim()
      if (!s) continue
      const refusal =
        /confidentiel|ne (?:souhaite|veux|peux|prefere) pas|prefere (?:ne pas|garder|passer)|pas envie|ne (?:dirai|partagerai) pas|je passe/.test(
          s,
        )
      const unknown =
        /aucune idee|sais pas|ignore|inconnu|non (?:fixe|defini|precise)|pas (?:encore )?(?:de |d')?(?:idee|defini|fixe|connu|determine|decide|date)|a definir|a preciser/.test(
          s,
        )
      if (refusal || unknown) {
        const mentioned = Object.keys(hints).filter((k) => hints[k].test(s))
        for (const k of mentioned.length ? mentioned : [key]) {
          if (k in weights) set(k, refusal ? 'Préfère ne pas préciser' : 'Pas encore connu')
        }
        continue
      }
      if (
        /une seule (?:scene|salle|personne)|un seul (?:lieu|photographe)|(?:une personne|un photographe) suffit|sans chevauchement|pas de simultane|\bsolo\b/.test(
          s,
        )
      )
        set('team', 'Couverture individuelle', 0)
      else if (
        /parallele|simultan|en meme temps|(?:plusieurs|deux|trois|quatre|[2-9]|\d{2,}) (?:scenes|salles|lieux|photographes|espaces|sites)|equipe de photographes/.test(
          s,
        )
      )
        set('team', 'Couverture en équipe', 1)
      else if (
        /\bune (?:salle|scene)\b|(?:plusieurs|deux) photographes possibles/.test(s) &&
        values.team == null
      )
        set('team', 'Dispositif à confirmer', 0.5)
      const externalUse =
        (key === 'usage' && /\b(?:presse|medias?|sponsors?|partenaires?)\b/.test(s)) ||
        /\b(?:pour|aux|destin\w* a|servir\w* a) (?:les? |la |nos |des )?(?:\d+ )?(?:presse|medias?|sponsors?|partenaires?)\b/.test(
          s,
        )
      if (
        /uniquement (?:en )?interne|album (?:prive|interne)|usage prive|uniquement (?:un |des )?souvenirs?/.test(
          s,
        )
      )
        set('usage', 'Album interne ou privé', 0)
      else if (
        /campagne|communication externe|publication/.test(s) ||
        (externalUse &&
          !/agence de presse/.test(s) &&
          (key !== 'scale' || /photos?|images?|reportage|diffus|publier/.test(s)))
      )
        set('usage', 'Diffusion externe', 1)
      else if (
        (key === 'usage' &&
          !/galerie/.test(s) &&
          /\b(?:equipes?|candidats?|participants?|collaborateurs?|clients?)\b/.test(s)) ||
        /reseaux|linkedin|instagram|site (?:web|internet)|interne|newsletter/.test(s) ||
        (/communication/.test(s) && (key === 'usage' || /pour|diffus|usage/.test(s)))
      )
        set('usage', 'Communication ciblée', 0.5)
      if (
        /impossible|aucune souplesse.*immediat|toutes les (?:photos|images) en direct/.test(s) &&
        (key === 'timing' || hints.timing.test(s))
      )
        set('timing', 'Délai incompatible', 0)
      else if (
        /soir meme|jour meme|avant la fin|pendant l'evenement|temps reel|immediat|en direct|\b(?:dans|sous|en) (?:[1-9]|1\d|2[0-3])\s*(?:h|min)|\burgent/.test(
          s,
        )
      )
        set('timing', 'Livraison rapide à organiser', 0.5)
      else if (
        /lendemain|semaine (?:suivante|apres)|sans urgence|pas (?:d'urgence|presse)|flexible|souple|\b(?:24|48|72)\s?h/.test(
          s,
        ) ||
        ((key === 'timing' || /livr|selection|delai|sous|apres/.test(s)) &&
          /\b(?:\d+|deux|trois|quelques) (?:jours?|semaines?)/.test(s))
      )
        set('timing', 'Délai compatible', 1)
      const amount = photoAmount(s)
      if (
        /photo|reportage/.test(s) &&
        !/global|total|evenement/.test(s) &&
        /arbitrage|(?:budget|enveloppe)(?: photo)? (?:a valider|en discussion|en cours|a negocier|pas encore valide)/.test(
          s,
        )
      )
        set('budget', 'En arbitrage', 0.5)
      else if (
        /(?:pas de|aucun) budget (?:pour (?:la |le |les )?)?(?:photo|reportage)|reportage gratuit|photographe benevole/.test(
          s,
        )
      )
        set('budget', 'Sans enveloppe prévue', 0)
      else if (amount) {
        const euros = Number(amount[1].replace(',', '.')) * (amount[2] ? 1000 : 1)
        if (/ttc/.test(amount[0])) set('budget', 'Montant TTC communiqué')
        else if (euros >= 2000 && !/moins de 2000|<\s*2000/.test(s))
          set('budget', 'À partir de 2 000 € HT', 1)
        else set('budget', 'Sous 2 000 € HT', 0)
      }
      if (eventFunding(normalize(s)) && !/devis|photographe|contrat/.test(s)) {
        // The organiser may approve the venue without choosing the photographer.
      } else if (/pas (?:moi qui|de pouvoir|la main)|ne decide pas|aucun acces|simple relais/.test(s))
        set('decision', 'Contact indirect', 0)
      else if (
        /\b(?:je (?:valide|decide|signe|choisis|tranche)|moi qui (?:valide|decide|signe|choisis)|nous (?:validons|decidons|signons))\b/.test(
          s,
        ) &&
        (/\b(?:budget|devis|prestataire|photographe|contrat|achat|commande)\b/.test(s) ||
          (key === 'decision' && /(?:moi|decide|signe|tranche|choisis|valide)$/.test(s)))
      )
        set('decision', 'Décision directe', 1)
      else if (
        /soumet|service achat|chef qui|(?:direction|comite|cto) (?:valide|choisit|decide|tranche)|(?:devis|budget|choix).*(?:direction|comite)/.test(
          s,
        )
      )
        set('decision', 'Validation à plusieurs', 0.5)
      if (/ponctuel|unique|une seule fois|pas de suite|one[- ]shot|pas (?:de )?recurr/.test(s))
        set('repeat', 'Événement ponctuel', 0)
      else if (
        /chaque (?:an|mois|trimestre)|tous les (?:ans|mois|trimestres)|annuel|regulier|recurrent|mensuel|plusieurs fois/.test(
          s,
        )
      )
        set('repeat', 'Rendez-vous récurrent', 1)
      else if (/premiere edition|peut-etre.*(?:edition|an prochain)|envisage.*(?:suite|edition)/.test(s))
        set('repeat', 'Suite envisagée', 0.5)
    }
  }
  if (
    /budget (?:pas encore vote|non vote|a determiner)/.test(normalize(turns.map((t) => t.text).join(' '))) &&
    values.budget == null
  )
    set('budget', 'Pas encore voté')
  if ((gallery === 'participants' || gallery === 'gallery') && values.usage == null)
    set('usage', 'Communication ciblée', 0.5)
  for (const key of Object.keys(weights)) {
    if (key === 'usage' && gallery === 'cancelled') continue
    // Keep the financial scope and the signatory tied to explicit statements.
    if (key === 'budget' || key === 'decision') continue
    if (
      key === 'usage' &&
      !turns.some(
        (t) =>
          t.key === 'usage' ||
          /\b(?:publier|destin\w+|servir\w*|distribu\w*|diffus\w*|partager|visibilit\w*|utilis\w*|remettre|recevoir|montrer|envoy\w*)\b/.test(
            normalize(t.text),
          ),
      )
    )
      continue
    const level = observations[key]
    if (level && (!Object.hasOwn(facts, key) || facts[key] === 'À préciser')) {
      set(key, level, level === 'unknown' ? null : level === 'yes' ? 1 : level === 'partial' ? 0.5 : 0)
    }
  }
  const rows = questions.map(({ key, label }) => ({ label, points: values[key] ?? null, max: weights[key] }))
  const min = rows.reduce((sum, row) => sum + (row.points ?? 0), 0)
  const coverage = rows.reduce((sum, row) => sum + (row.points === null ? 0 : row.max), 0)
  const max = min + 100 - coverage
  const band = (n) => (n >= 80 ? 'A' : n >= 60 ? 'B' : n >= 40 ? 'C' : 'D')
  const canA = ['budget', 'team', 'decision'].every((k) => values[k] === 20) && values.timing !== 0
  const verdict = band(min) !== band(max) || (min >= 80 && !canA) ? 'À qualifier' : band(min)
  const explanation =
    values.budget === 0
      ? 'Adapter le périmètre à l’enveloppe disponible.'
      : values.timing === 0
        ? 'Revoir le délai de livraison.'
        : verdict === 'À qualifier'
          ? 'Les éléments disponibles ne permettent pas de fixer la priorité.'
          : 'Priorité estimée sur les éléments communiqués.'
  const intro =
    values.team === 20
      ? 'Une équipe peut couvrir les temps forts qui se déroulent en parallèle.'
      : 'Un premier échange permettra d’ajuster le reportage à ton événement.'
  return {
    facts,
    questions,
    verdict,
    explanation,
    intro,
    reference: tech ? 'dotAI / dotJS · Reportage' : 'Forum PHP · Reportage',
    score: { min, max, coverage, rows },
  }
}

const normalize = (text) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[’']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
const photoRules = {
  team: 'Scènes simultanées yes, renfort possible partial, personne seule no',
  usage:
    'Presse ou diffusion aux partenaires yes, galerie participants ou diffusion ciblée partial, privé no. Compter les sponsors ne précise aucun usage.',
  timing: 'Délai compatible yes, sur place partial, impossible no',
  budget:
    'Seulement le financement explicitement réservé à la prestation photo. Ignorer le budget de l’événement.',
  decision:
    'Choisit le photographe ou valide le devis yes, présente au comité partial, pas de contact décideur no. Le poste seul ne suffit pas.',
  repeat: 'Régulier yes, autre édition envisagée partial, ponctuel no',
}
const topics = {
  charbon: [
    // These are observations only. Never ask three separate questions to complete a score.
    ['incident', 'Incident', '', 'Incident ou interruption du travail. Indice à relever sans le demander.'],
    [
      'blocked',
      'Obstacle',
      '',
      'Le témoin n’avait pas la main pour intervenir. Indice à relever sans le demander.',
    ],
    ['accountable', 'Mise en cause', '', 'Le témoin a dû s’expliquer. Indice à relever sans le demander.'],
    [
      'response',
      'Réponse sur le moment',
      'Qu’est-ce que tu as répondu sur le moment ?',
      'Le témoin a déjà raconté ce qu’il a répondu quand on lui a demandé des comptes.',
    ],
    [
      'decision',
      'Décision',
      'À quel moment as-tu dû prendre une décision lourde ?',
      'Le point de départ, c’est un choix que tu as dû assumer.',
    ],
    [
      'gesture',
      'Geste métier',
      'Quel geste précis t’a coûté du temps ou un sacrifice ?',
      'Un geste de ton métier qui t’a coûté du temps ou un renoncement.',
    ],
    [
      'hidden',
      'Coulisses',
      'Qu’est-ce que les gens n’ont pas pu deviner en voyant le résultat ?',
      'Le geste est resté invisible du public ou du client.',
    ],
    [
      'risk',
      'Risque',
      'Sans donner de nom, que risques-tu si on te reconnaît en écoutant l’épisode ?',
      'Conséquence concrète de témoigner, indépendamment du choix de confidentialité.',
    ],
    [
      'trace',
      'Conséquence',
      'Depuis, qu’est-ce qui a changé pour les gens avec qui tu travailles ?',
      'Ce qui a changé pour l’équipe à cause de cette décision.',
    ],
  ],
  fissure: [
    [
      'angle',
      'Désaccord',
      'Qu’est-ce qui te ferait tirer une autre conclusion que Damien ?',
      'Divergence précise opposée à la conclusion choisie, pas un simple thème commun.',
    ],
    [
      'cost',
      'Coût',
      'Concrètement, qu’est-ce que défendre cette position t’a déjà coûté ?',
      'Perte réelle ou sacrifice déjà consenti pour défendre cette position.',
    ],
    ['scene', 'Scène', 'À quel moment ce désaccord a-t-il changé une décision ?', 'Une scène vécue.'],
  ],
  contenu: [
    [
      'affinity',
      'Affinité',
      'Qui veux-tu toucher et sur quel sujet ?',
      'Affinité éditoriale avec les professionnels de la tech et leurs métiers.',
    ],
    [
      'credibility',
      'Crédibilité',
      'Qu’est-ce que ces personnes doivent comprendre ou pouvoir vérifier ?',
      'Crédibilité technique, preuves et retours de terrain.',
    ],
    [
      'purchase',
      'Expérience',
      'La dernière fois que vous avez publié ce genre de contenu, comment vous vous y êtes pris ?',
      'Achat précédent de contenu ou budget explicitement absent.',
    ],
    [
      'duration',
      'Durée',
      'Tu envisages une collaboration régulière ou un seul contenu ?',
      'Collaboration dans la durée.',
    ],
  ],
  production: [
    [
      'goal',
      'Public',
      'À qui s’adresse le podcast et avec quelle idée veux-tu que les gens repartent ?',
      'Objectif et public du podcast.',
    ],
    [
      'block',
      'Production',
      'Pour quelle partie as-tu besoin de Damien, de la préparation au montage ?',
      'Besoin de production identifié.',
    ],
    ['when', 'Échéance', 'Quand voudrais-tu diffuser le premier épisode ?', 'Date souhaitée.'],
  ],
  accompagnement: [
    ['goal', 'Objectif', 'Tu aimerais écrire quoi, et pour qui ?', 'But et public du contenu.'],
    ['block', 'Difficulté', 'Qu’est-ce qui te retient pour le moment ?', 'Obstacle rencontré.'],
    ['when', 'Échéance', 'Tu as une échéance en tête ?', 'Date souhaitée.'],
  ],
}
const proof = {
  photo: ['Forum PHP et dotJS en images', '/photographie'],
  production: [
    'Écouter l’entretien avec OCCT',
    'https://podcasts.saletesincere.fr/@charbonwafer/episodes/charbon-les-petits-de-douai-qui-travaillent-avec-intel-et-amd',
  ],
  contenu: ['Le travail éditorial chez leboncoin tech', '/damien-cavailles'],
  accompagnement: [
    'Les articles de Damien chez WeLoveDevs',
    'https://welovedevs.com/author/damiencavailles/',
  ],
  webinar: ['Le webinaire avec Insitoo', 'https://insitoo.com/le-numerique-responsable/'],
}
function readFacts(path, story, episode, turns) {
  const answer = (key) => normalize(turns.find((t) => t.key === key)?.text || '')
  const facts = {}
  const has = (pattern) => pattern.test(story)
  const fact = (key, yes, no = false) => {
    if (no) facts[key] = false
    else if (yes) facts[key] = true
  }
  const generalAudience =
    /\b(?:candidats?|clients?|utilisateurs?|collaborateurs?|equipes?|salaries?|abonnes?|lecteurs?|partenaires?)\b/
  if (path === 'charbon') {
    const incident = has(
      /\b(?:panne|incident|a l arret|hors service|en rade|plus de (?:caisses?|courant|reseau)|impossible d encaisser|(?:prod(?:uction)?|service|serveur|systeme|reseau) (?:a saute|est tombee?|a plante|est bloquee?))\b/,
    )
    const blocked = has(
      /\b(?:seul(?:e|s|es)? [^.!?]{1,55} (?:a|ont|avait|avaient) (?:les droits|la main|l acces|l autorisation|la cle)|(?:je n (?:ai|avais)|j ai|j avais|on (?:n )?(?:a|avait)) pas (?:les droits|la main|acces|l acces|l autorisation|la cle)|sans (?:les droits|autorisation|acces)|il (?:me )?fallait (?:l accord|l autorisation))\b/,
    )
    const accountable = has(
      /\b(?:je (?:devais|dois)|j ai du|on m a demande de) (?:m expliquer|rendre des comptes|me justifier|repondre)|\b(?:m a demande (?:de |d )|(?:demande|exige) (?:a ce )?que je (?:lui |leur )?)(?:m expliqu|expliqu|justifi|rendre des comptes|me justifi)|\bon m a demande des (?:comptes|explications)/,
    )
    fact('incident', incident)
    fact('blocked', blocked)
    fact('accountable', accountable)
    fact(
      'response',
      /^(?:[«“"].{3,}[»”"]$|(?:qu |que |de |d ).{3,}|rien\b|j ai garde le silence)/.test(
        answer('response'),
      ) ||
        has(
          /\b(?:je (?:lui|leur) ai|j ai) (?:dit|repondu|explique|avoue|garde le silence)\b|\bje (?:lui|leur) ai demande (?:de |d )|\bje (?:n ai |ne (?:lui|leur) ai )rien (?:dit|repondu)\b/,
        ),
    )
    const decision = has(
      /\b(?:j ai|j avais|on a|nous avons|j ai du|j ai fait|j ai decide de) (?:fait |du )?(?:bloque|refuse|renonce|annule|arrete|coupe|ecarte|sacrifie|interrompu|retarde|repousse|suspendu|retire|jete|detruit|abandonne|licencie|interdit|reporte|stoppe|ferme|pris le risque de|dit non a)\b [^.!?]{4}/,
    )
    const invisible = has(
      /\b(?:personne (?:ne |n |ne l |n en |n a )|sans que|a l insu|en coulisses|en cuisine|invisibles?\b|en secret|a huis clos|passe inapercu|rien (?:vu|entendu|ne filtre)|le public (?:ignore|ne|n )|ne se (?:voit|voyait|sait|devine) pas)/,
    )
    const work = has(
      /\b(?:a la main|manuellement|un par un|une par une|ligne par ligne|image par image|plan par plan|point par point|refait|refaire|recousu|recontrole|recalibre|repare|recoupe|remonte|reverifie|reconstruit|ressoude|recale|reecrit|retrace|repris chaque|reprendre chaque|verifi\w* chaque|recommence|reparti de zero)\b/,
    )
    const effort = has(
      /\b(?:[0-9]+|une?|chaque|deux|trois|quatre|cinq|six|sept|huit|dix|plusieurs|des|toute la) (?:fois|passes?|essais?|heures?|jours?|nuits?|semaines?|mois|ans?|matins?|week[ -]?ends?|minutes?|soirees?)\b|\b(?:perdu du temps|pris du retard|tout refaire|tout recommencer|dans l urgence|a mes frais|sous pression|a la place de|coute (?:du temps|cher))\b/,
    )
    const exposure =
      /\b(?:si (?:j en parle|je (?:parle|raconte|temoigne|le dis|le raconte)|ca (?:sort|se sait)|on (?:me reconnait|l apprend))|en parler|le raconter|temoigner|ma prise de parole|je risque|je pourrais|je peux|me couterait|on risque|j y risque|on pourrait|on pourrait me)\b/
    const consequence =
      /\b(?:perdre|perds|perdrai|couter|couterait|perdrais|perdrait|perte de) (?:mon|ma|mes|le|la|les|ce|cette|ces|nos|une?|des|du) (?:seul |gros |principal |meilleur |dernier |deux |trois )?(?:clients?|emplois?|postes?|travail|contrats?|boulot|accreditation|carte|missions?|marche|place|revenus?|salaire|licence|equipe|confiance|mandat|acces|carriere)|\b(?:vire|licencie|poursuivi|poursuites|sanction\w*|licenciement|represailles|proces|plainte|blacklist\w*|placard|renvoi|rupture de contrat|retirerait mon|retirer mon)\b/
    const risk =
      story.split(/[.!?]/).some((part) => exposure.test(part) && consequence.test(part)) &&
      !has(/\b(?:aucun risque|ne risque rien|sans risque|ne (?:risque|peux|pourrais) pas|pas de risque)\b/)

    fact('decision', decision)
    fact('gesture', work && effort)
    fact('hidden', invisible)
    fact('risk', risk, has(/aucun risque|ne risque rien|sans risque|pas de risque/))
    fact(
      'trace',
      has(
        /(?:l equipe|mes collegues|on|nous) (?:a |ont |est |a du |avons |fait |travaille )|desormais |depuis,? (?:on |l equipe|nous )|nouvelle procedure/,
      ) && has(/equipe|collegues|desormais|depuis|procedure/),
    )
  } else if (path === 'fissure' && episode) {
    const views = {
      coding:
        /\b(?:delegu\w+|ia|claude|vibe coding)\b[^.!?]{0,80}\b(?:retrouve|redonne|augmente|davantage de|encore plus de)\b[^.!?]{0,18}\b(?:plaisir|satisfaction|fierte|envie)\b/,
      tokens:
        /\bsans (?:meme )?(?:relire|verifier|comprendre|validation|relecture)\b[^.!?]{0,80}\b(?:gagn\w* du temps|valeur|utile|producti\w+)\b/,
      orbit:
        /\b(?:chaleur|refroidissement|encombrement|espace disponible)\b[^.!?]{0,35}\b(?:n est pas un (?:obstacle|probleme)|ne pose (?:aucun|pas de) probleme)\b/,
      debt: /\b(?:dette|probleme|retard|cout|blocage|cause|origine)\b[^.!?]{0,68}\b(?:venait|vient|dans|est|reste|du|liee?|due?|avant tout|principalement|surtout)\b[^.!?]{0,27}\b(?:technique pur|technique avant|technique et non|code|architecture|dependances|logiciel|infrastructure|financement|comptabilite|langage|outillage|framework|base de donnees)|\b(?:code|architecture|dependances|technique)\b[^.!?]{0,32}(?:avant (?:le metier|la coordination)|plutot que|prime|cause|explique|suffi)|sans (?:changer|toucher a) l organisation/,
      water:
        /\b(?:vrai sujet|ce qui compte|je defends|priorite|il faut|decisif|enjeu|urgence|probleme)\b[^.!?]{0,70}\b(?:emissions? de co2|carbone|electricite|bassin|secheresse|nappe|saison|locale?|seuil|plafond|rationnement|moratoire|politique|penurie|interdi\w+)|(?:compar\w+|perimetres?|usages?) [^.!?]{0,32}ne [^.!?]{0,24}pas [^.!?]{6}/,
      trust:
        /(?:reprendre|repris|garder|reprends?|reprenais) (?:les commandes|la main|le controle)[^.!?]{0,32}\b(?:ne |n |perd|moins|aggrav|pire)|(?:delegu\w*|lacher prise|laisser faire|laiss\w* claude|renonc\w* au controle)[^.!?]{0,50}(?:confiance|retrouv\w*|rassur\w*)|confiance[^.!?]{0,34}(?:delegu\w*|lach\w*|laiss\w*|renonc\w*)/,
      other:
        /(?:l episode|le wafer|tu (?:dis|conclus|soutiens|avances|defends))[^.!?]{0,55}(?:que|qu |selon|conclut|dit|soutient|defend)[^.!?]{8,130}[.!?, ]+(?:mais |or |de mon cote|chez nous|pour moi|je (?:pense|defends|soutiens)|a l inverse|pourtant )[^.!?]{12}/,
    }
    const agrees = has(
      /je (?:partage|confirme) (?:entierement )?(?:ton|ta|la|le) (?:avis|conclusion|diagnostic)|je suis (?:tout a fait |entierement )?d accord|aucun desaccord|pas de desaccord|(?:dette|probleme) ne (?:vient|venait) pas du code/,
    )
    // An alternative measure answers the specific water question. The same words
    // in the opening opinion only identify a theme.
    const impact = answer('angle')
    const alternative =
      episode.id === 'water' &&
      /^(?:pour moi[ ,]+)?(?:c est |ce sont )?(?:la |le |les |l |du )?(?:emissions? de co2|co2|(?:empreinte |bilan |cout )?carbone|secheresse(?: locale)?|(?:consommation d )?(?:electricite|energie))[.! ]*$/.test(
        impact,
      )
    const angle =
      !agrees &&
      (alternative ||
        (views[episode.id] && has(views[episode.id])) ||
        has(views.other) ||
        has(
          /(?:je conteste|au contraire|a l inverse|je ne suis pas d accord|ma these est que)\b[^.!?]{0,80}\b(?:car|parce que|puisque|plutot que|alors que)\b[^.!?]{6}/,
        ))
    const lost = has(
      /\b(?:j ai|nous avons|on a|j y ai|j ai du|j avais) (?:perdu|refuse|quitte|sacrifie|abandonne|renonce a|du rendre) (?:[a-z0-9]+ ){0,4}(?:clients?|revenus?|primes?|contrats?|missions?|poste|emplois?|promotion|augmentations?|financement|salaire|mandat|euros?|budget|partenaires?|marche|subvention|mois|jours?|semaines?|heures?|nuits?|equipe|acces|responsabilites?)\b|(?:ca|cela|ce choix|cette position) (?:m a|nous a) coute (?:[0-9]+|mon |ma |mes |un |une |deux |trois |des |la |le )|(?:on m a|ils m ont|j ai ete|je me suis fait|mon employeur m a) (?:retire|ecarte|exclu|vire|licencie|sanctionne|refuse|mis au placard|demis)|\b(?:j ai demissionne|je perds (?:[0-9]+|des clients|des contrats|des missions)|j ai paye de ma poche)/,
    )
    const free = has(
      /\b(?:aucun cout|aucune consequence|rien (?:perdu|sacrifie)|rien coute|ne me coute rien|ne m a rien coute|sans consequence|pas (?:de|eu de) consequences?|pas de cout|aucun sacrifice|rien pour l instant|ne m a encore rien coute)\b/,
    )
    const cost = lost && !free
    const scene = has(
      /\b(?:en (?:reunion|comite|conseil|prod|production|revue|atelier)|pendant (?:la|le|une?) |ce (?:matin|jour|soir)|la veille|le jour ou|lors (?:de|du)|quand (?:j ai|on a|nous avons)|au moment (?:de|du|ou)|devant (?:mon|mes|la|le|les)|le lendemain)\b[^.!?]{8}/,
    )

    fact('angle', angle, agrees)
    fact('cost', cost, free)
    fact('scene', scene)
  } else if (path === 'contenu') {
    fact(
      'affinity',
      has(
        /developers?|developpeu|ingenieur|devops|open source|(?:public|equipes?|communaute|audience|conference|blog) tech\b|(?:pour|viser|toucher) (?:des|les|nos) (?:cto|pros de la tech)\b/,
      ),
    )
    if (!facts.affinity && generalAudience.test(answer('affinity'))) facts.affinity = 'partial'
    fact(
      'credibility',
      has(
        /(?:article|contenu|billet|sujet|webinaire|blog|preuve|detail|expertise|demonstration)s? techniques?|retour d experience|cas client|preuve|credibilite|expertise/,
      ),
    )
    fact(
      'purchase',
      story
        .split(/\b(?:j ai|on a|nous avons|ma boite a|mon equipe a) (?:deja )?/)
        .slice(1)
        .some((part) => part.search(editorialPurchase) === 0) ||
        (/(?:une?|notre) (?:agence|prestataire|freelance)\b/.test(answer('purchase')) &&
          /paye|finance|commande|externalise|fait appel/.test(answer('purchase')) &&
          !/ pour |frais|location|salle|traiteur/.test(answer('purchase'))),
      has(/aucun budget|sans budget|gratuit|pas de budget|jamais achete/),
    )
    fact(
      'duration',
      has(/chaque mois|regulier|mensuel|sur la duree|chaque semaine|trimestre/),
      has(/unique|ponctuel|un seul/),
    )
  } else {
    fact(
      'goal',
      generalAudience.test(answer('goal')) ||
        has(
          /(?<!travaille )(?<!bosse )pour (?:les|des|mes|nos|une?) |destine|visibilite|audience|linkedin|recruter/,
        ),
    )
    fact(
      'block',
      has(/peur|bloque|critiques|oser|mal a|probleme|montage|habillage|interview|enregistrement|relecture/),
    )
    fact(
      'when',
      has(
        /janvier|fevrier|mars|avril|mai\b|juin|juillet|aout|septembre|octobre|novembre|decembre|date|mois|semaine|20\d\d|echeance/,
      ),
    )
  }
  return facts
}

function qualify(path, turns, episode) {
  const observations = Object.assign({}, ...turns.map((t) => t.analysis?.facts))
  const story = normalize(turns.map((t) => t.text).join('. '))
  if (path === 'photo') {
    const report = photo(turns, observations)
    if (
      report.facts.team === 'Couverture en équipe' &&
      report.facts.timing === 'Livraison rapide à organiser'
    )
      report.intro =
        'Pour sortir une sélection sur place, prévois une personne qui trie les images pendant que le reste de l’équipe couvre les scènes.'
    return { ...report, proof: proof.photo }
  }
  const questions = topics[path].map(([key, label, text, rule]) => ({ key, label, text, rule, why: rule }))
  const facts = readFacts(path, story, episode, turns)
  for (const { key } of questions) {
    const level = observations[key]
    if (level && level !== 'partial' && !Object.hasOwn(facts, key))
      facts[key] = level === 'unknown' ? null : level === 'yes'
  }
  if (['charbon', 'fissure'].includes(path)) {
    const question = (key) => questions.find((q) => q.key === key)
    if (path === 'charbon') {
      for (const q of questions) if (!q.text) q.relevant = false
      const onSpot = facts.incident && facts.blocked && facts.accountable
      question('response').relevant = Boolean(onSpot)
      if (facts.incident && !facts.accountable)
        question('decision').text = 'Sur le moment, qu’est-ce qu’on attendait de toi ?'
      if (onSpot) {
        question('decision').relevant = false
        if (/\bdevant [^.!?]{0,60}\bmagasin\b/.test(story))
          question('response').text = 'Qu’est-ce que tu lui as répondu, devant tout le magasin ?'
        question('gesture').text = 'Qu’est-ce que tu as pu faire ensuite, malgré le blocage ?'
      }
      if (facts.gesture === false) question('hidden').relevant = false
    } else {
      if (facts.angle === false) question('scene').relevant = false
      if (episode?.id === 'water')
        question('angle').text =
          'À usage égal, quel impact de l’IA te paraît plus important que sa consommation d’eau ?'
    }
    return { facts, questions, ...editorialAssessment(path, facts, episode) }
  }
  const verdict =
    path === 'contenu'
      ? facts.affinity === false || /aucun budget|sans budget|gratuit|pas de budget/.test(story)
        ? 'C'
        : facts.affinity === true && facts.credibility && facts.purchase
          ? 'A'
          : 'B'
      : null
  const intro =
    path === 'production'
      ? 'Tu peux réserver un premier échange gratuit avec Damien, quel que soit ton budget.'
      : path === 'accompagnement'
        ? 'Damien peut reprendre avec toi un texte en cours ou travailler le premier jet.'
        : verdict === 'A'
          ? 'Ça correspond bien aux sujets que Damien traite avec les équipes tech.'
          : 'Tu peux partir d’un problème que ton public rencontre et d’un exemple vécu dans ton équipe.'
  return {
    facts,
    questions,
    verdict,
    intro,
    proof: proof[/webinaire|webinar/.test(story) ? 'webinar' : path],
  }
}
function evaluate(path, turns, episode) {
  const result = qualify(path, turns, episode)
  return ['charbon', 'fissure'].includes(path)
    ? result
    : commercialContext(
        path,
        result,
        turns.map((t) => ({ ...t, source: normalize(t.text || '') })),
        proof,
      )
}
export function interview(path, turns, { episode, extended = false } = {}) {
  const result = evaluate(path, turns, episode)
  const last = turns.at(-1)
  const previous = turns.length > 1 ? evaluate(path, turns.slice(0, -1), episode) : null
  const choice = chooseNext(turns, result, { extended, previous })
  const candidate = last?.analysis
  if (choice.next?.key === 'gesture') {
    const night = turns
      .map((t) => t.text)
      .join(' ')
      .match(/(?:deux|trois|quatre|cinq|six|plusieurs|\d{1,2}) (?:heures|nuits|jours|semaines)/i)
    if (night)
      choice.next = {
        ...choice.next,
        text:
          'Pendant ces ' + night[0].toLowerCase() + ', qu’as-tu fait que le public ne pouvait pas deviner ?',
      }
  }
  if (
    choice.next &&
    candidate?.question &&
    (!choice.next.categories || candidate.next === choice.next.key) &&
    choice.missing.some((q) => q.key === candidate.next)
  ) {
    choice.next = { ...choice.missing.find((q) => q.key === candidate.next), text: candidate.question }
  }
  return { ...result, ...choice }
}
export const privacy = [
  [
    'Public',
    'Damien peut citer ton nom. On entend ta voix naturelle.',
    'Tu peux citer mon nom et garder ma voix naturelle.',
  ],
  [
    'Anonyme',
    'Ton nom reste privé. On peut te reconnaître à ta voix.',
    'Je souhaite rester anonyme auprès du public et garder ma voix naturelle.',
  ],
  [
    'Anonymat renforcé (voix maquillée)',
    'Ton nom reste privé et ta voix est modifiée au montage.',
    'Je souhaite rester anonyme auprès du public et que ma voix soit maquillée.',
  ],
]
export const recipient = 'damien@saletesincere.fr'
export function proposal({ path, turns = [], privacy: level, episode, manual, recommend = false }) {
  const context = recommend
    ? 'J’aimerais te mettre en relation avec une personne pour ' +
      (path === 'fissure' ? 'Fissure' : 'Charbon') +
      ', si cette personne donne son accord.'
    : path === 'charbon'
      ? privacy[level]?.[2]
      : episode
        ? 'Je réagis à « ' + episode.title + ' ».'
        : null
  const text = manual ?? turns.map((t) => t.text.trim()).join('\n\n')
  return [/^(?:bonjour|salut|bonsoir|hello)\b/i.test(text) ? null : 'Bonjour Damien,', context, text]
    .filter(Boolean)
    .join('\n\n')
}
export function mailto(subject, body) {
  return (
    'mailto:' +
    recipient +
    '?subject=' +
    encodeURIComponent(subject.replace(/[\n\r]/g, ' ').toWellFormed()) +
    '&body=' +
    encodeURIComponent(body.replace(/\r\n?|\n/g, '\r\n').toWellFormed())
  )
}
export { chooseNext }
