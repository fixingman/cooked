import type { ImageCredit } from "@/types/recipe";

export function PhotoCredit({ credit }: { credit?: ImageCredit }) {
  if (!credit) return null;
  return (
    <p className="pt-2 text-xs text-ink-500">
      <a href={credit.url} target="_blank" rel="noreferrer" className="underline">{credit.text}</a>
      {credit.licenseUrl && <> · <a href={credit.licenseUrl} target="_blank" rel="noreferrer" className="underline">License</a></>}
    </p>
  );
}
