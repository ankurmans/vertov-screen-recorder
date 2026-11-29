import { useEffect, useState } from "react"
import { CHROME_EXTENSION_ID } from "@/lib/brand"

/**
 * Whether the published extension is installed in this browser. The manifest makes connect.html readable by
 * vertov.app, so the request only succeeds when it is there; nothing is sent to the extension.
 */
export const hasExtension = () =>
  fetch(`chrome-extension://${CHROME_EXTENSION_ID}/connect.html`).then(
    (response) => response.ok,
    () => false,
  )

/** False until the check says otherwise. Asks again on focus, for someone coming back from installing it. */
export function useExtensionInstalled() {
  const [installed, setInstalled] = useState(false)
  useEffect(() => {
    let mounted = true
    const check = () => void hasExtension().then((found) => mounted && setInstalled(found))
    check()
    window.addEventListener("focus", check)
    return () => {
      mounted = false
      window.removeEventListener("focus", check)
    }
  }, [])
  return installed
}
