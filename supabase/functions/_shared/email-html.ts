// Allow-list sanitizer for owner-written email bodies (group messages). Network- and
// DOM-free so it runs in edge functions and tests. Everything not listed is dropped:
// unknown tags are unwrapped, every attribute is removed except a validated link target.
const ALLOWED = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'blockquote', 'a'])
const DROP_WITH_CONTENT = /<(script|style|iframe|object|embed|template|noscript|svg|math|head|title|textarea|select|form)\b[\s\S]*?(?:<\/\1\s*>|$)/gi
const escAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** http, https and mailto only; anything that is not a clean absolute address is refused. */
export function safeHref(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const v = raw.replace(/&amp;/gi, '&').trim()
  if (!v || v.length > 2000 || /[\u0000-\u0020<>"'`\\]/.test(v)) return undefined
  try {
    const u = new URL(v)
    return ['https:', 'http:', 'mailto:'].includes(u.protocol) ? u.href : undefined
  } catch { return undefined }
}

export function sanitizeEmailHtml(input: unknown, max = 20000): string {
  const src = String(input ?? '').slice(0, max).replace(/<!--[\s\S]*?(?:-->|$)/g, '').replace(DROP_WITH_CONTENT, '')
  const out: string[] = []
  const stack: string[] = []
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^<>]*)>|<|>|[^<>]+/g
  let m: RegExpExecArray | null
  while ((m = re.exec(src))) {
    if (m[2] === undefined) { out.push(m[0] === '<' ? '&lt;' : m[0] === '>' ? '&gt;' : m[0]); continue }
    const name = m[2].toLowerCase()
    if (!ALLOWED.has(name)) continue
    if (m[1]) {
      const at = stack.lastIndexOf(name)
      if (at < 0) continue
      while (stack.length > at) out.push(`</${stack.pop()}>`)
      continue
    }
    if (name === 'br') { out.push('<br>'); continue }
    if (name === 'a') {
      const h = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[3] ?? '')
      const href = safeHref(h?.[1] ?? h?.[2])
      if (!href) continue
      out.push(`<a href="${escAttr(href)}" target="_blank" rel="noopener noreferrer nofollow" style="color:#E8590C">`)
    } else out.push(`<${name}>`)
    stack.push(name)
  }
  while (stack.length) out.push(`</${stack.pop()}>`)
  return out.join('')
}

/** Text projection: used to refuse an empty message. */
export const emailHtmlText = (html: string) =>
  html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/\s+/g, ' ').trim()
