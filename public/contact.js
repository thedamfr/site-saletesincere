import { interview, mailto, privacy, proposal, recipient } from './contact-qualification.js?v=3'
import { availability, askLocal, guard } from './contact-model.js'
import { episodes, suggestEpisodes } from './contact-editorial.js'
const root = document.querySelector('[data-contact]')
const panel = document.getElementById('dialogue')
const verification = root.dataset.verification === 'enabled'
const subjects = {
  photo: 'Reportage photo ou vidéo',
  contenu: 'Partenariat éditorial',
  production: 'Production de podcast',
  accompagnement: 'Coaching ou rédaction en chef',
  charbon: 'Une histoire pour Charbon',
  fissure: 'Un débat pour Fissure',
  direct: 'Premier contact',
}
const openings = {
  photo: 'Quel événement veux-tu raconter en images ?',
  contenu: 'Quel projet as-tu en tête ?',
  production: 'Parle-moi du podcast que tu veux produire.',
  accompagnement: 'Qu’aimerais-tu publier ?',
  charbon: 'Qu’est-ce qu’on n’a pas vu en cuisine ?',
  fissure: 'Sur quoi veux-tu me faire changer d’avis ?',
}
const commercial = ['contenu', 'photo', 'production', 'accompagnement']
const contactReasons = [
  ['en parler ensemble', 'J’aimerais qu’on prenne un moment pour en discuter.'],
  ['avoir une idée du tarif', 'Tu pourrais me donner une idée de tes tarifs ?'],
  ['connaître tes disponibilités', 'Quelles sont tes prochaines disponibilités ?'],
]
const escape = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const button = (key, label, style = 'link') =>
  '<button type="button" class="' + style + '" data-action="' + key + '">' + escape(label) + '</button>'
const choice = (key, title, desc) =>
  '<button type="button" class="choice" data-action="' +
  key +
  '"><strong>' +
  escape(title) +
  '</strong><span>' +
  escape(desc) +
  '</span></button>'
const actions = (...items) => '<div class="actions">' + items.join('') + '</div>'
const note = (text) => '<p class="muted">' + escape(text) + '</p>'
const textBox = (title, value = '', rows = 4) =>
  '<label>' +
  escape(title) +
  '<textarea id="message" rows="' +
  rows +
  '" spellcheck="false" maxlength="1800" autocomplete="off">' +
  escape(value) +
  '</textarea></label>'
const metric = (detail) => document.dispatchEvent(new CustomEvent('contact:metric', { detail }))
const stop = () => button('skip', 'Passer et préparer le mail', 'secondary')
const manual = () => button('manual', 'Formulaire simple')
const linkOut = (title, url) =>
  '<a target="_blank" rel="noopener noreferrer" href="' + escape(url) + '">' + escape(title) + ' ↗</a>'
let state
let modelStatus = 'unavailable'
let operation
const view = () => interview(state.path, state.turns, { episode: state.episode, extended: state.extended })
function reset(path, stage = 'start') {
  operation?.abort()
  operation = null
  state = {
    path,
    stage,
    turns: [],
    requests: [],
    pending: '',
    mode: 'auto',
    email: '',
    issue: '',
    verified: false,
  }
  render(false)
}
function open() {
  const entry = location.hash.substring(1)
  if (entry === 'charbon') reset(entry, 'privacy')
  else if (entry === 'fissure') reset(entry)
  else if (entry === 'formulaire') reset('direct', 'form')
  else if (entry === 'recommandation') reset('direct', 'reference')
  else if (entry === 'podcast') reset('direct', 'podcast')
  else if (['photographie', 'production', 'projet', 'accompagnement', 'contenu'].includes(entry))
    reset({ photographie: 'photo', projet: 'contenu' }[entry] || entry)
  else reset('direct', 'home')
}

function directions() {
  const podcasts =
    choice(
      'charbon',
      'Charbon',
      'Tu racontes ce qui s’est passé en cuisine au boulot et que le client n’a jamais vu dans l’assiette.',
    ) +
    choice(
      'fissure',
      'Fissure',
      'Tu viens avec une thèse et tu essaies de me faire changer d’avis. Je te pose des questions pour voir si elle tient.',
    )
  const isHome = state.stage === 'home'
  return (
    '<h2>' +
    (isHome ? 'Tu veux me parler de quoi ?' : 'Charbon &amp; Wafer') +
    '</h2>' +
    (isHome
      ? choice('project', 'Un projet ensemble', 'Reportage, production de podcast, contenu ou coaching.')
      : '') +
    (isHome ? '<div class="kicker">Charbon &amp; Wafer</div>' : '') +
    '<div class="choices">' +
    podcasts +
    '</div>' +
    actions(button('reference', 'Je recommande quelqu’un'), manual())
  )
}
function privacyPicker() {
  return (
    '<label class="muted">Diffusion de l’épisode<select id="privacy">' +
    privacy
      .map(
        ([label], i) =>
          '<option value="' +
          i +
          '"' +
          (state.privacy === i ? ' selected' : '') +
          '>' +
          escape(label) +
          '</option>',
      )
      .join('') +
    '</select></label>'
  )
}
function aiOptions() {
  if (modelStatus === 'available')
    return note('L’IA de ton navigateur lit ta réponse sur cet appareil. Tu peux aussi écrire directement.')
  if (['downloading', 'downloadable'].includes(modelStatus))
    return '<label class="check"><input type="checkbox" id="download">Utiliser l’IA du navigateur et autoriser le téléchargement du modèle sur cet appareil</label>'
  return note(
    'L’IA en français n’est pas disponible sur cet appareil. On peut avancer avec des questions guidées.',
  )
}
function opening() {
  const { path, pending } = state
  const project = commercial.includes(path)
  const picker = project
    ? '<label>Ton projet<select id="project">' +
      commercial
        .map(
          (k) =>
            '<option value="' +
            k +
            '" ' +
            (k === path ? 'selected' : '') +
            '>' +
            escape(subjects[k]) +
            '</option>',
        )
        .join('') +
      '</select></label>'
    : ''
  const source =
    path === 'fissure'
      ? '<label>Un épisode en tête ?<select id="episode"><option value="">Trouver à partir de mon opinion</option>' +
        episodes
          .map(
            (e) =>
              '<option value="' +
              e.id +
              '"' +
              (state.selected === e.id ? ' selected' : '') +
              '>' +
              escape(e.title) +
              '</option>',
          )
          .join('') +
        '</select></label>'
      : ''
  const hint =
    path === 'charbon'
      ? 'Sans nom ni détail qui permette de reconnaître quelqu’un.'
      : path === 'fissure'
        ? 'Explique ta position avec tes mots.'
        : 'Quelques phrases suffisent.'
  return (
    picker +
    source +
    '<h2>' +
    openings[path] +
    '</h2>' +
    textBox(hint, pending) +
    aiOptions() +
    actions(button('reply', 'Commencer l’échange →', 'primary'), manual()) +
    (!project ? button('reference', 'Je recommande quelqu’un') : '')
  )
}
function match() {
  const hits = state.selected
    ? episodes.filter((e) => e.id === state.selected)
    : suggestEpisodes(state.pending)
  const water = !state.selected && hits[0]?.id === 'water'
  const renderEpisode = (e) =>
    '<article class="proof"><h3>' +
    escape(e.title) +
    '</h3><p>' +
    escape(e.conclusion) +
    '</p>' +
    '<a data-episode href="' +
    escape(e.url) +
    '" target="_blank" rel="noopener noreferrer">Écouter l’épisode ↗</a>' +
    button('confirm-' + e.id, 'Après écoute, je confirme', 'secondary') +
    '</article>'
  return (
    '<h2>' +
    (water
      ? 'Tu pensais à l’eau que consomme l’IA ?'
      : hits.length
        ? 'C’est cette conclusion que tu contestes ?'
        : 'Quelle idée veux-tu remettre en question ?') +
    '</h2>' +
    note(
      water
        ? 'Ce Wafer parle de l’eau. Si tu pensais plutôt aux émissions de carbone ou à l’énergie, tu peux préciser ton idée ou écrire directement à Damien.'
        : hits.length
          ? 'Vérifie après écoute. Un sujet en commun ne suffit pas pour conclure à un désaccord.'
          : 'Je n’ai pas trouvé d’épisode assez proche. Tu peux préciser ce que tu ferais différemment ou joindre un lien dans ton mail.',
    ) +
    (state.turns.length
      ? note(
          'Changer d’épisode ou continuer sans confirmer remplace ton ancien brouillon. Seule ta nouvelle thèse sera reprise.',
        )
      : '') +
    hits.map(renderEpisode).join('') +
    '<details><summary>Choisir une autre écoute</summary><div class="stack">' +
    episodes
      .filter((e) => !hits.includes(e))
      .map(renderEpisode)
      .join('') +
    '</div></details>' +
    actions(
      button('unmatched', 'Préparer le mail sans confirmer', 'secondary'),
      button('revise', 'Préciser mon idée'),
    )
  )
}
function assessment(result) {
  if (!state.turns.length || state.recommend || state.usedForm) return ''
  if (result.proof)
    return (
      '<div class="proof">' +
      (result.verdict === 'A' && state.path === 'photo'
        ? '<strong>Ton projet se prête bien à un reportage en équipe.</strong>'
        : '') +
      '<p>' +
      escape(result.intro) +
      '</p>' +
      linkOut(...result.proof) +
      '</div>'
    )
  if (!Number.isInteger(result.interest)) return ''
  const delta =
    Number.isInteger(state.before) && state.before !== result.interest
      ? ' · avant ' + state.before + '/5'
      : ''
  return (
    '<div class="score"><b data-score="' +
    result.interest +
    '">' +
    result.interest +
    '/5</b><div>' +
    note('Intérêt estimé pour Damien' + delta) +
    '<h3>' +
    escape(result.verdict) +
    '</h3></div></div><p>' +
    escape(result.explanation) +
    '</p>'
  )
}
function recap() {
  return (
    '<details><summary>Relire et corriger mes réponses</summary>' +
    state.turns
      .map(
        (t, i) =>
          '<div class="stack">' +
          (t.question ? note(t.question) : '') +
          '<p>' +
          escape(t.text) +
          '</p>' +
          button('edit-' + i, 'Modifier') +
          '</div>',
      )
      .join('') +
    '</details>'
  )
}
function dialogue() {
  const result = view()
  const last = state.turns.at(-1)
  let body = '<blockquote class="bubble">' + escape(last.text) + '</blockquote>' + assessment(result)
  if (result.needsConsent) {
    body +=
      '<div class="question"><h2>On continue ?</h2><p>' +
      escape(result.missing[0].why) +
      '</p></div>' +
      actions(
        button('extend', 'Oui, on continue', 'primary'),
        button('skip', 'Préparer le mail maintenant', 'secondary'),
      )
  } else {
    const gate = state.mode === 'ai' && !state.verified
    body +=
      '<div class="question">' +
      note('Tu peux en rester là ou répondre à une question de plus.') +
      '<h2 id="question">' +
      escape(result.next.text) +
      '</h2></div>'
    if (gate && verification)
      body +=
        actions(button('continue', 'Continuer avec l’IA', 'primary'), stop()) +
        note('Pour continuer avec l’IA, tu vérifieras ton adresse une seule fois.')
    else {
      if (gate)
        body += note('La vérification par mail est indisponible. Tu peux continuer en mode guidé, sans IA.')
      body +=
        '<textarea id="message" aria-labelledby="question" placeholder="Ta réponse…" rows="3" maxlength="1800" spellcheck="false" autocomplete="off">' +
        escape(state.pending) +
        '</textarea>' +
        actions(button('reply', gate ? 'Répondre sans IA' : 'Répondre', 'primary'), stop())
    }
  }
  return body + recap() + manual()
}
function verificationStep() {
  const sent = Boolean(state.challenge)
  const email =
    '<label>Ton adresse e-mail<input id="email" type="email" required maxlength="254" autocomplete="email" value="' +
    escape(state.email) +
    '"></label>'
  const code =
    '<p>Le code envoyé à ' +
    escape(state.email) +
    ' est valable dix minutes.</p><label>Code à six chiffres<input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required></label>'
  return (
    '<h2>Pour continuer, vérifie ton adresse e-mail.</h2>' +
    (sent ? code : email) +
    note(
      'Seule la vérification passe par le site et son prestataire d’envoi. Ton récit reste sur ton appareil. Aucune inscription à une liste.',
    ) +
    (sent
      ? actions(
          button('verify', 'Vérifier', 'primary'),
          button('request', 'Renvoyer le code'),
          button('change', 'Changer d’adresse'),
        )
      : button('request', 'Recevoir mon code', 'primary')) +
    actions(button('guided', 'Continuer sans IA'), stop(), manual())
  )
}
function form() {
  if (!state.manualEdited) composeForm()
  return (
    '<h2>Écrire directement à Damien</h2>' +
    '<fieldset class="stack"><legend>Tu souhaites…</legend>' +
    contactReasons
      .map(
        ([label], i) =>
          '<label class="check"><input type="checkbox" value="' +
          i +
          '" ' +
          (state.requests.includes(i) ? 'checked' : '') +
          '>' +
          escape(label) +
          '</label>',
      )
      .join('') +
    '</fieldset>' +
    (state.manualEdited && state.turns.length
      ? note('Ton texte personnalisé est conservé. Si tu as corrigé une réponse, vérifie aussi le message.')
      : '') +
    textBox('Ton message', state.manual, 7) +
    actions(
      button('prepare', 'Préparer le mail', 'primary'),
      state.from ? button('back', 'Revenir à l’échange') : '',
    )
  )
}
// The witness controls disclosure with the selector, independently of any free-text edits.
function messageWithDisclosure() {
  return [state.draft, privacy[state.privacy]?.[2]].filter(Boolean).join('\n\n')
}
function editor() {
  return (
    '<h2>Ton mail à Damien</h2>' +
    assessment(state.turns.length ? view() : {}) +
    note('À ' + recipient) +
    '<label>Objet<input id="subject" maxlength="160" autocomplete="off" value="' +
    escape(state.subject) +
    '"></label>' +
    '<label>Message<textarea rows="9" spellcheck="false" id="body" autocomplete="off">' +
    escape(state.draft) +
    '</textarea></label>' +
    (state.privacy === undefined
      ? ''
      : '<p>Mention ajoutée à ton mail</p><p id="disclosure">' + escape(privacy[state.privacy][2]) + '</p>') +
    actions(
      '<a class="primary" id="mailto" href="' +
        escape(mailto(state.subject, messageWithDisclosure())) +
        '">Ouvrir ma messagerie ↗</a>',
    ) +
    '<details><summary>Rien ne s’ouvre ou le texte est coupé ?</summary>' +
    note('Écris à ' + recipient + ' depuis ton application.') +
    button('copy', 'Copier le message') +
    '<p id="copied" role="status"></p></details>' +
    (state.turns.length && !state.usedForm ? recap() : '')
  )
}
function content() {
  switch (state.stage) {
    case 'home':
    case 'podcast':
      return directions()
    case 'reference':
      return (
        '<h2>Pour quel format veux-tu recommander quelqu’un ?</h2><p>Choisis le format. La personne pourra ensuite donner son accord, ses coordonnées et ses conditions. Garde son identité pour toi.</p>' +
        actions(
          button('refer-charbon', 'Un témoin pour Charbon', 'secondary'),
          button('refer-fissure', 'Un débat pour Fissure', 'secondary'),
        )
      )
    case 'privacy':
      return (
        '<h2>Comment veux-tu témoigner ?</h2><p>Damien connaît et vérifie ton identité en privé. C’est toi qui choisis ce que le public saura.</p><div class="choices">' +
        privacy.map(([label, desc], i) => choice('privacy-' + i, label, desc)).join('') +
        '</div>' +
        note('Même avec une voix maquillée, certains détails peuvent te rendre reconnaissable.') +
        button('reference', 'Je recommande quelqu’un')
      )
    case 'start':
      return opening()
    case 'match':
      return match()
    case 'question':
      return dialogue()
    case 'verification':
      return verificationStep()
    case 'form':
      return form()
    case 'finish':
      return editor()
    case 'thinking':
      return (
        '<h2>Je relis ta réponse sur cet appareil…</h2>' +
        note('Tu peux interrompre l’analyse et garder ton texte.') +
        button('cancel', 'Continuer en mode guidé', 'secondary')
      )
    case 'edit':
      return (
        '<h2>Corriger ma réponse</h2>' +
        textBox('Tes mots', state.turns[state.index].text) +
        actions(button('save', 'Reprendre', 'primary'), button('undo', 'Annuler'))
      )
  }
}
function render(focus = true) {
  const top =
    state.stage !== 'home'
      ? '<div class="row topic"><div class="kicker">' +
        escape(
          state.recommend ? 'Mise en relation' : state.path === 'direct' ? 'Contact' : subjects[state.path],
        ) +
        '</div>' +
        button('reset', 'Recommencer') +
        '</div>'
      : ''
  const privacyUI = state.privacy !== undefined && state.stage !== 'thinking' ? privacyPicker() : ''
  panel.innerHTML =
    top +
    privacyUI +
    (state.notice ? note(state.notice) : '') +
    content() +
    (state.issue ? '<p role="alert" class="error">' + escape(state.issue) + '</p>' : '')
  if (focus) {
    panel.focus({ preventScroll: true })
    if (
      panel.getBoundingClientRect().top < 0 ||
      panel.getBoundingClientRect().top > window.innerHeight * 0.55
    )
      panel.scrollIntoView({ block: 'start' })
    document.getElementById('announcer').textContent = panel.querySelector('h2')?.textContent || ''
  }
}
const get = (id) => document.getElementById(id)
function finish({ manual = false } = {}) {
  const s = state
  s.usedForm = manual
  s.subject =
    s.customSubject ??
    (s.recommend
      ? 'Une mise en relation pour ' + (s.path === 'charbon' ? 'Charbon' : 'Fissure')
      : subjects[s.path])
  if (manual && s.stage === 'form') s.draft = s.manual
  else if (s.customDraft !== undefined) {
    s.draft = s.customDraft
    s.notice =
      'Tes corrections du mail sont conservées. Ajoute les nouvelles précisions que tu veux partager.'
  } else
    s.draft = proposal({
      ...s,
      privacy: undefined,
      manual: manual ? s.manual : undefined,
    })
  s.email = ''
  s.challenge = null
  s.stage = 'finish'
  render()
}
function advance() {
  const result = view()
  if (!result.next && !result.needsConsent) return finish()
  state.stage = 'question'
  render()
}
function clearDraft() {
  state.customDraft = undefined
  state.customSubject = undefined
  state.draft = undefined
  state.manual = undefined
  state.manualEdited = false
  state.requests = []
  state.inserted = undefined
  state.before = undefined
  state.suspended = undefined
}
function stopReply(index) {
  if (Number.isInteger(index)) {
    // A withdrawn answer can also be present in later turns, a manual draft or its subject.
    // Never reconstruct a redacted message from the original history.
    const edited = state.customDraft !== undefined || state.manualEdited
    state.turns = edited ? [] : state.turns.slice(0, index)
    if (!state.turns.length) state.episode = null
    clearDraft()
    state.pending = ''
    state.waiting = null
    state.notice = 'Réponse retirée. Relis le message avant de l’envoyer.'
  }
  return finish()
}
async function submit(turn, index) {
  const s = state
  const check = guard(turn.text)
  if (check === 'stop') return stopReply(index)
  if (check !== 'ok') {
    s.issue = 'Revenons à ta demande. Parle-moi de ton projet ou de ton idée pour le podcast.'
    s.pending = turn.text
    return render()
  }
  const editing = Number.isInteger(index)
  const turns = editing ? s.turns.map((t, i) => (i === index ? turn : t)) : [...s.turns, turn]
  const first = !s.turns.length
  if (!first && !editing && s.turns.length === 1) metric('continue')
  const useAI = s.mode === 'ai' && (first || s.verified)
  if (useAI) {
    const request = new AbortController()
    operation = request
    s.waiting = { turn, index }
    const prior = s.stage
    s.stage = 'thinking'
    render()
    try {
      const context = {
        path: s.path,
        turns: editing ? turns.slice(0, index + 1) : turns,
        episode: s.episode,
        questions: view().questions,
      }
      const analysis = await askLocal(context, { allowDownload: s.download, signal: request.signal })
      if (state !== s || request.signal.aborted) return
      if (analysis.status === 'stop') return stopReply(index)
      if (analysis.status === 'offTopic') {
        s.stage = prior
        s.issue =
          'Cette réponse semble sortir du sujet. Précise le lien avec ta demande ou écris directement à Damien.'
        return render()
      }
      turn.analysis = analysis
    } catch {
      if (state !== s || request.signal.aborted) return
      s.mode = 'guided'
      s.notice =
        'L’IA locale n’a pas pu lire cette réponse. Tes mots sont conservés ici, on continue en mode guidé.'
    } finally {
      if (operation === request) operation = null
    }
  }
  s.before = first ? undefined : view().interest
  s.turns = turns
  const suspended = s.suspended
  s.pending = editing && suspended && view().next?.key === suspended.key ? suspended.value : ''
  s.suspended = undefined
  s.waiting = null
  advance()
}
function reply() {
  const s = state
  const value = get('message').value.trim()
  if (!value) {
    get('message').focus()
    return
  }
  s.pending = value
  if (s.stage === 'start') {
    s.download = get('download')?.checked === true
    s.mode = s.download || modelStatus === 'available' ? 'ai' : 'guided'
    if (s.path === 'fissure' && guard(value) === 'ok') {
      s.selected = get('episode').value
      s.stage = 'match'
      return render()
    }
    return submit({ key: 'intro', text: value })
  }
  const q = view().next
  if (!s.verified) s.mode = 'guided'
  return submit({ key: q.key, question: q.text, text: value })
}
function composeForm() {
  const s = state
  const text = [...s.turns.map((t) => t.text), s.pending].filter(Boolean).join('\n\n')
  const initial =
    s.customDraft ??
    (text || s.requests.length ? proposal({ path: s.path, episode: s.episode, manual: text }) : '')
  const existing = initial.split('\n')
  s.inserted = new Set(s.requests.map((i) => contactReasons[i][1]).filter((line) => !existing.includes(line)))
  s.manual = [initial, [...s.inserted].join('\n')].filter(Boolean).join('\n\n')
}
function updateRequests(input) {
  const field = get('message')
  const s = state
  s.requests = [...panel.querySelectorAll('fieldset input:checked')].map((el) => Number(el.value))
  if (!s.manualEdited) composeForm()
  else {
    // Only undo intact lines we inserted. Never rebuild a visitor's edits from the interview.
    const lines = field.value.split('\n')
    const sentence = contactReasons[Number(input.value)][1]
    if (input.checked && !lines.includes(sentence)) {
      s.inserted.add(sentence)
      if (!field.value.trim()) lines.splice(0, lines.length, 'Bonjour Damien,', '')
      lines.push(sentence)
    } else if (!input.checked && s.inserted.delete(sentence) && lines.includes(sentence)) {
      lines.splice(lines.lastIndexOf(sentence), 1)
    }
    s.manual = lines.join('\n')
  }
  field.value = s.manual
  get('announcer').textContent = 'Message mis à jour.'
}
function saveForm() {
  state.manual = get('message').value.trim()
}
async function identify(action) {
  const s = state
  const sending = action === 'request'
  const input = get(sending ? 'email' : 'code')
  if (input && !input.reportValidity()) return
  if (sending && input) s.email = input.value.trim()
  const params = sending ? { email: s.email } : { challenge: s.challenge, code: input.value.trim() }
  const request = new AbortController()
  operation = request
  const timeout = setTimeout(() => request.abort(), 12000)
  panel.querySelectorAll('button').forEach((button) => (button.disabled = true))
  try {
    const res = await fetch('/api/contact/' + (sending ? 'code' : 'verify'), {
      method: 'POST',
      mode: 'same-origin',
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      referrer: location.origin + '/',
      referrerPolicy: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: request.signal,
    })
    const data = await res.json()
    if (state !== s) return
    if (res.status === 429)
      s.issue =
        'Trop de tentatives. Réessaie dans ' +
        (Number(res.headers.get('Retry-After')) || 60) +
        ' secondes ou continue sans IA.'
    else if (res.status === 400)
      s.issue = sending
        ? 'Vérifie ton adresse.'
        : 'Code incorrect ou expiré. Réessaie ou demande un autre code.'
    else if (!res.ok) throw new Error('Verification unavailable')
    else if (sending && typeof data.challenge === 'string') s.challenge = data.challenge
    else if (!sending && data.verified === true) {
      s.verified = true
      s.email = ''
      s.challenge = null
      s.stage = 'question'
      metric('verified')
    } else throw new Error('Invalid response')
  } catch {
    if (state !== s) return
    s.issue = 'La vérification ne répond pas. Tu peux reprendre en mode guidé ou préparer ton mail.'
  } finally {
    clearTimeout(timeout)
    if (operation === request) operation = null
  }
  if (state === s) render()
}
function syncDraft(changed) {
  state.draft = get('body').value
  state.subject = get('subject').value
  if (changed === 'body') state.customDraft = state.draft
  if (changed === 'subject') state.customSubject = state.subject
  get('mailto').href = mailto(state.subject, messageWithDisclosure())
  get('copied').textContent = ''
}
function changePrivacy(level) {
  state.privacy = level
  if (state.stage === 'finish') {
    get('disclosure').textContent = privacy[level][2]
    syncDraft()
  }
}
function selectEpisode(episode) {
  const s = state
  if (s.turns.length && (!episode || episode !== s.episode)) {
    clearDraft()
    s.turns = []
    s.extended = false
    if (!s.verified) s.mode = 'guided'
    s.notice =
      'Ton nouveau brouillon repart de ta thèse. Les précisions sur l’autre épisode ont été retirées.'
  }
  s.episode = episode
}
async function act(action) {
  const s = state
  if (operation && !['cancel', 'reset'].includes(action)) return
  const [op, key] = action.split('-')
  s.issue = ''
  switch (op) {
    case 'reset':
      return reset('direct', 'home')
    case 'project':
      return reset('contenu')
    case 'charbon':
      return reset('charbon', 'privacy')
    case 'fissure':
      return reset('fissure')
    case 'reference':
      return reset('direct', 'reference')
    case 'refer':
      s.recommend = true
      s.path = key
      return finish()
    case 'privacy':
      s.privacy = Number(key)
      s.stage = 'start'
      break
    case 'reply':
      return reply()
    case 'revise':
      s.stage = s.turns.length ? 'edit' : 'start'
      break
    case 'confirm': {
      const episode = episodes.find((e) => e.id === key)
      if (!episode) return
      selectEpisode(episode)
      return submit({ key: 'intro', text: s.pending }, s.turns.length ? 0 : undefined)
    }
    case 'unmatched':
      selectEpisode(null)
      s.turns = [{ key: 'intro', text: s.pending }]
      return finish()
    case 'cancel': {
      operation?.abort()
      s.mode = 'guided'
      const { turn, index } = s.waiting
      operation = null
      return submit(turn, index)
    }
    case 'skip':
      return finish()
    case 'extend':
      s.extended = true
      return advance()
    case 'continue':
      metric('continue')
      s.stage = 'verification'
      break
    case 'request':
    case 'verify':
      return identify(op)
    case 'change':
      s.challenge = null
      s.email = ''
      break
    case 'guided':
      s.mode = 'guided'
      s.email = ''
      s.challenge = null
      return advance()
    case 'manual':
      s.from = s.stage
      if (get('message')) s.pending = get('message').value
      s.stage = 'form'
      break
    case 'prepare':
      saveForm()
      if (!s.manual) {
        s.issue = 'Coche une case ou écris un message pour préparer ton mail.'
        render()
        return get('message').focus()
      }
      s.customDraft = undefined
      return finish({ manual: true })
    case 'back':
      saveForm()
      s.stage = s.from || 'home'
      break
    case 'edit':
      s.index = Number(key)
      s.fromEdit = s.stage
      s.suspended = get('message') ? { key: view().next?.key, value: get('message').value } : undefined
      s.stage = 'edit'
      break
    case 'undo':
      s.pending = s.suspended?.value ?? ''
      s.suspended = undefined
      s.stage = s.fromEdit
      break
    case 'save': {
      const value = get('message').value.trim()
      if (!value) {
        get('message').focus()
        return
      }
      if (s.path === 'fissure' && s.index === 0 && guard(value) === 'ok') {
        s.selected = ''
        s.pending = value
        s.stage = 'match'
        return render()
      }
      const old = s.turns[s.index]
      return submit({ key: old.key, question: old.question, text: value }, s.index)
    }
    case 'copy': {
      const area = get('body')
      try {
        await navigator.clipboard.writeText(messageWithDisclosure())
        if (area.isConnected) get('copied').textContent = 'Message copié.'
      } catch {
        if (area.isConnected) {
          area.select()
          get('copied').textContent =
            state.privacy === undefined
              ? 'Le texte est sélectionné. Copie-le depuis ton clavier.'
              : 'Copie le texte puis la mention de diffusion qui suit.'
        }
      }
      return
    }
    default:
      return
  }
  render()
}
panel.addEventListener('click', (event) => {
  if (event.target.closest('#mailto')) metric('mail')
  const button = event.target.closest('button[data-action]')
  if (button) act(button.dataset.action)
})
panel.addEventListener('input', (event) => {
  if (['body', 'subject'].includes(event.target.id)) syncDraft(event.target.id)
  if (state.stage === 'form' && state.issue) {
    state.issue = ''
    panel.querySelector('[role="alert"]')?.remove()
  }
  if (state.stage === 'form' && event.target.id === 'message') {
    state.manualEdited = true
    const lines = event.target.value.split('\n')
    for (const sentence of state.inserted) if (!lines.includes(sentence)) state.inserted.delete(sentence)
  }
})
panel.addEventListener('change', (event) => {
  const id = event.target.id
  if (state.stage === 'form' && event.target.type === 'checkbox') updateRequests(event.target)
  if (id === 'project') {
    state.pending = get('message').value
    state.path = event.target.value
    render(false)
    get('project').focus()
  }
  if (id === 'privacy') changePrivacy(Number(event.target.value))
})
panel.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.isComposing) return
  if (event.target.id === 'code') act('verify')
  if (event.target.id === 'email') act('request')
})
window.addEventListener('hashchange', open)
window.addEventListener('pagehide', () => {
  if (state.turns.length && state.stage !== 'finish') metric('abandon')
  operation?.abort()
})
window.addEventListener('pageshow', (event) => {
  if (event.persisted) open()
})
open()
availability().then((value) => {
  modelStatus = value
  if (state.stage === 'start' && get('message')?.value === '' && !panel.contains(document.activeElement))
    render(false)
})

// Agents can only populate a fresh draft. There is deliberately no read, mail or OTP tool.
async function enableAgent() {
  const registry = document.modelContext || navigator.modelContext
  if (!registry?.registerTool) return
  const levels = ['public', 'anonymous', 'masked']
  const formats = [...commercial, 'charbon', 'fissure']
  await registry.registerTool({
    name: 'prepare_contact',
    description:
      'Sur demande de la personne, préparer dans cet onglet un brouillon à relire. Aucun envoi. Pour Charbon, obtenir le choix de diffusion du témoin avant tout récit. Pour une recommandation, passer par le lien de mise en relation.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['format', 'message'],
      properties: {
        format: { type: 'string', enum: formats },
        message: { type: 'string', minLength: 1, maxLength: 1800 },
        privacy: {
          type: 'string',
          enum: levels,
          description: 'Charbon uniquement. public, anonymous ou masked pour une voix maquillée.',
        },
      },
    },
    execute: async (input) => {
      if (operation || !['home', 'podcast'].includes(state.stage))
        return { error: 'Laisse la personne reprendre la main.' }
      if (
        !input ||
        !formats.includes(input.format) ||
        Object.keys(input).some((k) => !['format', 'message', 'privacy'].includes(k)) ||
        typeof input.message !== 'string' ||
        input.message.length > 1800 ||
        !input.message.trim() ||
        guard(input.message) !== 'ok'
      )
        return { error: 'Vérifie le format et le message.' }
      if (input.format === 'charbon' ? !levels.includes(input.privacy) : input.privacy !== undefined)
        return { error: 'Vérifie le choix de confidentialité avec la personne.' }
      state.path = input.format
      if (state.path === 'charbon') state.privacy = levels.indexOf(input.privacy)
      state.manual = input.message.trim()
      finish({ manual: true })
      return { prepared: true, instruction: 'La personne relit et envoie son mail elle-même.' }
    },
  })
}
enableAgent().catch(() => {}) // HTML and public guides still work if the browser refuses registration.
