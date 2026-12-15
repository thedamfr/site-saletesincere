// Summaries of the author's public episode notes, checked against
// https://podcasts.saletesincere.fr/@charbonwafer/feed.xml on 2026-12-15.
// Keep the matching local. A visitor's words never become part of a URL.
const base = 'https://podcasts.saletesincere.fr/@charbonwafer/episodes/'

export const episodes = Object.freeze(
  [
    {
      id: 'debt',
      title: 'Claude va payer toutes vos dettes',
      url: base + 'claude-va-payer-toutes-vos-dettes',
      conclusion:
        'Même si Claude réécrit le code, la dette la plus chère reste dans les règles métier mal définies et la coordination entre équipes.',
    },
    {
      id: 'trust',
      title: 'Personne ne monte dans un avion piloté par Claude',
      url: base + 'personne-ne-monte-dans-un-avion-pilote-par-claude',
      conclusion:
        'Quand Claude écrit le code, la confiance repose sur une équipe qui comprend le logiciel, le teste et sait reprendre les commandes.',
    },
    {
      id: 'water',
      title: "Wafer - ChatGPT consomme de l'eau",
      url: base + 'wafer-chatgpt-consomme-de-leau',
      conclusion:
        'Pour comparer l’empreinte en eau de Google et de ChatGPT, il faut préciser ce qu’on mesure et le service que chacun rend.',
    },
    {
      id: 'orbit',
      title: "Les Datacentres dans l'espace c'est complètement stupide.",
      url: base + 'les-datacentres-dans-lespace-cest-completement-stupide',
      conclusion:
        'Un centre de données en orbite doit évacuer sa chaleur par rayonnement et partager un espace limité avec les autres satellites.',
    },
    {
      id: 'tokens',
      title: 'Les pyramides de tokens',
      url: base + 'les-pyramides-de-tokens',
      conclusion:
        'La valeur apparaît quand quelqu’un comprend la réponse générée, la vérifie et en fait quelque chose dans son travail.',
    },
    {
      id: 'coding',
      title: 'Ce métier est devenu chiant',
      url: base + 'ce-metier-est-devenu-chiant',
      conclusion:
        'Passé le plaisir des débuts, déléguer le code à l’IA peut entamer la satisfaction du travail accompli et brouiller la reconnaissance du mérite.',
    },
  ].map(Object.freeze),
)

const topics = {
  debt: [
    'dette',
    'dettes',
    'legacy',
    'refactoring',
    'refactorisation',
    'regles metier',
    'coordination entre equipes',
  ],
  trust: [
    'confiance',
    'reprendre les commandes',
    'reprendre la main',
    'pilote automatique',
    'avion pilote',
    'pilote un avion',
    'piloter un avion',
    'deleguer a claude',
  ],
  water: [
    'eau',
    'secheresse',
    'prelevements d eau',
    'empreinte hydrique',
    'stress hydrique',
    'nappe phreatique',
  ],
  orbit: [
    'orbite',
    'orbital',
    'spacex',
    'starlink',
    'satellites',
    'vide spatial',
    /\b(?:data ?cent(?:er|re)s?|centres? de donnees|serveurs?) dans l espace\b(?! (?:disponible|libre|public|disque|de stockage|de travail|restant|prevu|reserve)\b)/,
  ],
  tokens: [
    'tokens',
    'pyramide de tokens',
    'valeur des tokens',
    'productivite de l ia',
    'gigawatts',
    'world models',
  ],
  coding: [
    'vibecoding',
    'vibe coding',
    'plaisir de coder',
    'plaisir a coder',
    'plaisir de programmer',
    'plaisir de developper',
    'fatigue cognitive',
    'merite du developpeur',
  ],
}

function normalize(text) {
  return (
    ' ' +
    text
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim() +
    ' '
  )
}

// A broad environmental claim can suggest a listening lead, never a conclusion.
// Use it only when the visitor hasn't identified a more specific episode.
function relatedTopic(query) {
  const ai =
    /\b(?:ia|chat ?gpt|claude|llms?|intelligence artificielle|modeles? de langage|data ?cent(?:ers?|res?)|centres? de donnees)\b/
  if (!ai.test(query)) return
  const footprint =
    /\b(?:pollution|polluantes?|polluants?|ecologi\w*|environnement\w*|co2|carbone|climat\w*|emissions? de gaz|energivores?|electricite|consommation d energie)\b/
  const pollution =
    /\bpollu(?:e|ent|er)\b(?! (?:mon|ma|mes|nos|les?|la|des?|ton|ta|tes|notre|un|une) (?:fil|flux|reseau|boite|mur|mail|web|code|internet|resultat|recherche|contenu|feed|discussion|conversation|debat))/
  if (footprint.test(query) || pollution.test(query)) return 'water'
  if (/\b(?:productivite|producti(?:fs?|ves?)|gain de temps)\b/.test(query)) return 'tokens'
}

export function suggestEpisodes(text) {
  if (typeof text !== 'string' || !text.trim()) return []
  const query = normalize(text)
  const matches = episodes
    .map((episode) => {
      const direct = text.includes(episode.url) || query.includes(normalize(episode.title))
      const hits = topics[episode.id].filter((term) =>
        typeof term === 'string' ? query.includes(' ' + term + ' ') : term.test(query),
      ).length
      return { episode, direct, hits }
    })
    .filter(({ direct, hits }) => direct || hits)
    .sort((a, b) => Number(b.direct) - Number(a.direct) || b.hits - a.hits)
    .slice(0, 3)
    .map(({ episode }) => episode)
  if (matches.length) return matches
  const related = relatedTopic(query)
  return episodes.filter((episode) => episode.id === related)
}

const ready = 'Il y a un épisode'
const promising = 'Il y a quelque chose à creuser'
const missing = 'On n’a pas encore trouvé l’angle'

function charbonAssessment({ decision, gesture, hidden, risk, trace, incident, blocked, accountable }) {
  const points =
    Number(decision === true) +
    Number(gesture === true) +
    Number(gesture === true && hidden === true) +
    2 * Number(risk === true)
  // A scene can stand on its own. Never add it to the points for the same events.
  const scene = incident === true && blocked === true && accountable === true
  const interest = Math.max(points, scene ? 3 : 0) || null
  const story = scene || decision === true || gesture === true
  const absent = [decision, gesture, hidden, risk].includes(false)
  const verdict = interest === 5 ? ready : story && !absent ? promising : missing

  let explanation
  if (risk === false)
    explanation = 'Tu ne signales aucun risque particulier à raconter publiquement cette histoire.'
  else if (scene && points < 3)
    explanation = 'On te demande des comptes alors que tu n’as pas la main pour régler le problème.'
  else if (decision !== true)
    explanation = 'Le point de départ serait une décision difficile que tu as dû prendre dans ton travail.'
  else if (gesture !== true)
    explanation =
      risk === true
        ? 'Entre ta décision et le risque de la raconter, il manque encore le geste métier.'
        : 'Il reste à comprendre le geste que cette décision t’a demandé en coulisses.'
  else if (hidden !== true)
    explanation =
      hidden === false
        ? 'Le geste que tu décris était visible du public et on cherche ce qui lui a échappé.'
        : 'On sait ce que le geste t’a coûté et il reste à comprendre ce qui a échappé au public.'
  else if (risk !== true)
    explanation = 'Ton geste est passé inaperçu et le risque que tu prendrais en le racontant reste inconnu.'
  else
    explanation =
      trace === true
        ? 'Le geste passé inaperçu, ses traces dans l’équipe et le risque de témoigner donnent un fil à l’entretien.'
        : 'Ta décision, le geste invisible qu’elle a exigé et le risque de le raconter donnent un fil à l’entretien.'
  return { interest, verdict, explanation }
}

function fissureAssessment({ angle, cost, scene }, episode) {
  const confirmed = episodes.some(
    ({ id, title, url, conclusion }) =>
      episode === id ||
      (episode?.id === id &&
        episode.title === title &&
        episode.url === url &&
        episode.conclusion === conclusion),
  )
  if (!confirmed) {
    return {
      interest: null,
      verdict: missing,
      explanation: 'Après écoute, confirme l’épisode auquel tu veux répondre pour obtenir une estimation.',
    }
  }

  const interest = 1 + 2 * Number(angle === true) + 2 * Number(cost === true)
  const verdict = interest === 5 ? ready : angle === true && cost !== false ? promising : missing
  let explanation
  if (angle !== true)
    explanation =
      angle === false
        ? 'Tu ne signales pas de désaccord de fond avec la conclusion de cet épisode.'
        : 'Il reste à préciser ce que ton expérience change à la conclusion de cet épisode.'
  else if (cost === false)
    explanation = 'Tu expliques ton désaccord et tu précises que le défendre ne t’a rien coûté.'
  else if (cost !== true)
    explanation = 'Ton désaccord est clair et il reste à comprendre ce que cette position t’a coûté.'
  else
    explanation =
      scene === true
        ? 'La scène que tu décris illustre ton désaccord avec l’épisode et le prix que tu as payé pour défendre ta position.'
        : 'Tu peux raconter ton désaccord avec l’épisode et le prix que tu as payé pour défendre ta position.'
  return { interest, verdict, explanation }
}

// Pass only the episode confirmed by the visitor, never an automatic suggestion.
export function editorialAssessment(path, facts = {}, episode = null) {
  if (path === 'charbon') return charbonAssessment(facts)
  if (path === 'fissure') return fissureAssessment(facts, episode)
  return { interest: null, verdict: '', explanation: '' }
}
