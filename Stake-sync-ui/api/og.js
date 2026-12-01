// Link previews (WhatsApp, iMessage, Slack, X, LinkedIn…). Those apps don't run JavaScript, so for
// their bots vercel.json sends challenge, invite and organization links here: the app's own
// index.html with that page's title, description and image filled in. People get the normal app.

const API = (process.env.VITE_API_URL || process.env.VITE_MAINNET_API_URL || process.env.VITE_DEVNET_API_URL || '').replace(/\/$/, '')
const FALLBACK = {
  title: 'Stake-Sync',
  description: 'Put money behind your goals, prove you followed through, and earn rewards.',
  image: null,
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

// The app shell barely changes between deploys: keep it while this function instance stays warm.
let shell = { at: 0, html: null }
async function appShell(site) {
  if (shell.html && Date.now() - shell.at < 10 * 60_000) return shell.html
  const html = await fetch(`${site}/index.html`, { signal: AbortSignal.timeout(3000) })
    .then((r) => (r.ok ? r.text() : null))
    .catch(() => null)
  if (html) shell = { at: Date.now(), html }
  return html ?? shell.html
}

export default async function handler(req, res) {
  const raw = typeof req.query.path === 'string' ? req.query.path : '/'
  // vercel.json hands over the page as ?path=; the link's own query (e.g. ?finish= on a finish share)
  // arrives as separate params, so put it back on the path.
  const rest = new URLSearchParams()
  for (const [k, v] of Object.entries(req.query)) if (k !== 'path' && k !== 'kind' && k !== 'key' && typeof v === 'string') rest.set(k, v)
  const qs = rest.toString()
  const path = raw.startsWith('/') ? `${raw}${qs ? `?${qs}` : ''}`.slice(0, 300) : '/'
  const proto = req.headers['x-forwarded-proto'] || 'https'
  const host = req.headers['x-forwarded-host'] || req.headers.host
  const site = `${proto}://${host}`

  const [page, meta] = await Promise.all([
    appShell(site),
    API
      ? fetch(`${API}/previews?path=${encodeURIComponent(path)}`, { signal: AbortSignal.timeout(4000) })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      : null,
  ])
  const m = meta && typeof meta.title === 'string' ? meta : FALLBACK
  // Challenge banners and organization logos come as 1200×630 cards; everything else uses the Stake-Sync card.
  const image = m.image || `${site}/og.png`
  const url = `${site}${path}`
  const tags = [
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="Stake-Sync" />',
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:title" content="${esc(m.title)}" />`,
    `<meta property="og:description" content="${esc(m.description)}" />`,
    `<meta property="og:image" content="${esc(image)}" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${esc(m.title)}" />`,
    `<meta name="twitter:description" content="${esc(m.description)}" />`,
    `<meta name="twitter:image" content="${esc(image)}" />`,
  ].join('\n    ')

  let html = page || '<!doctype html><html lang="en"><head><title>Stake-Sync</title><!-- og:start --><!-- og:end --></head><body></body></html>'
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(m.title)}</title>`)
  html = html.replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(m.description)}" />`)
  html = html.replace(/<!-- og:start[\s\S]*?<!-- og:end -->/, tags)

  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600')
  res.status(200).send(html)
}
