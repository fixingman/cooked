"use client";
// The homepage highlight: today's top picks as a swipeable row. Falls back to the single hero card
// without WebGL2, with reduced motion, or when fewer than two photos can be shown.
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { FeaturedHero } from "@/components/home/FeaturedHero";
import { SmearCarousel } from "@/components/home/SmearCarousel";
import { useDropboxImage } from "@/hooks/useDropboxImage";
import { growPhoto } from "@/lib/growPhoto";
import { recipeHref } from "@/lib/recipeLinks";
import { formatMinutes } from "@/lib/formatTime";
import type { Recipe } from "@/types/recipe";

export const HIGHLIGHT_COUNT = 5;

/** Show what the device has: a sharper photo arriving later would rebuild the carousel. */
const atOnce = { upgrade: false };

// Remote photos go through the image optimiser: WebGL refuses cross-origin pictures without CORS.
function textureUrl(url: string) {
  if (!url.startsWith("http")) return url;
  const width = window.devicePixelRatio > 1 ? 1200 : 828;
  return `/_next/image?url=${encodeURIComponent(url)}&w=${width}&q=75`;
}

interface HomeHighlightProps {
  /** Ranked picks, the one to open on first. */
  picks: Recipe[];
  /** Shown above the single-card fallback. */
  label: string;
}

export function HomeHighlight({ picks, label }: HomeHighlightProps) {
  const router = useRouter();
  const [unsupported, setUnsupported] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);

  // The Dropbox original wins over the source URL, as in FoodImage. Fixed count, so hooks are stable.
  const dropbox = [
    useDropboxImage(picks[0]?.heroImageDropboxPath, 1200, atOnce),
    useDropboxImage(picks[1]?.heroImageDropboxPath, 1200, atOnce),
    useDropboxImage(picks[2]?.heroImageDropboxPath, 1200, atOnce),
    useDropboxImage(picks[3]?.heroImageDropboxPath, 1200, atOnce),
    useDropboxImage(picks[4]?.heroImageDropboxPath, 1200, atOnce),
  ];
  const sources = picks.slice(0, HIGHLIGHT_COUNT).map((r, i) => ({ recipe: r, url: dropbox[i].url ?? r.heroImageUrl }));

  // Keyed on what's shown, so unrelated state changes don't rebuild the textures.
  const key = sources.map(({ recipe: r, url }) => `${r.id}:${url}:${r.title}:${r.totalTimeMinutes}:${r.difficulty}`).join("|");
  const { items, slugs } = useMemo(() => {
    const shown = sources
      .filter((s) => s.url)
      .map(({ recipe: r, url }) => ({ recipe: r, src: textureUrl(url) }))
      .filter((s) => !failed.includes(s.src));
    return {
      slugs: shown.map((s) => s.recipe.slug),
      items: shown.map(({ recipe: r, src }) => ({
        src,
        alt: r.title,
        title: r.title,
        caption: (
          <>
            <span className="flex items-center gap-1.5 font-sans text-sm text-ink-500">
              <Clock size={13} />
              {formatMinutes(r.totalTimeMinutes)}
            </span>
            <Badge label={r.difficulty} variant="difficulty" />
          </>
        ),
      })),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, failed]);

  // Building the carousel with one set of photos and rebuilding it with another looks like a glitch.
  if (dropbox.some((d) => d.pending)) {
    return (
      <div aria-hidden className="relative left-1/2 w-screen -translate-x-1/2 pb-10">
        <div className="flex items-center justify-center h-[68vw] max-h-[26rem] md:h-[min(52vw,26rem)]">
          <div className="w-[78vw] max-w-[31.2rem] aspect-[3/2] rounded-[14px] skeleton" />
        </div>
      </div>
    );
  }
  if (unsupported || items.length < 2) return <FeaturedHero recipe={picks[0]} label={label} />;

  // Breaks out of the page column so the smear reaches both screen edges.
  return (
    <div className="relative left-1/2 w-screen -translate-x-1/2">
      <SmearCarousel
        items={items}
        className="font-serif text-ink-900"
        onSelect={(i, rect, radius) =>
          growPhoto({ rect, src: items[i].src, radius: `${radius}px`, navigate: () => router.push(recipeHref(slugs[i])) })
        }
        onUnsupported={() => setUnsupported(true)}
        onPhotoError={(src) => setFailed((f) => (f.includes(src) ? f : [...f, src]))}
      />
    </div>
  );
}
