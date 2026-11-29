/** True for hostnames that point at the machine itself or a private network. Literal addresses only: DNS is Cloudflare's to guard. */
export function isPrivateHost(host: string): boolean {
  const name = host.toLowerCase().replace(/^\[|\]$/g, "")
  if (name === "localhost" || name.endsWith(".localhost") || name.endsWith(".local") || name.endsWith(".internal")) return true
  if (name.includes(":")) {
    return name === "::1" || name === "::" || /^f[cd]/.test(name) || /^fe[89ab]/.test(name) || name.startsWith("::ffff:")
  }
  const parts = name.split(".")
  if (parts.length === 4 && parts.every((part) => /^\d+$/.test(part))) {
    const [a, b] = parts.map(Number)
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224
  }
  // A bare number or hex form of an address ("2130706433", "0x7f000001") is still an address.
  return /^(0x[0-9a-f]+|\d+)$/.test(name) || !name.includes(".")
}

/** Whether a page the owner linked may be fetched: the web's own ports, on a host outside private networks. */
export function safeLinkTarget(value: string): boolean {
  try {
    const url = new URL(value)
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password && !url.port && !isPrivateHost(url.hostname)
  } catch {
    return false
  }
}
