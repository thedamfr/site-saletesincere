import assert from 'node:assert/strict'

// Keep ordinary journeys read-only. The dedicated Contact suite intercepts
// the counters separately to verify their payloads and deduplication.
export async function disableContactMetrics(context) {
  await context.addInitScript(() => Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }))
}

export async function contactDestination(context, base, localTarget) {
  if (localTarget) return process.env.CONTACT_LOCAL === 'true' ? '/contact' : '/#contact'
  // Detect the deployed mode independently of the links under test.
  const response = await context.request.get(base + '/contact', { maxRedirects: 0 })
  if (response.status() === 404) return '/#contact'
  assert.equal(response.status(), 200, 'Contact must be available or explicitly disabled')
  assert.match(await response.text(), /<main\b[^>]*\bdata-contact\b/)
  return '/contact'
}

export async function assertContact(page, base, href) {
  await page.waitForURL(base + href)
  assert.equal(page.url(), base + href)
  if (href === '/contact') {
    await page.locator('main[data-contact] h1').waitFor()
    assert.equal(await page.locator('.site-navigation a[aria-current="page"]').getAttribute('href'), href)
    return
  }
  assert.equal(await page.locator('#contact').evaluate(element => {
    const bounds = element.getBoundingClientRect()
    return bounds.bottom > 0 && bounds.top < innerHeight
  }), true, 'Contact must reach the visible contact section')
}
