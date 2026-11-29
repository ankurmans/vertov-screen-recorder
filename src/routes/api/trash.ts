import { createFileRoute } from "@tanstack/react-router"
import { json } from "@/lib/api.server"
import { audit } from "@/lib/audit.server"
import { canManage } from "@/lib/plans"
import { emptyTrash } from "@/lib/recordings.server"
import { workspaceApi } from "@/lib/workspace-api.server"
import { trashTotals } from "@/lib/workspace.server"

/** The workspace's trash as far as the caller may empty it: everything for owners and admins, their own videos for members. */
export const Route = createFileRoute("/api/trash")({
  server: {
    handlers: {
      GET: ({ request }) =>
        workspaceApi(request, async (user, { workspace, role }) => json(await trashTotals(workspace.id, canManage(role) ? null : user.sub))),
      // Deletes a batch for good; the page repeats until nothing remains.
      DELETE: ({ request }) =>
        workspaceApi(
          request,
          async (user, { workspace, role }) => {
            const ownerId = canManage(role) ? null : user.sub
            const deleted = await emptyTrash(workspace.id, ownerId)
            for (const upload of deleted) await audit(workspace.id, user.sub, "video.deleted", upload.title ?? upload.id)
            return json({ deleted: deleted.length, remaining: (await trashTotals(workspace.id, ownerId)).count })
          },
          { sessionOnly: true },
        ),
    },
  },
})
