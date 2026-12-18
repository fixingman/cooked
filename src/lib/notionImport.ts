// Notion public-page import via the internal loadPageChunk API.
// Works for any page shared publicly (*.notion.site or notion.so share links).

const NOTION_API = "https://www.notion.so/api/v3/loadPageChunk";

export function isNotionUrl(parsed: URL): boolean {
  return (
    parsed.hostname.endsWith(".notion.site") ||
    parsed.hostname === "www.notion.so" ||
    parsed.hostname === "notion.so"
  );
}

// Notion page IDs appear as 32 contiguous hex chars at the end of the URL path.
export function extractNotionPageId(parsed: URL): string | null {
  const m = parsed.pathname.match(/([0-9a-f]{32})(?:[^0-9a-f].*)?$/i);
  if (!m) return null;
  const h = m[1].toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

type NotionRichText = [string, ...unknown[]][];

interface NotionBlockValue {
  id: string;
  type: string;
  content?: string[];
  properties?: {
    title?: NotionRichText;
    source?: [[string]]; // image blocks store URL here
    [columnId: string]: unknown; // table_row cells are keyed by column id
  };
  format?: {
    display_source?: string; // signed URL for uploaded images
    table_block_column_order?: string[]; // table blocks: column ids, left to right
  };
}

function getText(richText?: NotionRichText): string {
  if (!richText || !Array.isArray(richText)) return "";
  return richText.map(seg => (Array.isArray(seg) ? String(seg[0] ?? "") : "")).join("");
}

interface RenderResult {
  text: string;
  imageUrl: string | null;
}

type BlockMap = Record<string, { value: { value: NotionBlockValue } }>;

export function renderBlocks(pageId: string, blocks: BlockMap): RenderResult {
  const lines: string[] = [];
  const visited = new Set<string>();
  let imageUrl: string | null = null;

  const blockOf = (id: string) => blocks[id]?.value?.value;

  // A table is a block whose children are `table_row`s; each row stores its cells under the
  // *column ids* listed in the table's `format.table_block_column_order`. Ingredient lists are very
  // often kept in tables, and the generic path rendered rows as nothing.
  function renderTable(table: NotionBlockValue) {
    const order = table.format?.table_block_column_order;
    for (const rowId of table.content ?? []) {
      visited.add(rowId);
      const row = blockOf(rowId);
      if (!row || row.type !== "table_row") continue;
      const props = (row.properties ?? {}) as Record<string, NotionRichText | undefined>;
      const cols = order && order.length ? order : Object.keys(props);
      const cells = cols.map((c) => getText(props[c]).trim());
      if (cells.some(Boolean)) lines.push(`- ${cells.filter(Boolean).join(" | ")}`);
    }
  }

  function visitChildren(parent: NotionBlockValue) {
    // The numbered-list counter belongs to a run of sibling items; nested blocks (sub-bullets,
    // images) used to reset it, so "1. 2. 3." came out as "1. 1. 1.".
    let counter = 0;
    for (const childId of parent.content ?? []) {
      const child = blockOf(childId);
      if (child?.type === "numbered_list") counter++;
      else if (child && child.type !== "table_row") counter = 0;
      visit(childId, counter);
    }
  }

  function visit(blockId: string, listNumber: number) {
    if (visited.has(blockId)) return;
    visited.add(blockId);
    const b = blockOf(blockId);
    if (!b) return;

    const text = getText(b.properties?.title);

    switch (b.type) {
      case "page": break;
      case "header":
      case "heading_1": if (text) lines.push(`\n# ${text}`); break;
      case "sub_header":
      case "heading_2": if (text) lines.push(`\n## ${text}`); break;
      case "sub_sub_header":
      case "heading_3": if (text) lines.push(`\n### ${text}`); break;
      case "to_do":
      case "bulleted_list": if (text) lines.push(`- ${text}`); break;
      case "numbered_list": if (text) lines.push(`${listNumber || 1}. ${text}`); break;
      case "table": renderTable(b); return;
      case "image": {
        // Capture first image as hero; prefer display_source (signed) over source
        if (!imageUrl) {
          imageUrl =
            b.format?.display_source ??
            b.properties?.source?.[0]?.[0] ??
            null;
        }
        break;
      }
      case "button": break;
      default: if (text) lines.push(text); break;
    }

    visitChildren(b);
  }

  const pageBlock = blockOf(pageId);
  if (pageBlock) {
    const title = getText(pageBlock.properties?.title);
    if (title) lines.push(title);
    visitChildren(pageBlock);
  } else {
    for (const id of Object.keys(blocks)) visit(id, 0);
  }

  return { text: lines.join("\n"), imageUrl };
}

export interface NotionPageData {
  text: string;
  imageUrl: string | null;
}

const MAX_CHUNKS = 8;                 // 8 × 100 blocks ≈ a very long page; bounds time and memory
const TOTAL_BUDGET_MS = 12_000;       // leaves the rest of the 30 s function budget for Claude

interface ChunkResponse {
  cursor?: { stack?: unknown[] };
  recordMap?: { block?: BlockMap };
}

export async function fetchNotionPageData(
  pageId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<NotionPageData | null> {
  const started = Date.now();
  const blocks: BlockMap = {};
  let cursor: unknown = { stack: [] };

  for (let chunk = 0; chunk < MAX_CHUNKS; chunk++) {
    const remaining = TOTAL_BUDGET_MS - (Date.now() - started);
    if (chunk > 0 && remaining < 1500) break;

    let res: Response;
    try {
      res = await fetchImpl(NOTION_API, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
        },
        body: JSON.stringify({ pageId, limit: 100, cursor, chunkNumber: chunk, verticalColumns: false }),
        signal: AbortSignal.timeout(Math.max(1500, Math.min(8_000, remaining))),
      });
    } catch {
      if (chunk === 0) return null;
      break; // keep what we have from earlier chunks
    }
    if (!res.ok) { if (chunk === 0) return null; break; }

    let data: ChunkResponse;
    try {
      data = await res.json();
    } catch {
      if (chunk === 0) return null;
      break;
    }

    const incoming = data.recordMap?.block ?? {};
    const before = Object.keys(blocks).length;
    Object.assign(blocks, incoming);
    if (chunk === 0 && Object.keys(blocks).length === 0) return null;

    // Done when Notion says no more (empty cursor stack) or a chunk added nothing new.
    const more = (data.cursor?.stack?.length ?? 0) > 0;
    if (!more || Object.keys(blocks).length === before) break;
    cursor = data.cursor;
  }

  const { text, imageUrl } = renderBlocks(pageId, blocks);
  return text.trim() ? { text: text.trim(), imageUrl } : null;
}
