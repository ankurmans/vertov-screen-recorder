// Counting what AI agents do with videos belongs to the hosted service; this edition counts nothing.
export async function countAgentUse(_use: { uploadId: string; surface: "mcp" | "api" | "link"; action: "video" | "brief" | "page" | "doc_read" | "doc_written" | "comment"; client: string | null }): Promise<void> {}
