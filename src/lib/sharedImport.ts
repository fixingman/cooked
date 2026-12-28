import { detectImport, parseLink } from "@/lib/detectImport";

interface ShareFields {
  url?: string | string[];
  text?: string | string[];
}

/** Selected text and a source link can arrive together or in the same field. */
export function sharedImport({ url, text }: ShareFields) {
  const source = typeof url === "string" ? parseLink(url) : null;
  const selection = typeof text === "string" ? text.trim() : "";
  const detected = detectImport(selection);
  if (detected.kind === "text" && detected.ready) {
    return { url: source ?? detected.source ?? "", text: selection };
  }
  const link = source ?? (detected.kind === "link" ? detected.url : null);
  return link ? { url: link } : null;
}
