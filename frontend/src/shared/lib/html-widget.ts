import { toMediaPreviewUrl } from './media-url'

export type WidgetThemeTokens = {
  theme: 'light' | 'dark'
  paper: string
  surface: string
  soft: string
  line: string
  ink: string
  muted: string
  copy: string
  signal: string
  signalDark: string
  signalSoft: string
  adopt: string
  coral: string
  warning: string
}

export const DEFAULT_LIGHT_WIDGET_THEME: WidgetThemeTokens = {
  theme: 'light',
  paper: '#f1f3f6',
  surface: '#ffffff',
  soft: '#e7ecf2',
  line: '#d4dce6',
  ink: '#0f172a',
  muted: '#5b677a',
  copy: '#334155',
  signal: '#1d4ed8',
  signalDark: '#1e40af',
  signalSoft: '#e8effe',
  adopt: '#15803d',
  coral: '#dc2626',
  warning: '#b45309',
}

export const DEFAULT_DARK_WIDGET_THEME: WidgetThemeTokens = {
  theme: 'dark',
  paper: '#0b0f17',
  surface: '#141b27',
  soft: '#1e2838',
  line: '#2a364b',
  ink: '#f1f5f9',
  muted: '#94a3b8',
  copy: '#cbd5e1',
  signal: '#60a5fa',
  signalDark: '#93c5fd',
  signalSoft: '#172542',
  adopt: '#4ade80',
  coral: '#f87171',
  warning: '#fbbf24',
}

const INTERNAL_MEDIA_URL_RE = /\/api\/commands\/media\/file\?[^"'\s)>]+/g

/** Extracts unique internal media URLs embedded in widget HTML. */
export function extractWidgetInternalMediaUrls(rawHtml: string): string[] {
  const matches = rawHtml.match(INTERNAL_MEDIA_URL_RE)
  if (!matches) return []
  return Array.from(new Set(matches))
}

/** Rewrites internal `/api/commands/media/file?...` paths inside widget HTML so an opaque-origin sandboxed iframe can load them safely. */
export function rewriteWidgetMediaUrls(
  rawHtml: string,
  mediaOrigin: string,
  inlineDataUrls?: Record<string, string>,
): string {
  const cleanOrigin = mediaOrigin.replace(/\/+$/, '')
  return rawHtml.replace(INTERNAL_MEDIA_URL_RE, (matched) => {
    if (inlineDataUrls && inlineDataUrls[matched]) {
      return inlineDataUrls[matched]
    }
    const previewPath = toMediaPreviewUrl(matched)
    return cleanOrigin ? `${cleanOrigin}${previewPath}` : previewPath
  })
}

function escapeCssValue(value: string): string {
  return value.replace(/[;<>{}]/g, '').trim()
}

/** Builds a strict-CSP, theme-synced HTML document for sandboxed `<iframe sandbox="allow-scripts" srcDoc>`. */
export function buildHtmlWidgetSrcDoc({
  code,
  token,
  theme,
  mediaOrigin = '',
  inlineDataUrls,
}: {
  code: string
  token: string
  theme: WidgetThemeTokens
  mediaOrigin?: string
  inlineDataUrls?: Record<string, string>
}): string {
  const cleanOrigin = mediaOrigin.replace(/\/+$/, '')
  const imgSrcParts = ['data:', 'blob:']
  if (cleanOrigin) {
    imgSrcParts.push(`${cleanOrigin}/api/commands/media/file`)
  }
  const csp = [
    "default-src 'none'",
    "style-src 'unsafe-inline'",
    "script-src 'unsafe-inline'",
    `img-src ${imgSrcParts.join(' ')}`,
    'font-src data:',
    "connect-src 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
  ].join('; ')

  const rewrittenBody = rewriteWidgetMediaUrls(code, cleanOrigin, inlineDataUrls)
  const safeToken = JSON.stringify(token)

  return `<!doctype html>
<html lang="zh-CN" data-theme="${theme.theme === 'dark' ? 'dark' : 'light'}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta http-equiv="Content-Security-Policy" content="${csp}" />
<style>
:root {
  color-scheme: ${theme.theme === 'dark' ? 'dark' : 'light'};
  --paper: ${escapeCssValue(theme.paper)};
  --surface: ${escapeCssValue(theme.surface)};
  --soft: ${escapeCssValue(theme.soft)};
  --line: ${escapeCssValue(theme.line)};
  --ink: ${escapeCssValue(theme.ink)};
  --muted: ${escapeCssValue(theme.muted)};
  --copy: ${escapeCssValue(theme.copy)};
  --signal: ${escapeCssValue(theme.signal)};
  --signal-dark: ${escapeCssValue(theme.signalDark)};
  --signal-soft: ${escapeCssValue(theme.signalSoft)};
  --adopt: ${escapeCssValue(theme.adopt)};
  --coral: ${escapeCssValue(theme.coral)};
  --warning: ${escapeCssValue(theme.warning)};
}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: transparent;
  color: var(--ink);
  font-family: 'Noto Sans SC', 'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;
  font-size: 14px;
  line-height: 1.6;
  overflow-x: auto;
}
body { padding: 14px; }
img, svg { max-width: 100%; height: auto; }
button, input, select { font: inherit; }
</style>
</head>
<body>
<div id="widget-root">${rewrittenBody}</div>
<script>
(function() {
  var TOKEN = ${safeToken};
  var lastHeight = 0;
  function report() {
    var root = document.getElementById('widget-root');
    var h = root
      ? Math.ceil(root.getBoundingClientRect().height + 28)
      : Math.ceil(document.body ? document.body.scrollHeight : 0);
    if (h > 0 && Math.abs(h - lastHeight) > 1) {
      lastHeight = h;
      window.parent.postMessage({ type: 'exec-graph-widget-height', token: TOKEN, height: h }, '*');
    }
  }
  window.addEventListener('load', report);
  if (typeof ResizeObserver !== 'undefined') {
    var ro = new ResizeObserver(report);
    ro.observe(document.documentElement);
    var root = document.getElementById('widget-root');
    if (root) ro.observe(root);
  }
  setTimeout(report, 30);
  setTimeout(report, 200);
})();
</script>
</body>
</html>`
}
