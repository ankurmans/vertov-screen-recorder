import { GlobeSimpleIcon, PushPinIcon, XIcon } from "@phosphor-icons/react"
import { Button } from "@cloudflare/kumo/components/button"
import { useMemo, useState, type FormEvent } from "react"
import type { Chapter } from "@/lib/chapters"
import type { Transcript } from "@/lib/transcript"
import { formatDuration } from "@/lib/format"
import { useT } from "@/lib/i18n/react"
import { MAX_LINKS, linkHost, linkLabel, normalizeLink, shownLinks, type LinkChange } from "@/lib/video-links"

/** Under the player: what the video covers, where to jump to, and where to go next. */
export function WatchDetails({
  uploadId,
  summary,
  chapters,
  currentTime,
  onSeek,
  storedLinks,
  transcript,
  isOwner,
  onNotify,
}: {
  uploadId: string
  summary: string | null
  chapters: Array<Chapter> | undefined
  currentTime: number
  onSeek: (time: number) => void
  storedLinks: string | null
  /** Only what viewers can hear: addresses are read from it. */
  transcript: Transcript | null
  isOwner: boolean
  onNotify: (message: string, variant?: "error") => void
}) {
  const t = useT()
  const [stored, setStored] = useState(storedLinks)
  const links = useMemo(() => shownLinks(stored, transcript), [stored, transcript])
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const showLinks = isOwner || links.length > 0
  const showText = Boolean(summary) || Boolean(chapters?.length)
  if (!showText && !showLinks) return null

  // The last chapter that has started.
  const current = (chapters?.filter((chapter) => currentTime >= chapter.startTime - 0.05).length ?? 0) - 1

  const change = async (body: LinkChange) => {
    setBusy(true)
    const response = await fetch(`/api/recordings/${uploadId}/links`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null)
    const result = (await response?.json().catch(() => null)) as { links?: string; code?: string } | null
    setBusy(false)
    if (response?.ok && result?.links) {
      setStored(result.links)
      return true
    }
    onNotify(
      result?.code === "full"
        ? t("video.details.full", { count: MAX_LINKS })
        : result?.code === "invalid"
          ? t("video.details.invalid")
          : t("video.details.saveFailed"),
      "error",
    )
    return false
  }

  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const url = normalizeLink(String(form.get("url")))
    if (!url) return onNotify(t("video.details.invalid"), "error")
    const title = String(form.get("title")).trim()
    if (await change({ action: "add", url, ...(title ? { title } : {}) })) setAdding(false)
  }

  const heading = "text-sm font-semibold text-neutral-900"
  const iconButton = "flex size-8 shrink-0 items-center justify-center rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-50"
  const field = "w-full min-w-0 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-sm text-neutral-900"

  return (
    <div className="@container mt-5 border-t border-neutral-200 pt-5">
      <div className={`grid grid-cols-1 items-start gap-x-8 gap-y-6 ${showText && showLinks ? "@2xl:grid-cols-[minmax(0,1fr)_18rem]" : ""}`}>
        {showText && (
          <div className="min-w-0 space-y-6">
            {summary && (
              <section>
                <h2 className={heading}>{t("video.details.summary")}</h2>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-neutral-600">{summary}</p>
              </section>
            )}
            {chapters && chapters.length > 0 && (
              <section>
                <h2 className={heading}>{t("video.details.chapters")}</h2>
                <ol className="mt-1">
                  {chapters.map((chapter, index) => (
                    <li key={`${chapter.startTime}-${index}`}>
                      <button
                        type="button"
                        onClick={() => onSeek(chapter.startTime)}
                        aria-current={index === current ? "true" : undefined}
                        className={`flex w-full items-baseline gap-2 rounded-md py-1.5 text-left text-sm hover:bg-neutral-100 ${index === current ? "font-medium text-neutral-900" : "text-neutral-600"}`}
                      >
                        <span className="min-w-10 shrink-0 font-mono text-xs tabular-nums text-[var(--brand-accent,#de2b14)]">{formatDuration(chapter.startTime)}</span>
                        <span className="min-w-0 break-words">{chapter.title}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>
        )}
        {showLinks && (
          <section className="min-w-0">
            <h2 className={heading}>{t("video.details.links")}</h2>
            {links.length === 0 && <p className="mt-2 text-sm text-neutral-500">{t("video.details.empty")}</p>}
            {links.length > 0 && (
              <ul className="mt-2 space-y-1.5">
                {links.map((link) => (
                  <li key={link.url} className="flex items-center gap-1 rounded-lg border border-neutral-200 bg-white pr-1">
                    <a href={link.url} target="_blank" rel="noopener noreferrer nofollow ugc" title={link.url} className="flex min-w-0 flex-1 items-center gap-2.5 py-2 pl-3">
                      {link.icon ? <img src={link.icon} alt="" className="size-4 shrink-0 rounded-sm" /> : <GlobeSimpleIcon size={16} className="shrink-0 text-neutral-400" />}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-neutral-800">{link.title ?? linkLabel(link.url)}</span>
                        <span className="block truncate text-xs text-neutral-500">{linkHost(link.url)}</span>
                      </span>
                    </a>
                    {isOwner ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void change({ action: "pin", url: link.url, pinned: !link.pinned })}
                          aria-pressed={Boolean(link.pinned)}
                          aria-label={t(link.pinned ? "video.details.unpin" : "video.details.pin")}
                          title={t(link.pinned ? "video.details.unpin" : "video.details.pin")}
                          className={iconButton}
                        >
                          {link.pinned ? <PushPinIcon size={16} weight="fill" className="text-neutral-900" /> : <PushPinIcon size={16} />}
                        </button>
                        <button type="button" disabled={busy} onClick={() => void change({ action: "remove", url: link.url })} aria-label={t("video.details.remove")} title={t("video.details.remove")} className={iconButton}>
                          <XIcon size={16} />
                        </button>
                      </>
                    ) : (
                      link.pinned && <PushPinIcon size={16} weight="fill" className="mr-2 shrink-0 text-neutral-500" aria-label={t("video.details.pinned")} />
                    )}
                  </li>
                ))}
              </ul>
            )}
            {isOwner &&
              (adding ? (
                <form onSubmit={(event) => void add(event)} className="mt-3 space-y-2">
                  <input name="url" autoFocus required maxLength={2000} inputMode="url" autoCapitalize="none" aria-label={t("video.details.url")} placeholder={t("video.details.url")} className={field} />
                  <input name="title" maxLength={150} aria-label={t("video.details.title")} placeholder={t("video.details.title")} className={field} />
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" variant="primary" loading={busy} disabled={busy}>{t("video.details.add")}</Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>{t("video.details.cancel")}</Button>
                  </div>
                </form>
              ) : (
                <Button type="button" size="sm" variant="secondary" className="mt-3" onClick={() => setAdding(true)}>{t("video.details.addLink")}</Button>
              ))}
          </section>
        )}
      </div>
    </div>
  )
}
