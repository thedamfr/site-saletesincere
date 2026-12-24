import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import Handlebars from 'handlebars'

const handlebars = Handlebars.create()
handlebars.registerHelper('eq', (left, right) => left === right)
handlebars.registerPartial('header', await readFile(new URL('../../server/views/partials/header.hbs', import.meta.url), 'utf8'))
handlebars.registerPartial('footer', await readFile(new URL('../../server/views/partials/footer.hbs', import.meta.url), 'utf8'))

const render = handlebars.compile(await readFile(new URL('../../server/views/podcast.hbs', import.meta.url), 'utf8'))

test('podcast provides a main landmark, platform navigation and a home link', () => {
  const html = render({})
  assert.match(html, /href="#contenu"/)
  assert.match(html, /<main id="contenu"/)
  assert.match(html, /href="\/" aria-label="Accueil Saleté Sincère"/)
  assert.match(html, /id="plateformes"[^>]*aria-labelledby="platform-title"/)
})

test('episode play button has an accessible name', () => {
  const html = render({ episodeData: { season: 3, episode: 1, title: 'Exemple', audioUrl: 'https://example.com/audio.mp3' } })
  assert.match(html, /<button id="playBtn-3-1"\s+type="button" aria-label="Lire l’épisode"/)
})

test('the podcast keeps its cover and credits the host photo even without a feed', () => {
  const html = render({})
  assert.match(html, /<img[^>]+src="\/images\/charbon-wafer-cover\.png"/)
  const photo = html.match(/<figure\b.*?<\/figure>/s)?.[0] ?? ''
  assert.match(photo, /<img[^>]+src="\/images\/damien-devday-\d+\.webp"/)
  assert.match(photo, /<figcaption>.*© .*Lio Photography — Lionel Van Nuffel.*<\/figcaption>/s)
})

test('episode page leads with its own title without the podcast hero', () => {
  const html = render({ episodeData: { season: 3, episode: 2, title: 'Titre de l’épisode' } })
  assert.doesNotMatch(html, /class="podcast-hero"/)
  assert.doesNotMatch(html, /damien-devday|Lio Photography/)
  assert.match(html, /<h1[^>]*>Titre de l’épisode<\/h1>/)
})

test('episode page displays its RSS cover alongside its own title and player', () => {
  const html = render({
    episodeData: {
      season: 3, episode: 2, title: 'Titre de l’épisode',
      image: 'https://media.example/episode-cover.jpg',
      audioUrl: 'https://media.example/episode.mp3'
    }
  })
  const content = html.slice(html.indexOf('<main'))
  assert.match(content, /<img[^>]+src="https:\/\/media\.example\/episode-cover\.jpg"[^>]+alt="Jaquette de l'épisode Titre de l’épisode"[^>]+class="podcast-episode-cover"/)
  assert.match(content, /<h1[^>]*>Titre de l’épisode<\/h1>/)
  assert.match(content, /id="playBtn-3-2"/)
})

test('episode page without an RSS cover does not render a broken image', () => {
  const html = render({episodeData: {season: 3, episode: 2, title: 'Sans jaquette'}})
  assert.doesNotMatch(html, /class="podcast-episode-cover"/)
  assert.match(html, /<h1[^>]*>Sans jaquette<\/h1>/)
})

test('podcast introduction renders escaped RSS description', () => {
  const html = render({ podcastDescription: { paragraphs: ['Description RSS <script>test</script>'] } })
  assert.match(html, /Description RSS &lt;script&gt;test&lt;\/script&gt;/)
  assert.doesNotMatch(html, /laboratoire éditorial/)
})

test('long descriptions provide a native disclosure with the full escaped text', () => {
  const description = {
    preview: 'Un aperçu court', expandable: true,
    paragraphs: ['Un aperçu court et sa suite complète.', 'Dernier paragraphe <script>test</script>.']
  }
  for (const data of [
    { podcastDescription: description },
    { popularEpisode: { description } },
    { episodeData: { title: 'Épisode' }, episodeDescription: description }
  ]) {
    const html = render(data)
    assert.match(html, /<details class="podcast-description"/)
    assert.match(html, /<summary>[\s\S]*Un aperçu court…[\s\S]*Voir plus[\s\S]*Voir moins[\s\S]*<\/summary>/)
    assert.match(html, /<p>Dernier paragraphe &lt;script&gt;test&lt;\/script&gt;\.<\/p>/)
    assert.doesNotMatch(html, /<details class="podcast-description" open/)
  }
})
