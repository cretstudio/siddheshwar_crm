// The legal API accepts these tags without attributes, except href on links.
const publicationTags = new Set([
  "article", "section", "div", "span", "p", "br", "hr",
  "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "dl", "dt", "dd",
  "strong", "em", "b", "i", "u", "s", "blockquote", "pre", "code", "small", "sup", "sub",
  "a", "table", "caption", "thead", "tbody", "tfoot", "tr", "th", "td",
])
const discardedTags = new Set([
  "img", "picture", "source", "audio", "video", "track", "iframe", "embed", "object",
  "svg", "canvas", "link", "script", "style", "template",
])

function isPublicationLink(href: string) {
  if (/[\u0000-\u0020\u007f\\<>"'\u00a0]/.test(href)) return false
  if (href.startsWith("#") || (href.startsWith("/") && !href.startsWith("//"))) return true
  if (!href.startsWith("https://")) return false
  try {
    const url = new URL(href)
    return url.protocol === "https:" && !url.username && !url.password
  } catch {
    return false
  }
}

export function cleanLegalPublicationHtml(html: string) {
  const parsed = new DOMParser().parseFromString(html.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ""), "text/html")
  const comments = parsed.createTreeWalker(parsed.body, NodeFilter.SHOW_COMMENT)
  const commentNodes: Node[] = []
  for (let comment = comments.nextNode(); comment; comment = comments.nextNode()) commentNodes.push(comment)
  for (const comment of commentNodes) comment.parentNode?.removeChild(comment)

  for (const element of parsed.body.querySelectorAll("*")) {
    if (!parsed.body.contains(element)) continue
    const tag = element.localName
    if (discardedTags.has(tag)) {
      if (tag === "img") element.replaceWith(parsed.createTextNode(element.getAttribute("alt") ?? ""))
      else element.remove()
      continue
    }
    if (tag === "strike") {
      const strike = parsed.createElement("s")
      strike.append(...element.childNodes)
      element.replaceWith(strike)
      continue
    }
    const href = element.getAttribute("href")
    if (!publicationTags.has(tag) || (tag === "a" && (!href || !isPublicationLink(href)))) {
      element.replaceWith(...element.childNodes)
      continue
    }
    for (const attribute of Array.from(element.attributes)) {
      if (tag !== "a" || attribute.name !== "href") element.removeAttribute(attribute.name)
    }
  }
  return parsed.body.innerHTML.trim()
}
