"use client";
import { ImagePlus, Loader2 } from "lucide-react";
import { MAX_PHOTOS } from "@/lib/importPhotos";

/* eslint-disable @next/next/no-img-element -- data URLs made on this device */

/** Review: the photos a recipe was read from. Tap one for the cover, or add a page that was missed. */
export function ReviewPhotos({ photos, cover, onCover, onAdd }: {
  photos: string[]; cover: number; onCover: (index: number) => void; onAdd: () => void;
}) {
  const canAdd = photos.length < MAX_PHOTOS;
  if (photos.length === 1) {
    return (
      <button type="button" onClick={onAdd}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-parchment-200 px-4 text-sm font-medium text-ink-700 hover:bg-parchment-300 transition-colors">
        <ImagePlus size={15} />
        Add another photo of this recipe
      </button>
    );
  }
  return (
    <div>
      <div role="group" aria-label="Cover photo" className="flex gap-2">
        {photos.map((photo, i) => (
          <button key={i} type="button" onClick={() => onCover(i)} aria-pressed={i === cover} aria-label={`Use photo ${i + 1} as the cover`}
            className={`h-14 min-w-0 max-w-14 flex-1 overflow-hidden rounded-xl transition-shadow ${i === cover ? "ring-2 ring-saffron-500 ring-offset-2 ring-offset-parchment-100" : "hover:ring-2 hover:ring-parchment-400"}`}>
            <img src={photo} alt="" className="h-full w-full object-cover" />
          </button>
        ))}
        {canAdd && (
          <button type="button" onClick={onAdd} aria-label="Add another photo of this recipe"
            className="flex h-14 min-w-0 max-w-14 flex-1 items-center justify-center rounded-xl bg-parchment-200 text-ink-500 hover:bg-parchment-300 transition-colors">
            <ImagePlus size={18} />
          </button>
        )}
      </div>
      <p className="mt-2 text-xs text-ink-500">Read as one recipe. Tap a photo to make it the cover.</p>
    </div>
  );
}

/** While reading: the chosen photos, so it's clear which ones are on their way. */
export function ReadingPhotos({ photos }: { photos: string[] }) {
  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex justify-center gap-2">
        {photos.map((photo, i) => (
          <img key={i} src={photo} alt="" className="h-16 w-12 rounded-lg object-cover opacity-70" />
        ))}
      </div>
      <Loader2 size={24} className="text-saffron-500 animate-spin" />
    </div>
  );
}

/** Other recipes in the same photos. Each is read only if the cook asks for it. */
export function OtherRecipes({ names, queued, onToggle, onReadNow }: {
  names: string[]; queued: string[]; onToggle: (name: string) => void;
  /** This recipe won't be saved (it already is), so there is no "after saving". */
  onReadNow?: (name: string) => void;
}) {
  return (
    <div className="rounded-xl bg-parchment-200 px-4 pt-3 pb-1 text-sm text-ink-700">
      <p>{names.length > 1 ? "There are more recipes in your photos." : "There is another recipe in your photos."}</p>
      {names.map((name) => onReadNow ? (
        <button key={name} type="button" onClick={() => onReadNow(name)} className="flex min-h-11 items-center text-left font-medium text-ink-900 underline underline-offset-2">
          Read &ldquo;{name}&rdquo;
        </button>
      ) : (
        <label key={name} className="flex min-h-11 cursor-pointer items-center gap-2.5">
          <input type="checkbox" checked={queued.includes(name)} onChange={() => onToggle(name)} className="h-5 w-5 shrink-0 accent-saffron-500" />
          <span>Read <span className="font-medium text-ink-900">{name}</span> after saving this one</span>
        </label>
      ))}
    </div>
  );
}
