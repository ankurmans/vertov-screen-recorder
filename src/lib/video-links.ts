// The Links block under a video: what the owner added, plus web addresses said in the transcript.
// Pure, so the page and the API agree on what is shown.

import type { Transcript } from "@/lib/transcript"

export const MAX_LINKS = 10
const MAX_HIDDEN = 50
const MAX_URL = 2000

export interface VideoLink {
  url: string
  title?: string
  /** The site's icon as a data: URL, so a viewer's browser never calls the linked site. */
  icon?: string
  pinned?: boolean
}

export interface StoredLinks {
  items: Array<VideoLink>
  /** Hashes of removed addresses, so one from the transcript stays gone. Hashes, because this reaches the browser. */
  hidden: Array<string>
}

export interface ShownLink extends VideoLink {
  /** Read from the transcript and not saved by the owner. */
  auto: boolean
}

export type LinkChange =
  | { action: "add"; url: string; title?: string; icon?: string }
  | { action: "pin"; url: string; pinned: boolean; title?: string; icon?: string }
  | { action: "remove"; url: string }

/** A web address as typed ("example.com/page" included), or null when it isn't one a viewer could open. */
export function normalizeLink(value: string): string | null {
  const text = value.trim()
  if (!text || text.length > MAX_URL || /\s/.test(text)) return null
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(text) ? text : `https://${text}`)
    if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) return null
    if (!url.hostname.includes(".")) return null
    return url.toString()
  } catch {
    return null
  }
}

/** Two spellings of one page: with or without "www." and a trailing slash, http or https. */
function linkKey(url: string): string {
  try {
    const parsed = new URL(url)
    return `${parsed.host.replace(/^www\./, "")}${parsed.pathname.replace(/\/$/, "")}${parsed.search}`
  } catch {
    return url
  }
}

function hash(url: string): string {
  let value = 0x811c9dc5
  for (const char of linkKey(url)) value = Math.imul(value ^ char.codePointAt(0)!, 0x01000193)
  return (value >>> 0).toString(36)
}

/** "github.com/vertov": what a link without a title shows. */
export function linkLabel(url: string): string {
  return linkKey(url)
}

export function linkHost(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "")
  } catch {
    return url
  }
}

// Only endings that are rarely also a file type or the start of a sentence (".md", ".js", ".in" are left out).
const SPOKEN = /(?<![@\w.\/-])(?:https?:\/\/)?(?:[a-z0-9-]+\.)*[a-z0-9][a-z0-9-]*[a-z0-9]\.(com|org|net|io|app|dev|ai|co|gov|edu|uk|de|fr|es|pt|br|ca|au|nl|eu|xyz)(?![\w@-]|\.[a-z0-9])(?:\/[^\s"'<>()[\]]*)?/gi

/** Web addresses written out in what was said. An ending in capitals ("ASP.NET") is a product name, not an address. */
export function linksInTranscript(transcript: Transcript | null): Array<string> {
  if (!transcript) return []
  const found = new Map<string, string>()
  for (const match of transcript.cues.map((cue) => cue.text).join(" ").matchAll(SPOKEN)) {
    if (match[1] !== match[1].toLowerCase()) continue
    const url = normalizeLink(match[0].replace(/[.,;:!?…。、]+$/u, ""))
    if (url && !found.has(linkKey(url))) found.set(linkKey(url), url)
  }
  return [...found.values()]
}

export function parseLinks(raw: string | null | undefined): StoredLinks {
  const none = { items: [], hidden: [] }
  if (!raw) return none
  try {
    const value = JSON.parse(raw) as { items?: unknown; hidden?: unknown }
    const items = (Array.isArray(value.items) ? (value.items as Array<VideoLink>) : []).flatMap((item) => {
      const url = typeof item?.url === "string" ? normalizeLink(item.url) : null
      if (!url) return []
      return [{
        url,
        ...(typeof item.title === "string" && item.title ? { title: item.title } : {}),
        ...(typeof item.icon === "string" && item.icon.startsWith("data:image/") ? { icon: item.icon } : {}),
        ...(item.pinned === true ? { pinned: true } : {}),
      }]
    })
    const hidden = Array.isArray(value.hidden) ? value.hidden.filter((entry): entry is string => typeof entry === "string") : []
    return { items: items.slice(0, MAX_LINKS), hidden }
  } catch {
    return none
  }
}

/** Pinned first, then the owner's links in the order added, then addresses from the transcript while there is room. */
export function shownLinks(raw: string | null | undefined, transcript: Transcript | null): Array<ShownLink> {
  const { items, hidden } = parseLinks(raw)
  const taken = new Set(items.map((item) => linkKey(item.url)))
  const gone = new Set(hidden)
  const auto = linksInTranscript(transcript)
    .filter((url) => !taken.has(linkKey(url)) && !gone.has(hash(url)))
    .map((url) => ({ url, auto: true }))
  const own = [...items.filter((item) => item.pinned), ...items.filter((item) => !item.pinned)].map((item) => ({ ...item, auto: false }))
  return [...own, ...auto].slice(0, MAX_LINKS)
}

export const hasLink = (stored: StoredLinks, url: string) => stored.items.some((item) => linkKey(item.url) === linkKey(url))

/** The stored value after one change, or "full" when there is no room for another link. */
export function changeLinks(stored: StoredLinks, change: LinkChange): StoredLinks | "full" {
  const same = (item: VideoLink) => linkKey(item.url) === linkKey(change.url)
  if (change.action === "remove") {
    return {
      items: stored.items.filter((item) => !same(item)),
      hidden: [...stored.hidden.filter((entry) => entry !== hash(change.url)), hash(change.url)].slice(-MAX_HIDDEN),
    }
  }
  const existing = stored.items.find(same)
  if (!existing && stored.items.length >= MAX_LINKS) return "full"
  const next: VideoLink = {
    ...(existing ?? { url: change.url }),
    ...(change.title ? { title: change.title } : {}),
    ...(change.icon ? { icon: change.icon } : {}),
    ...(change.action === "pin" ? { pinned: change.pinned } : {}),
  }
  if (!next.pinned) delete next.pinned
  return {
    items: existing ? stored.items.map((item) => (same(item) ? next : item)) : [...stored.items, next],
    hidden: stored.hidden.filter((entry) => entry !== hash(change.url)),
  }
}
