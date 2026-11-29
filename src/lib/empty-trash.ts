import { askConfirm } from "@/components/app-dialog"
import type { AppTranslator } from "@/lib/i18n/react"

/** Confirms, then deletes the trash for good batch by batch. "cancelled" when the person backed out. */
export async function confirmEmptyTrash(count: number, t: AppTranslator): Promise<"emptied" | "cancelled" | "failed"> {
  const confirmed = await askConfirm({ title: t("library.trash.emptyTitle"), body: t("library.trash.emptyBody", { count }), confirmLabel: t("library.trash.empty"), danger: true })
  if (!confirmed) return "cancelled"
  for (;;) {
    const response = await fetch("/api/trash", { method: "DELETE" }).catch(() => null)
    if (!response?.ok) return "failed"
    const body = (await response.json()) as { deleted: number; remaining: number }
    if (body.remaining === 0) return "emptied"
    if (body.deleted === 0) return "failed"
  }
}
