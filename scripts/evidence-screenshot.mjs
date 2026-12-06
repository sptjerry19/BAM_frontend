// Screen evidence must represent a viewport, including sticky/fixed navigation.
export async function captureEvidence(page, path, { scrollTop = true } = {}) {
  if (scrollTop)
    await page.evaluate(() =>
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' }),
    )
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  )
  const geometry = await page.evaluate(() => {
    const visible = (selector) => {
      const el = document.querySelector(selector)
      return el && getComputedStyle(el).display !== 'none' ? el : null
    }
    const header = visible('.top-nav'),
      bottom = visible('.bottom-nav-blur'),
      pre = visible('.pre-nav')
    return {
      viewport: {
        width: innerWidth,
        height: innerHeight,
        scale: devicePixelRatio,
      },
      scrollY,
      header: header?.getBoundingClientRect().toJSON() ?? null,
      expectedHeaderTop: Math.max(0, pre?.getBoundingClientRect().bottom ?? 0),
      bottom: bottom?.getBoundingClientRect().toJSON() ?? null,
    }
  })
  const buffer = await page.screenshot({ path, fullPage: false })
  return {
    ...geometry,
    image: { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) },
  }
}
