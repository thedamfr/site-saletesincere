// Offline fixtures for the contact preview. Never sent to a model or the server.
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
    if (q.relevant === false || asked.has(q.key) || Object.hasOwn(facts, q.key) || seen.has(q.key))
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
    const learned = questions.some(({ key }, i) => {
      if (!before && key !== last.key) return false
      if (score?.rows) {
        const value = score.rows[i]?.points
        return value != null && value !== before?.score?.rows?.[i]?.points
      }
      if (points) {
        const j = { decision: 0, gesture: 1, risk: 2, angle: 1, cost: 2 }[key]
        return points[j] > (before?.points?.[j] ?? 0)
      }
      return (
        Object.hasOwn(facts, key) &&
        !Object.hasOwn(before?.facts || {}, key) &&
        !(unknown && key === last.key)
      )
    })
    if (!learned) return choice(unknown ? 'unknown' : 'stalled')
  }
  if (count >= 3 && options.extended !== true) return choice('consent')
  return choice('ask', active || missing[0])
}
function photo(turns) {
  const questions = [
    [
      'team',
      'Équipe',
      'Quels moments faudra-t-il couvrir en même temps ?',
      'Les lieux et les horaires qui se chevauchent déterminent la taille de l’équipe.',
      ['Deux scènes et un atelier en parallèle.', 'Une seule salle, une personne suffit.'],
    ],
    [
      'usage',
      'Usages',
      'À qui serviront les images en priorité ?',
      'Ça change les moments à saisir et les formats à livrer.',
      ['La presse et nos sponsors.', 'Un album interne pour les collègues.'],
    ],
    [
      'timing',
      'Faisabilité',
      'Quand te faudra-t-il les premières images ?',
      'Une livraison pendant l’événement demande de prévoir du temps de sélection sur place.',
      ['Une sélection le soir même.', 'La semaine suivante, sans urgence.'],
    ],
    [
      'budget',
      'Budget',
      'Quelle enveloppe HT envisages-tu pour le reportage ?',
      'Même une fourchette aide à proposer une couverture réaliste. Tu peux aussi passer.',
      ['Environ 3 000 € HT.', 'Le budget est encore en arbitrage.'],
      true,
    ],
    [
      'decision',
      'Décision',
      'Comment se fera le choix du photographe ?',
      'Ça aide à préparer la bonne proposition pour la personne qui tranche.',
      ['Je valide directement le devis.', 'Je soumets une sélection à ma direction.'],
    ],
    [
      'repeat',
      'Récurrence',
      'Est-ce un rendez-vous régulier ou une édition unique ?',
      'Une série peut gagner à garder le même regard d’une édition à l’autre.',
      ['On le fait tous les ans.', 'C’est une édition unique.'],
    ],
  ].map(([key, label, text, why, examples, extra = false]) => ({ key, label, text, why, examples, extra }))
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
      if (/uniquement (?:en )?interne|album (?:prive|interne)|usage prive|souvenir/.test(s))
        set('usage', 'Album interne ou privé', 0)
      else if (/presse|sponsors?|partenaires?|campagne|medias?|communication externe|publication/.test(s))
        set('usage', 'Diffusion externe', 1)
      else if (/reseaux|linkedin|instagram|communication|site (?:web|internet)|interne|newsletter/.test(s))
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
      const amount =
        s.match(/\b(\d+(?:[,.]\d+)?)\s*(k)?\s*(?:€|euros?\b|eur\b|ht\b|ttc\b)/) ||
        ((key === 'budget' || hints.budget.test(s)) &&
          s.match(/(?:^|budget\D*|enveloppe\D*|environ )(\d+(?:[,.]\d+)?)\s*(k)?\s*$/))
      if (
        /arbitrage|budget (?:a valider|en discussion|en cours|a negocier|pas encore valide)|enveloppe (?:a valider|en discussion)/.test(
          s,
        )
      )
        set('budget', 'En arbitrage', 0.5)
      else if (/pas de budget|aucun budget|reportage gratuit|photographe benevole/.test(s))
        set('budget', 'Sans enveloppe prévue', 0)
      else if (amount) {
        const euros = Number(amount[1].replace(',', '.')) * (amount[2] ? 1000 : 1)
        if (/ttc/.test(s)) set('budget', 'Montant TTC communiqué')
        else if (euros >= 2000 && !/moins de 2000|<\s*2000/.test(s))
          set('budget', 'À partir de 2 000 € HT', 1)
        else set('budget', 'Sous 2 000 € HT', 0)
      }
      if (/pas (?:moi qui|de pouvoir|la main)|ne decide pas|aucun acces|simple relais/.test(s))
        set('decision', 'Contact indirect', 0)
      else if (
        /je (?:valide|decide|signe|choisis|tranche)|moi qui (?:valide|decide|signe|choisis)|decisionnaire|nous (?:validons|decidons|signons)/.test(
          s,
        )
      )
        set('decision', 'Décision directe', 1)
      else if (/soumet|direction|comite|validation|valider le devis|service achat|chef qui/.test(s))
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
function editorial(path, turns, episode) {
  const clean = (text) =>
    String(text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[’']/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  const answers = turns.filter((t) => !t.skip && t.text).map((t) => clean(t.text))
  const story = answers.join('. ')
  const has = (pattern) => pattern.test(story)
  const facts = {}
  const questions = []
  function ask(key, label, text, why, examples, fact, extra = false) {
    questions.push({ key, label, text, why, examples, extra })
    const answer = turns.find((t) => t.key === key)
    if (fact) facts[key] = fact
    else if (answer) facts[key] = answer.skip ? 'Non précisé' : 'À préciser'
  }
  function result(enough, promising, reason, intro) {
    const verdict = enough
      ? 'Il y a un épisode'
      : promising
        ? 'Il y a quelque chose à creuser'
        : 'On n’a pas encore trouvé l’angle'
    return { facts, questions, verdict, explanation: reason, intro, reference: null }
  }
  if (path === 'charbon') {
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
    const gesture = work && invisible && effort
    const exposure = has(
      /\b(?:si (?:j en parle|je (?:parle|raconte|temoigne|le dis|le raconte)|ca (?:sort|se sait)|on (?:me reconnait|l apprend))|en parler|le raconter|temoigner|ma prise de parole|je risque|je pourrais|je peux|me couterait|on risque|j y risque|on pourrait|on pourrait me)\b/,
    )
    const consequence = has(
      /\b(?:perdre|perds|perdrai|couter|couterait|perdrais|perdrait|perte de) (?:mon|ma|mes|le|la|les|ce|cette|ces|nos|une?|des|du) (?:seul |gros |principal |meilleur |dernier |deux |trois )?(?:clients?|emplois?|postes?|travail|contrats?|boulot|accreditation|carte|missions?|marche|place|revenus?|salaire|licence|equipe|confiance|mandat|acces|carriere)|\b(?:vire|licencie|poursuivi|poursuites|sanction\w*|licenciement|represailles|proces|plainte|blacklist\w*|placard|renvoi|rupture de contrat|retirerait mon|retirer mon)\b/,
    )
    const risk =
      exposure &&
      consequence &&
      !has(/\b(?:aucun risque|ne risque rien|sans risque|ne (?:risque|peux|pourrais) pas|pas de risque)\b/)
    ask(
      'decision',
      'Décision',
      'Qu’est-ce que tu as dû trancher, et qu’est-ce que ça a changé pour les gens qui travaillaient avec toi ?',
      'Une décision vécue donne un point de départ au récit.',
      [
        'J’ai refusé de livrer la veille de la sortie. Toute l’équipe a dû rester.',
        'On a jeté le premier tirage et repoussé l’ouverture de deux jours.',
      ],
      decision && 'Une décision difficile à assumer',
    )
    ask(
      'gesture',
      'Geste métier',
      work && effort
        ? 'Qu’est-ce que le public ne pouvait pas deviner en voyant le résultat ?'
        : work && invisible
          ? 'Qu’est-ce que ce geste t’a demandé en temps ou en renoncements ?'
          : 'Quel geste t’a coûté du temps ou un sacrifice sans que le public s’en aperçoive ?',
      'Ce qui a disparu du résultat final peut être le cœur de l’histoire.',
      [
        'Deux nuits à refaire les raccords à la main. Personne ne l’a vu.',
        'J’ai repris chaque soudure pendant huit heures. Tout est invisible une fois refermé.',
      ],
      gesture && 'Un geste exigeant est resté invisible au public',
    )
    ask(
      'risk',
      'Risque à en parler',
      'Sans donner de nom ni de détail identifiable, qu’est-ce que tu risques en racontant ça ?',
      'Tu peux rester vague ou passer cette question. Le choix de l’anonymat t’appartient.',
      ['Si j’en parle, je risque de perdre mon client principal.', 'Je ne risque rien à en parler.'],
      risk
        ? 'Un risque concret est lié au fait de témoigner'
        : has(/aucun risque|ne risque rien|sans risque|pas de risque/) && 'Aucun risque signalé',
      true,
    )
    const enough = decision && gesture && risk
    if (
      enough &&
      has(/\bdocumentaire\b/) &&
      !has(/\b(?:equipe|collegues|validation|planning|habitudes|procedure|desormais|depuis)\b/)
    ) {
      ask(
        'trace',
        'Conséquence',
        'Après ce montage, qu’est-ce qui a changé pour ton équipe ?',
        'Le récit tient déjà. Une dernière scène pourrait montrer ce que cette décision a changé en coulisses.',
        [
          'Depuis, l’équipe fait une validation du son avant chaque diffusion.',
          'On a ajouté une journée de montage au planning.',
        ],
      )
    }
    const reason = enough
      ? 'La décision, le geste que personne n’a vu et le risque à le raconter donnent un fil à l’entretien.'
      : !decision
        ? 'Il manque le moment où tu as dû trancher et en assumer les conséquences.'
        : !gesture
          ? 'On cherche encore ce que cette décision a coûté en coulisses et que le public n’a pas vu.'
          : 'Le geste est là. On ne sait pas encore ce qui serait en jeu en le racontant.'
    const points = [Number(decision), Number(work && effort) + Number(gesture), 2 * Number(risk)]
    return {
      ...result(
        enough,
        decision || gesture || risk || (work && effort),
        reason,
        'Vérifie ce que je peux transmettre à Damien et enlève tout détail que tu préfères garder pour l’entretien.',
      ),
      points,
      scores: [1, 2, 2],
      work,
      effort,
      invisible,
    }
  }

  const prompts = {
    debt: [
      'Si on gardait la même équipe et la même organisation, qu’est-ce que ton histoire changerait à la lecture de la dette technique ?',
      'Chez nous, la dette venait du code. On a changé le moteur sans toucher à l’organisation et les retards ont disparu.',
    ],
    water: [
      'Une fois les usages et les périmètres précisés, qu’est-ce qui changerait encore ta conclusion sur l’eau ?',
      'Même à usage égal, le vrai sujet reste la sécheresse locale. Je défends un seuil par bassin.',
    ],
    trust: [
      'Qu’est-ce qui t’a redonné confiance dans ton travail avec Claude, et où ton expérience diverge-t-elle de celle racontée dans le Wafer ?',
      'Reprendre les commandes ne m’a pas redonné confiance. C’est en déléguant davantage à Claude que je l’ai retrouvée.',
    ],
    other: [
      'Quelle conclusion de l’épisode veux-tu déplacer, et qu’est-ce qui te conduit ailleurs ?',
      'L’épisode conclut que la taille de l’équipe bloque les décisions. De mon côté, c’est le pouvoir de veto qui a tout changé.',
    ],
  }
  const [prompt, example] = prompts[episode] || prompts.other
  const views = {
    debt: /\b(?:dette|probleme|retard|cout|blocage|cause|origine)\b[^.!?]{0,68}\b(?:venait|vient|dans|est|reste|du|liee?|due?|avant tout|principalement|surtout)\b[^.!?]{0,27}\b(?:technique pur|technique avant|technique et non|code|architecture|dependances|logiciel|infrastructure|financement|comptabilite|langage|outillage|framework|base de donnees)|\b(?:code|architecture|dependances|technique)\b[^.!?]{0,32}(?:avant (?:le metier|la coordination)|plutot que|prime|cause|explique|suffi)|sans (?:changer|toucher a) l organisation/,
    water:
      /\b(?:vrai sujet|ce qui compte|je defends|priorite|il faut|decisif|enjeu|urgence|probleme)\b[^.!?]{0,70}\b(?:bassin|secheresse|nappe|saison|locale?|seuil|plafond|rationnement|moratoire|politique|penurie|interdi\w+)|(?:compar\w+|perimetres?|usages?) [^.!?]{0,32}ne [^.!?]{0,24}pas [^.!?]{6}/,
    trust:
      /(?:reprendre|repris|garder|reprends?|reprenais) (?:les commandes|la main|le controle)[^.!?]{0,32}\b(?:ne |n |perd|moins|aggrav|pire)|(?:delegu\w*|lacher prise|laisser faire|laiss\w* claude|renonc\w* au controle)[^.!?]{0,50}(?:confiance|retrouv\w*|rassur\w*)|confiance[^.!?]{0,34}(?:delegu\w*|lach\w*|laiss\w*|renonc\w*)/,
    other:
      /(?:l episode|le wafer|tu (?:dis|conclus|soutiens|avances|defends))[^.!?]{0,55}(?:que|qu |selon|conclut|dit|soutient|defend)[^.!?]{8,130}[.!?, ]+(?:mais |or |de mon cote|chez nous|pour moi|je (?:pense|defends|soutiens)|a l inverse|pourtant )[^.!?]{12}/,
  }
  const agrees = has(
    /je (?:partage|confirme) (?:entierement )?(?:ton|ta|la|le) (?:avis|conclusion|diagnostic)|je suis (?:tout a fait |entierement )?d accord|aucun desaccord|pas de desaccord|(?:dette|probleme) ne (?:vient|venait) pas du code/,
  )
  const angle = !agrees && Boolean(prompts[episode]) && (has(views[episode]) || has(views.other))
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
  ask(
    'angle',
    'Désaccord',
    prompt,
    'Un autre point de vue peut changer la question posée par l’épisode.',
    [example, 'Je comprends la conclusion et je n’ai pas encore de contre-exemple.'],
    angle && 'Une autre explication face à celle de l’épisode',
  )
  ask(
    'cost',
    'Coût de la position',
    'Qu’est-ce que défendre cette position t’a déjà coûté, concrètement ?',
    'Ce qui a changé pour toi distingue une conviction vécue d’une opinion.',
    [
      'J’ai perdu un contrat en refusant de revenir sur cette position.',
      'Pour le moment, ça ne m’a rien coûté.',
    ],
    cost ? 'Une conséquence déjà vécue' : free && 'Aucun coût déclaré',
  )
  ask(
    'scene',
    'Scène vécue',
    'Tu te souviens du moment où ce désaccord a changé une décision ?',
    'Une scène concrète peut aider Damien à ouvrir la conversation.',
    [
      'En comité de direction, j’ai refusé de signer le plan.',
      'Le lendemain, on m’a retiré la responsabilité du projet.',
    ],
    scene && 'Une scène pour ouvrir le récit',
    true,
  )
  const enough = angle && cost
  const reason = !episode
    ? 'Il reste à écouter et confirmer l’épisode auquel tu veux répondre.'
    : enough
      ? 'Ton point de vue déplace la conclusion de l’épisode et tu peux raconter ce qu’il t’a coûté.'
      : !angle
        ? 'Il manque une autre lecture précise de la conclusion de l’épisode.'
        : 'Le désaccord est là. Il reste à comprendre ce que cette position t’a déjà coûté.'
  return {
    ...result(
      enough,
      angle || cost,
      reason,
      'Vérifie que le désaccord avec l’épisode et ses conséquences pour toi sont fidèles à ce que tu veux raconter.',
    ),
    points: episode ? [1, 2 * Number(angle), 2 * Number(cost)] : null,
    scores: [1, 2, 2],
  }
}

function editorialExamples() {
  return [
    {
      id: 'charbon-edit',
      path: 'charbon',
      label: 'Deux nuits de montage',
      opening:
        'J’ai bloqué la diffusion la veille de la sortie. J’ai passé deux nuits à refaire les raccords à la main. À l’antenne, personne ne l’a entendu. Si j’en parle, je risque de perdre mon seul client.',
      episode: null,
    },
    {
      id: 'charbon-career',
      path: 'charbon',
      label: 'Un parcours à présenter',
      opening: 'J’aimerais parler de mon parcours dans la tech et présenter notre nouveau produit.',
      episode: null,
    },
    {
      id: 'fissure-debt',
      path: 'fissure',
      label: 'Le contrat perdu',
      opening:
        'Chez nous, la dette venait du code. On a changé le moteur sans toucher à l’organisation et les retards ont disparu. En comité, j’ai défendu cette lecture. J’ai perdu un contrat en refusant de revenir dessus.',
      episode: 'debt',
    },
    {
      id: 'fissure-free',
      path: 'fissure',
      label: 'Un désaccord sans conséquence',
      opening:
        'Je retrouve confiance en déléguant davantage à Claude. Reprendre les commandes me faisait perdre confiance. Pour l’instant, ça ne m’a rien coûté.',
      episode: 'trust',
    },
  ]
}
function business(path, turns) {
  const words = turns
    .filter((t) => !t.skip)
    .map((t) => t.text)
    .join(' ')
    .toLowerCase()
  const facts = {}
  const questions = [
    [
      'goal',
      'Objectif',
      'Tu aimerais publier quoi, et pour qui ?',
      'Le format dépend des personnes que tu veux toucher.',
      ['Un billet pour mes pairs sur LinkedIn.', 'Un article pour des développeurs.'],
      /billet|article|linkedin|écrire|publier/,
    ],
    [
      'block',
      'Difficulté',
      'Qu’est-ce qui te retient pour le moment ?',
      'L’accompagnement peut porter sur le premier jet ou la relecture.',
      ['J’ai peur des critiques.', 'Je bloque sur le plan.'],
      /peur|bloque|critiques|oser|mal à|problème/,
    ],
    [
      'when',
      'Échéance',
      'Tu as une échéance en tête ?',
      'On peut partir de cette date pour caler la relecture.',
      ['Au mois de mai.', 'Pas de date prévue.'],
      /janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|date|mois|semaine/,
    ],
  ].map(([key, label, text, why, examples, rule]) => {
    if (rule.test(words)) facts[key] = 'Renseigné'
    return { key, label, text, why, examples }
  })
  return {
    questions,
    facts,
    verdict: 'Accompagnement',
    explanation: 'Le coaching ne demande pas de note.',
    intro:
      'On peut travailler le premier billet ensemble, du choix de l’angle à la relecture avant publication.',
    reference: 'WeLoveDevs · Articles signés',
  }
}
export { chooseNext, photo, editorial, editorialExamples, business }
