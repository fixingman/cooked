import { shortCredit } from "@/lib/photoCredit";
import type { ImageCredit } from "@/types/recipe";

export function PhotoCredit({ credit, className = "pt-2 text-xs text-ink-500" }: { credit?: ImageCredit; className?: string }) {
  if (!credit) return null;
  const { name, license } = shortCredit(credit);
  const link = (href: string, label: string) => (
    <a href={href} target="_blank" rel="noreferrer" className="underline">{label}</a>
  );
  return (
    <p className={className}>
      {link(credit.url, name)}
      {license && <> · {credit.licenseUrl ? link(credit.licenseUrl, license) : license}</>}
    </p>
  );
}
