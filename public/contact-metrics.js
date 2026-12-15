// One page view, even when several links invite the visitor to the same offer.
;(() => {
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') return
  const sent = new Set()
  function record(event, offer) {
    const key = event + ':' + (offer || '')
    if (sent.has(key)) return
    sent.add(key)
    fetch('/api/contact/metrics', {
      method: 'POST',
      mode: 'same-origin',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event, offer }),
    }).catch(() => {}) // Never delay navigation or retry an uncertain observation.
  }

  document.addEventListener('contact:metric', ({ detail }) => {
    if (['continue', 'verified', 'abandon', 'mail'].includes(detail)) record(detail)
  })

  const links = document.querySelectorAll('a[data-contact-offer]')
  if (!links.length || typeof IntersectionObserver === 'undefined') return
  const visible = new Set()
  function countVisible() {
    if (document.visibilityState !== 'visible') return
    for (const link of visible) record('view', link.dataset.contactOffer)
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const item of entries) {
        if (item.isIntersecting && item.intersectionRatio >= 0.5) visible.add(item.target)
        else visible.delete(item.target)
      }
      countVisible()
    },
    { threshold: 0.5 },
  )
  document.addEventListener('visibilitychange', countVisible)
  for (const link of links) {
    const offer = link.dataset.contactOffer
    if (!['projet', 'photographie', 'production'].includes(offer)) continue
    observer.observe(link)
    function activate(event) {
      if (event.defaultPrevented || document.visibilityState !== 'visible') return
      // Keyboard activation can beat the observer’s first callback.
      record('view', offer)
      record('open', offer)
    }
    link.addEventListener('click', activate)
    link.addEventListener('auxclick', (event) => {
      if (event.button === 1) activate(event)
    })
  }
})()
