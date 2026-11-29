import { createFileRoute } from "@tanstack/react-router"
import { eq } from "drizzle-orm"
import { z } from "zod"
import { db } from "@/db"
import { uploads } from "@/db/schema"
import { json } from "@/lib/api.server"
import { linkPreview } from "@/lib/link-preview.server"
import { allow } from "@/lib/rate-limit.server"
import { ownedUpload, userApi } from "@/lib/recordings.server"
import { MAX_LINKS, changeLinks, hasLink, normalizeLink, parseLinks, type LinkChange } from "@/lib/video-links"

const url = z.string().max(2000)
const changeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), url, title: z.string().trim().max(150).optional() }),
  z.object({ action: z.literal("pin"), url, pinned: z.boolean() }),
  z.object({ action: z.literal("remove"), url }),
])

/** The owner's changes to the Links block: add, pin or unpin, remove. */
export const Route = createFileRoute("/api/recordings/$id/links")({
  server: {
    handlers: {
      POST: ({ request, params }) =>
        userApi(request, async (user) => {
          const upload = await ownedUpload(params.id, user)
          if (!upload || upload.mediaType !== "video") return json({ error: "Recording not found" }, 404)
          const parsed = changeSchema.safeParse(await request.json().catch(() => null))
          const address = parsed.success ? normalizeLink(parsed.data.url) : null
          if (!parsed.success || !address) return json({ error: "Invalid link", code: "invalid" }, 400)
          const stored = parseLinks(upload.links)
          let change: LinkChange = { ...parsed.data, url: address }
          // A new link gets the page's own name and icon, unless the owner named it.
          if (change.action !== "remove" && !hasLink(stored, address)) {
            if (stored.items.length >= MAX_LINKS) return json({ error: "Too many links", code: "full" }, 409)
            if (!(await allow(`links:${user.sub}`, 60, 3600))) return json({ error: "Too many links just now" }, 429)
            const preview = await linkPreview(address)
            change = { ...change, ...preview, ...(change.action === "add" && change.title ? { title: change.title } : {}) }
          }
          const next = changeLinks(stored, change)
          if (next === "full") return json({ error: "Too many links", code: "full" }, 409)
          const links = JSON.stringify(next)
          await db.update(uploads).set({ links }).where(eq(uploads.id, upload.id))
          return json({ links })
        }),
    },
  },
})
