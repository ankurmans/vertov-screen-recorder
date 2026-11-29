import { createFileRoute } from "@tanstack/react-router"
import { denyUnlessViewable } from "@/lib/access.server"
import { countAgentUse } from "@/lib/agent-activity.server"
import { AGENT_COUNTER_KEY, countAppEvent } from "@/lib/activation-events.server"
import { agentPrompt } from "@/lib/agent.server"
import { withCors } from "@/lib/api.server"
import { getUploadById } from "@/lib/uploads.server"

/**
 * The video as a Markdown brief for an AI agent, for anyone who can watch it ("Copy for an AI agent"). `?plain=1` is the
 * copy the share page links to for agents that read the link: not counted as copied, and never indexed.
 */
export const Route = createFileRoute("/api/prompt/$id")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const upload = await getUploadById(params.id)
        const denied = await denyUnlessViewable(upload, request)
        if (denied) return denied
        if (!upload) return withCors(new Response("Not found", { status: 404 }))
        const url = new URL(request.url)
        const plain = url.searchParams.get("plain") === "1"
        if (!plain) await countAppEvent({ key: AGENT_COUNTER_KEY, event: "brief_copied" })
        // A person copying the brief comes from a browser, which is not counted here.
        await countAgentUse({ uploadId: upload.id, surface: "link", action: "brief", client: request.headers.get("user-agent") })
        return withCors(
          new Response(await agentPrompt(upload, url.origin, { plain }), {
            headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "private, max-age=0", ...(plain ? { "x-robots-tag": "noindex" } : {}) },
          }),
        )
      },
    },
  },
})
