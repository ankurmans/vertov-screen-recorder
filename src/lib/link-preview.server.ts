import { safeLinkTarget } from "@/lib/private-host"

// The title and icon of a page the owner links under a video, read once when the link is saved.

const HTML_BYTES = 256 * 1024
const ICON_BYTES = 12 * 1024
const HOPS = 3

/** Follows redirects by hand, so every address on the way is checked. */
async function get(address: string, accept: string, signal: AbortSignal): Promise<{ response: Response; url: string } | null> {
  let url = address
  for (let hop = 0; hop <= HOPS; hop++) {
    if (!safeLinkTarget(url)) return null
    const response = await fetch(url, { redirect: "manual", signal, headers: { accept, "user-agent": "Vertov-LinkPreview/1" } })
    const next = response.status >= 300 && response.status < 400 ? response.headers.get("location") : null
    if (!next) return response.ok ? { response, url } : null
    url = new URL(next, url).toString()
  }
  return null
}

/** At most `limit` bytes, and whether that was all of it. */
async function read(response: Response, limit: number): Promise<{ bytes: Uint8Array; whole: boolean }> {
  const reader = response.body?.getReader()
  const chunks: Array<Uint8Array> = []
  let size = 0
  let whole = true
  while (reader) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    size += value.length
    if (size > limit) {
      whole = false
      await reader.cancel()
      break
    }
  }
  const bytes = new Uint8Array(Math.min(size, limit))
  let at = 0
  for (const chunk of chunks) {
    const part = chunk.subarray(0, bytes.length - at)
    bytes.set(part, at)
    at += part.length
  }
  return { bytes, whole }
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", middot: "·" }
const decode = (text: string) =>
  text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, entity: string) => {
    if (entity[0] !== "#") return NAMED[entity.toLowerCase()] ?? all
    const code = entity[1] === "x" || entity[1] === "X" ? parseInt(entity.slice(2), 16) : Number(entity.slice(1))
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all
  })

const attribute = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"))?.slice(1).find((value) => value !== undefined)

export function pageDetails(html: string): { title?: string; icon?: string } {
  const tags = html.match(/<(?:meta|link)\b[^>]*>/gi) ?? []
  const og = tags.find((tag) => attribute(tag, "property") === "og:title")
  const raw = (og && attribute(og, "content")) || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]
  const title = raw ? decode(raw).replace(/\s+/g, " ").trim().slice(0, 150) : ""
  const icon = tags.find((tag) => attribute(tag, "rel")?.toLowerCase().split(/\s+/).includes("icon"))
  const href = icon && attribute(icon, "href")
  return { ...(title ? { title } : {}), ...(href ? { icon: decode(href) } : {}) }
}

async function iconData(address: string, signal: AbortSignal): Promise<string | undefined> {
  if (address.startsWith("data:image/")) return address.length <= ICON_BYTES * 1.4 ? address : undefined
  const found = await get(address, "image/*", signal)
  const type = found?.response.headers.get("content-type")?.split(";")[0].trim()
  if (!found || !type?.startsWith("image/")) return undefined
  const { bytes, whole } = await read(found.response, ICON_BYTES)
  return whole && bytes.length ? `data:${type};base64,${btoa(String.fromCharCode(...bytes))}` : undefined
}

/** Best effort: a page that is slow, private or not HTML leaves the link with its address as its name. */
export async function linkPreview(address: string): Promise<{ title?: string; icon?: string }> {
  const signal = AbortSignal.timeout(5000)
  let title: string | undefined
  let icon = "/favicon.ico"
  let base = address
  try {
    const found = await get(address, "text/html", signal)
    if (found?.response.headers.get("content-type")?.includes("html")) {
      const details = pageDetails(new TextDecoder().decode((await read(found.response, HTML_BYTES)).bytes))
      title = details.title
      icon = details.icon ?? icon
      base = found.url
    }
  } catch {
    // No title; the icon may still load.
  }
  try {
    const data = await iconData(new URL(icon, base).toString(), signal)
    return { ...(title ? { title } : {}), ...(data ? { icon: data } : {}) }
  } catch {
    return title ? { title } : {}
  }
}
