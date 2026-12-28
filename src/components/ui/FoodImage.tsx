"use client";
import Image from "next/image";
import { useState, useEffect, useRef } from "react";
import { useDropboxImage } from "@/hooks/useDropboxImage";
import { cn } from "@/lib/cn";

interface FoodImageProps {
  src: string;
  alt: string;
  fill?: boolean;
  width?: number;
  height?: number;
  priority?: boolean;
  className?: string;
  containerClassName?: string;
  sizes?: string;
  /** Dropbox path of the original image — preferred over src when it resolves (external URLs can be low-res or expired). */
  dropboxPath?: string;
}

/** Photos already shown this visit appear at once when you come back to them, without the fade. */
const shown = new Set<string>();

export function FoodImage({
  src,
  alt,
  fill,
  width,
  height,
  priority,
  className,
  containerClassName,
  sizes,
  dropboxPath,
}: FoodImageProps) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(!!priority);
  const size = priority ? 1200 : 750;
  const { url: dropboxUrl, pending } = useDropboxImage(dropboxPath, size, { enabled: near });
  // A path that arrives later (upload just finished) must not blank the photo already on screen.
  const firstPath = useRef(dropboxPath);
  const hold = pending && dropboxPath === firstPath.current;
  const resolvedSrc = dropboxUrl ?? src;
  const [loaded, setLoaded] = useState(() => !hold && shown.has(resolvedSrc));
  const [error, setError] = useState(false);

  // Like loading="lazy": photos further down the list are fetched when you get near them.
  useEffect(() => {
    const el = box.current;
    if (near || !dropboxPath || !el) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: "600px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [near, dropboxPath]);

  // Retry when the source changes (e.g. Dropbox URL resolves after external src errored)
  useEffect(() => {
    setError(false);
  }, [resolvedSrc]);

  const fallbackSrc = "https://images.unsplash.com/photo-1495521821757-a1efb6729352?w=800&q=80";

  return (
    <div ref={box} className={cn("overflow-hidden", containerClassName)}>
      {!hold && <Image
        src={error ? fallbackSrc : resolvedSrc}
        alt={alt}
        fill={fill}
        width={!fill ? width : undefined}
        height={!fill ? height : undefined}
        priority={priority && !resolvedSrc.startsWith("blob:")}
        sizes={sizes || "(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"}
        onLoad={() => { shown.add(resolvedSrc); setLoaded(true); }}
        onError={() => setError(true)}
        className={cn(
          "object-cover transition-opacity duration-200",
          loaded ? "opacity-100" : "opacity-0",
          className
        )}
      />}
      {!loaded && (
        <div className="absolute inset-0 skeleton" />
      )}
    </div>
  );
}
