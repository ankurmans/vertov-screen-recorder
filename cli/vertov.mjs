#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process"
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { readFile } from "node:fs/promises"
import { homedir, platform } from "node:os"
import { basename, dirname, extname, join } from "node:path"
import { parseArgs } from "node:util"

const BASE = (process.env.VERTOV_URL || "https://vertov.app").replace(/\/+$/, "")
const CONFIG = join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "vertov", "cli.json")

const HELP = `vertov <command>

  login <rk_key>        save your API key (create one in Vertov settings)
  upload <file...>      upload MP4, MOV or WebM and print each share link
                          --title <text>  title (one file only)
                          --space <id>    put it in a space
                          --copy          copy the link (one file only)
                          --json          print the API response
  list [--json]         your recordings, newest first
  link <id|latest>      print the share link
  copy [id|latest]      copy the share link to the clipboard
  open [id|latest]      open a recording in the browser
  record                open the recorder

VERTOV_URL overrides the server (default https://vertov.app; EU accounts use https://eu.vertov.app).`

const die = (message) => {
  console.error(message)
  process.exit(1)
}

function readKey() {
  if (process.env.VERTOV_KEY) return process.env.VERTOV_KEY
  try {
    return JSON.parse(readFileSync(CONFIG, "utf8")).key
  } catch {
    return undefined
  }
}

function saveKey(key) {
  mkdirSync(dirname(CONFIG), { recursive: true })
  writeFileSync(CONFIG, JSON.stringify({ key }) + "\n", { mode: 0o600 })
  chmodSync(CONFIG, 0o600)
}

async function videos() {
  const key = readKey()
  if (!key) die("Not logged in. Run: vertov login <rk_key>")
  const res = await fetch(`${BASE}/api/v1/videos`, { headers: { Authorization: `Bearer ${key}` } })
  if (res.status === 401) die("That API key was rejected. Run: vertov login <rk_key>")
  if (!res.ok) die(`Request failed: ${res.status}`)
  const body = await res.json()
  return body.videos ?? []
}

const VIDEO_TYPES = { ".mp4": "video/mp4", ".m4v": "video/x-m4v", ".mov": "video/quicktime", ".webm": "video/webm" }
// The upload is one request, and Cloudflare caps its size. Self-hosted servers set their own limit.
const HOSTED_MAX_BYTES = 100 * 1024 * 1024
const isHosted = /^https:\/\/([a-z0-9-]+\.)?vertov\.app$/.test(BASE)

/** Why a file can't be sent, or undefined. Checked for every file before the first upload starts. */
function refusal(file) {
  let stats
  try {
    stats = statSync(file)
  } catch {
    return `No such file: ${file}`
  }
  if (!stats.isFile()) return `Not a file: ${file}`
  if (!VIDEO_TYPES[extname(file).toLowerCase()]) return `Not an MP4, MOV or WebM file: ${file}`
  if (stats.size === 0) return `Empty file: ${file}`
  if (isHosted && stats.size > HOSTED_MAX_BYTES)
    return `${file} is ${Math.ceil(stats.size / 1024 / 1024)} MB; command line uploads are limited to 100 MB. Compress it first, or record with Vertov.`
}

async function upload(args) {
  let parsed
  try {
    parsed = parseArgs({ args, allowPositionals: true, options: { title: { type: "string" }, space: { type: "string" }, copy: { type: "boolean" }, json: { type: "boolean" } } })
  } catch (error) {
    die(`${error.message}\n\n${HELP}`)
  }
  const { values, positionals: files } = parsed
  if (files.length === 0) die("Usage: vertov upload <file...> [--title <text>] [--space <id>] [--copy] [--json]")
  if (files.length > 1 && (values.title || values.copy)) die("--title and --copy work with one file at a time.")
  const key = readKey()
  if (!key) die("Not logged in. Run: vertov login <rk_key>")
  const problems = files.map(refusal).filter(Boolean)
  if (problems.length) die(problems.join("\n"))

  const query = new URLSearchParams()
  if (values.title) query.set("title", values.title)
  if (values.space) query.set("spaceId", values.space)

  for (const file of files) {
    console.error(`Uploading ${basename(file)}...`)
    let res
    try {
      res = await fetch(`${BASE}/api/v1/videos?${query}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": VIDEO_TYPES[extname(file).toLowerCase()] },
        body: await readFile(file),
      })
    } catch (error) {
      die(`Upload of ${file} failed: could not reach ${BASE} (${error.cause?.code || error.cause?.message || error.message})`)
    }
    const body = await res.json().catch(() => ({}))
    if (res.status === 401) die("That API key was rejected. Run: vertov login <rk_key>")
    if (res.status === 413) die(`${file} is too large for this server.`)
    // Stop at the first failure: a full library or a bad space would fail every later file too.
    if (!res.ok) die(`Upload of ${file} failed: ${body.error ?? res.status}`)
    const url = urlOf(body)
    console.log(values.json ? JSON.stringify(body) : url)
    if (values.copy && copyText(url)) console.error("Copied to the clipboard.")
  }
}

async function pick(arg) {
  const all = await videos()
  if (all.length === 0) die("No recordings yet.")
  if (!arg || arg === "latest") return all[0]
  const found = all.find((v) => v.id === arg || v.url?.endsWith(`/${arg}`))
  if (!found) die(`No recording matches "${arg}".`)
  return found
}

const urlOf = (video) => (video.url?.startsWith("http") ? video.url : `${BASE}${video.url ?? `/${video.id}`}`)

function clock(seconds) {
  const total = Math.round(Number(seconds) || 0)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`
}

function openUrl(url) {
  const [cmd, args] =
    platform() === "darwin" ? ["open", [url]] : platform() === "win32" ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]]
  spawn(cmd, args, { stdio: "ignore", detached: true }).unref()
}

function copyText(text) {
  const candidates = platform() === "darwin" ? [["pbcopy", []]] : platform() === "win32" ? [["clip", []]] : [["wl-copy", []], ["xclip", ["-selection", "clipboard"]], ["xsel", ["--clipboard", "--input"]]]
  for (const [cmd, args] of candidates) {
    const result = spawnSync(cmd, args, { input: text })
    if (!result.error && result.status === 0) return true
  }
  return false
}

const [command, ...rest] = process.argv.slice(2)

switch (command) {
  case "login": {
    const key = rest[0]
    if (!key || !key.startsWith("rk_")) die("Usage: vertov login <rk_key>  (keys start with rk_)")
    saveKey(key)
    console.log(`Saved to ${CONFIG}`)
    break
  }
  case "upload":
    await upload(rest)
    break
  case "list": {
    const all = await videos()
    if (rest.includes("--json")) {
      console.log(JSON.stringify(all, null, 2))
      break
    }
    if (all.length === 0) console.log("No recordings yet.")
    for (const v of all) console.log(`${v.id}\t${clock(v.duration)}\t${v.status ?? ""}\t${v.title || "Untitled"}`)
    break
  }
  case "link":
    console.log(urlOf(await pick(rest[0] ?? "latest")))
    break
  case "copy": {
    const url = urlOf(await pick(rest[0]))
    console.log(copyText(url) ? `Copied ${url}` : url)
    break
  }
  case "open":
    openUrl(urlOf(await pick(rest[0])))
    break
  case "record":
    openUrl(`${BASE}/record`)
    break
  case undefined:
  case "help":
  case "--help":
  case "-h":
    console.log(HELP)
    break
  default:
    die(`Unknown command "${command}".\n\n${HELP}`)
}
