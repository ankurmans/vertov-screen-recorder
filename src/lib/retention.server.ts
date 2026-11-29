import { and, isNotNull, lte, ne } from "drizzle-orm"
import { db } from "@/db"
import { uploads } from "@/db/schema"
import { deleteUpload } from "@/lib/recordings.server"
import { TRASH_DAYS } from "@/lib/trash"

// The free-plan library cleanup is part of the hosted service and is not included in this edition. What runs here is
// emptying the trash: a video is deleted for good TRASH_DAYS after it was moved there.
export async function runRetention(): Promise<{ purged: number }> {
  const expired = await db
    .select()
    .from(uploads)
    .where(and(isNotNull(uploads.deletedAt), lte(uploads.deletedAt, new Date(Date.now() - TRASH_DAYS * 86_400_000).toISOString()), ne(uploads.status, "recording")))
    .limit(50)
  for (const upload of expired) await deleteUpload(upload)
  return { purged: expired.length }
}
