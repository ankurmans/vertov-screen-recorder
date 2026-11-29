// The Links block under a video. Run: npx tsx scripts/test-video-links.mjs
import assert from "node:assert/strict"
import { MAX_LINKS, changeLinks, linksInTranscript, normalizeLink, parseLinks, shownLinks } from "../src/lib/video-links.ts"
import { safeLinkTarget } from "../src/lib/private-host.ts"
import { pageDetails } from "../src/lib/link-preview.server.ts"

const said = (...lines) => ({ cues: lines.map((text, i) => ({ start: i, end: i + 1, text })) })

assert.equal(normalizeLink(" example.com/a "), "https://example.com/a")
assert.equal(normalizeLink("http://example.com"), "http://example.com/")
for (const bad of ["", "javascript:alert(1)", "data:text/html,x", "mailto:a@bb.com", "https://user:pw@example.com", "not a link", "localhost"]) {
  assert.equal(normalizeLink(bad), null, bad)
}

assert.deepEqual(
  linksInTranscript(said("Go to vertov.app/pricing.", "or GitHub.com, and https://docs.example.io/a?b=1.", "Again: www.vertov.app/pricing/")),
  ["https://vertov.app/pricing", "https://github.com/", "https://docs.example.io/a?b=1"],
)
// File names, product names, email addresses and abbreviations are not links.
assert.deepEqual(linksInTranscript(said("Open readme.md and index.js in ASP.NET, e.g. mail sam@acme.com or the end.So we go, v2.5 costs 3.99.")), [])
assert.deepEqual(linksInTranscript(null), [])

let stored = parseLinks(null)
stored = changeLinks(stored, { action: "add", url: "https://aa.com/", title: "A" })
stored = changeLinks(stored, { action: "add", url: "https://bb.com/" })
const transcript = said("see cc.com and aa.com")
const urls = (value) => shownLinks(JSON.stringify(value), transcript).map((link) => link.url)
assert.deepEqual(urls(stored), ["https://aa.com/", "https://bb.com/", "https://cc.com/"])
assert.equal(shownLinks(JSON.stringify(stored), transcript)[2].auto, true)

stored = changeLinks(stored, { action: "pin", url: "https://cc.com/", pinned: true })
assert.deepEqual(urls(stored), ["https://cc.com/", "https://aa.com/", "https://bb.com/"])
stored = changeLinks(stored, { action: "pin", url: "https://cc.com/", pinned: false })
assert.equal(stored.items.find((item) => item.url === "https://cc.com/").pinned, undefined)

// A removed address stays gone though it was said, and what is stored for it can't be read back.
stored = changeLinks(stored, { action: "remove", url: "https://cc.com/" })
stored = changeLinks(stored, { action: "remove", url: "https://aa.com/" })
assert.deepEqual(urls(stored), ["https://bb.com/"])
assert.doesNotMatch(JSON.stringify(stored), /aa\.com|cc\.com/)
// Adding it again brings it back.
stored = changeLinks(stored, { action: "add", url: "http://www.aa.com" })
assert.equal(stored.hidden.length, 1)

let full = parseLinks(null)
for (let i = 0; i < MAX_LINKS; i++) full = changeLinks(full, { action: "add", url: `https://n${i}.com/` })
assert.equal(changeLinks(full, { action: "add", url: "https://more.com/" }), "full")
assert.equal(shownLinks(JSON.stringify(full), transcript).length, MAX_LINKS)
assert.deepEqual(parseLinks("nonsense"), { items: [], hidden: [] })
assert.deepEqual(parseLinks(JSON.stringify({ items: [{ url: "javascript:alert(1)" }, { url: "https://ok.com", icon: "https://tracker.example/i.png" }] })).items, [{ url: "https://ok.com/" }])

for (const bad of ["http://127.0.0.1/", "http://10.0.0.1/", "http://169.254.169.254/", "http://[::1]/", "http://intranet/", "https://example.com:8443/", "ftp://example.com/"]) {
  assert.equal(safeLinkTarget(bad), false, bad)
}
assert.equal(safeLinkTarget("https://example.com/page"), true)

assert.deepEqual(
  pageDetails(`<title>Fallback</title><meta content="Tom &amp; Jerry&#39;s" property="og:title"><link rel="shortcut icon" href="/i.png">`),
  { title: "Tom & Jerry's", icon: "/i.png" },
)
assert.deepEqual(pageDetails("<title>\n  Plain  page </title>"), { title: "Plain page" })
console.log("video link checks passed")
