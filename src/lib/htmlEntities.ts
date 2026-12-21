/**
 * HTML entity decoding for text scraped from pages (descriptions, titles, notes).
 *
 * JSON-LD string values are plain text in theory, but many sites HTML-escape them anyway
 * ("&quot;I pat the spices…&quot;"), and some escape twice ("&amp;quot;"). Decoded in a single
 * left-to-right pass (so "&amp;lt;" becomes "&lt;", not "<"), repeated once more only when the
 * result is still clearly an entity.
 */

const NAMED: Record<string, string> = {
  quot: '"', amp: "&", apos: "'", lt: "<", gt: ">", nbsp: " ", ensp: " ", emsp: " ", thinsp: " ",
  lsquo: "\u2018", rsquo: "\u2019", sbquo: "\u201A", ldquo: "\u201C", rdquo: "\u201D", bdquo: "\u201E",
  laquo: "\u00AB", raquo: "\u00BB", ndash: "\u2013", mdash: "\u2014", hellip: "\u2026", middot: "\u00B7",
  bull: "\u2022", deg: "\u00B0", times: "\u00D7", divide: "\u00F7", plusmn: "\u00B1", copy: "\u00A9",
  reg: "\u00AE", trade: "\u2122", euro: "\u20AC", pound: "\u00A3", cent: "\u00A2",
  frac12: "\u00BD", frac14: "\u00BC", frac34: "\u00BE", frac13: "\u2153", frac23: "\u2154",
  aring: "å", Aring: "Å", auml: "ä", Auml: "Ä", ouml: "ö", Ouml: "Ö", uuml: "ü", Uuml: "Ü", szlig: "ß",
  aacute: "á", agrave: "à", acirc: "â", atilde: "ã", eacute: "é", Eacute: "É", egrave: "è", ecirc: "ê",
  euml: "ë", iacute: "í", igrave: "ì", icirc: "î", iuml: "ï", oacute: "ó", ograve: "ò", ocirc: "ô",
  otilde: "õ", uacute: "ú", ugrave: "ù", ucirc: "û", ntilde: "ñ", Ntilde: "Ñ", ccedil: "ç", Ccedil: "Ç",
  aelig: "æ", AElig: "Æ", oslash: "ø", Oslash: "Ø", oelig: "œ",
};

function codePoint(n: number, fallback: string): string {
  return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : fallback;
}

function decodeOnce(s: string): string {
  return s.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]{1,9}));/g, (m, dec, hex, name) => {
    if (dec) return codePoint(parseInt(dec, 10), m);
    if (hex) return codePoint(parseInt(hex, 16), m);
    return NAMED[name] ?? m; // unknown named entity: leave untouched
  });
}

export function decodeEntities(s: string): string {
  if (!s || s.indexOf("&") === -1) return s;
  const once = decodeOnce(s);
  // Double-escaped source ("&amp;quot;"): one more pass, only if an entity is still present.
  return /&(?:#\d|#[xX][0-9a-fA-F]|[A-Za-z]{2,9};)/.test(once) ? decodeOnce(once) : once;
}
