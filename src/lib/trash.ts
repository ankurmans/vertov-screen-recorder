/** How long a hidden video (trashed, or removed by cleanup) is kept before the daily run deletes it for good. */
export const TRASH_DAYS = 30

/** Why a video its recorder can still open is hidden from everyone else; null when it isn't. */
export const hiddenKind = (upload: { deletedAt: string | null; trashedAt: string | null }) =>
  upload.deletedAt ? (upload.trashedAt ? ("trash" as const) : ("removed" as const)) : null
