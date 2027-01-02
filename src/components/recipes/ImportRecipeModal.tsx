"use client";
import { aiFetch } from "@/lib/claude/client";
import { openSaved } from "@/lib/openSaved";
import { recipeHref } from "@/lib/recipeLinks";
import { diffEditedFields, freshFromDraft, mergeEditedFields, planRefresh } from "@/lib/recipeRefresh";
import { offerUndo } from "@/lib/pendingUndo";
import { snapshotFields } from "@/lib/nutritionAdjust";
import { SuggestMethod } from "@/components/recipes/SuggestMethod";
import { PARSER_VERSION } from "@/lib/parserVersion";
import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Link2, Loader2, Check, AlertCircle, AlertTriangle, ChefHat, Clock, Users, Globe, ArrowLeft, Camera, } from "lucide-react";
import { useRouter } from "next/navigation";
import { detectImport, parseLink, unfetchableReason } from "@/lib/detectImport";
import { forUpload, MAX_PHOTOS, preparePhotos, tooLarge } from "@/lib/importPhotos";
import { OtherRecipes, ReadingPhotos, ReviewPhotos } from "@/components/recipes/ImportPhotos";
import { useUserRecipes } from "@/hooks/useUserRecipes";
import { findDuplicate, findSameTitle } from "@/lib/recipeIdentity";
import { useDropboxAuth } from "@/hooks/useDropboxAuth";
import { uploadBinary } from "@/lib/dropbox/client";
import { formatMinutes } from "@/lib/formatTime";
import type { Recipe, MealTime } from "@/types/recipe";

const MEAL_TIMES: { value: MealTime; label: string }[] = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch",     label: "Lunch" },
  { value: "dinner",    label: "Dinner" },
  { value: "snack",     label: "Snack" },
  { value: "dessert",   label: "Dessert" },
];

type Stage = "input" | "loading" | "review" | "error";
/** What is being read, for the loading and error wording. */
type ImportMode = "url" | "photo" | "text";

interface ImportRecipeModalProps {
  onClose: () => void;
  initialDraft?: Recipe;
  generatedDraft?: Recipe;
  onSave?: (recipe: Recipe) => void;
  initialPasteUrl?: string;
  initialPasteText?: string;
  autoImport?: boolean;
  reviewSharedText?: boolean;
  /** The page has recipe data the server can read from its link; the text is for when the site refuses. */
  linkFirst?: boolean;
  /** Saved recipe this import is meant to update (Settings → Refresh, for pages that can't be re-read). */
  updateOf?: Recipe;
}

export function ImportRecipeModal({ onClose, initialDraft, generatedDraft, onSave, initialPasteUrl, initialPasteText, autoImport, reviewSharedText, linkFirst, updateOf }: ImportRecipeModalProps) {
  const router = useRouter();
  const { recipes, addRecipe, updateRecipe } = useUserRecipes();
  const { status: dropboxStatus, getValidAccessToken } = useDropboxAuth();
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // isEditMode: existing recipe being edited (preserve ID, no TM enrichment, no nav)
  // generatedDraft: AI-created recipe — starts at review but saves like a fresh import
  const isEditMode = !!initialDraft;
  const seedDraft = initialDraft ?? generatedDraft ?? null;
  const startWithLink = !!linkFirst && !!initialPasteUrl && !unfetchableReason(initialPasteUrl);
  const [stage, setStage] = useState<Stage>(seedDraft ? "review" : startWithLink ? "loading" : "input");
  const [importMode, setImportMode] = useState<ImportMode>("url");
  // One box takes a link or recipe text. A link arriving with text, or alone without auto-import
  // (the bookmarklet's "paste it" route), is the text's source.
  const [input, setInput] = useState(initialPasteText ?? (autoImport ? initialPasteUrl ?? "" : ""));
  // null = not edited by hand, so a link found in the text may fill it.
  const [sourceEdit, setSourceEdit] = useState<string | null>(!autoImport && initialPasteUrl ? initialPasteUrl : null);
  const [errorNeedsText, setErrorNeedsText] = useState(false); // the link can't be read → offer to paste the text
  const [inputError, setInputError] = useState("");
  const [linkRefused, setLinkRefused] = useState(false); // the page's text is offered instead
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<(Recipe & { sourceUrl?: string }) | null>(seedDraft);
  const [editTitle, setEditTitle] = useState(seedDraft?.title ?? "");
  const [editDesc, setEditDesc] = useState(seedDraft?.description ?? "");
  const [editMealTimes, setEditMealTimes] = useState<MealTime[]>(seedDraft?.mealTimes ?? []);
  const [saving, setSaving] = useState(false);
  const [chosenId, setChosenId] = useState<string | null>(null); // same-named recipe picked to be updated
  const [heroImageBase64, setHeroImageBase64] = useState<string | null>(null);
  const [enrichments, setEnrichments] = useState<{ nutritionSource?: "ai" | "json-ld" | "none"; thermomix: boolean; thermomixSuitable?: boolean; translationFailed?: boolean } | null>(null);
  const [photos, setPhotos] = useState<string[]>([]); // what the recipe is read from, as data URLs
  const [loadingCount, setLoadingCount] = useState(1); // known before the photos are prepared
  const [cover, setCover] = useState(0);
  const [coverChosen, setCoverChosen] = useState(false);
  const [readingName, setReadingName] = useState<string>(); // one of several recipes in the photos
  const [others, setOthers] = useState<string[]>([]);
  const [queued, setQueued] = useState<string[]>([]);
  const [savedTitle, setSavedTitle] = useState("");
  const [addError, setAddError] = useState("");
  const [canRetryPhotos, setCanRetryPhotos] = useState(false);
  const addingRef = useRef(false);
  const roundRef = useRef(0); // one window can save several recipes, one after the other
  const [isDragging, setIsDragging] = useState(false);
  const [tmEnrichState, setTmEnrichState] = useState<"idle" | "pending" | "done" | "failed">("idle");
  const [nutritionEnrichState, setNutritionEnrichState] = useState<"idle" | "pending" | "done" | "failed">("idle");
  const [timesEnrichState, setTimesEnrichState] = useState<"idle" | "pending" | "done" | "failed">("idle");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Checked against the library as it is now (a sync may land while the review is open).
  // Skipped once saving, or the recipe would find itself.
  const candidate = stage === "review" && !isEditMode && !saving && draft
    ? { ...draft, title: editTitle.trim() || draft.title }
    : null;
  const targetId = updateOf?.id ?? chosenId;
  const duplicateOf = candidate ? recipes.find(r => r.id === targetId) ?? findDuplicate(candidate, recipes) : null;
  const freshData = duplicateOf && draft ? freshFromDraft(draft, enrichments?.translationFailed) : null;
  const updatePlan = duplicateOf && freshData ? planRefresh(duplicateOf, freshData) : null;
  const sameName = candidate && !duplicateOf ? findSameTitle(candidate, recipes) : null;
  // Text pasted without its link may still be the saved recipe. Two different links are two recipes.
  const sameNameFresh = sameName && draft && !generatedDraft && !(draft.sourceUrl && sameName.sourceUrl)
    ? freshFromDraft(draft, enrichments?.translationFailed) : null;
  const canUpdateSameName = !!sameName && !!sameNameFresh && planRefresh(sameName, sameNameFresh).kind === "updated";

  // Auto-import when pre-filled from bookmarklet (text) or Web Share Target (url)
  useEffect(() => {
    const given = detectImport(input);
    if (startWithLink) handleImport(initialPasteUrl, { orText: true });
    else if (!reviewSharedText && initialPasteText && given.kind === "text" && given.ready) handleTextImport();
    else if (autoImport && given.kind === "link") handleImport(given.url);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetch the recipe page while the cook looks the recipe over, so saving opens it at once.
  useEffect(() => {
    if (stage === "review" && !isEditMode) router.prefetch(recipeHref(""));
  }, [stage, isEditMode, router]);

  const detected = detectImport(input);
  // A few typed letters may still be the start of a link, so the box only opens up once it reads as text.
  const asText = detected.kind === "text" && (detected.ready || input.includes("\n"));
  const source = sourceEdit ?? (detected.kind === "text" ? detected.source ?? "" : "");

  // Initialise synchronously from window so animation direction is correct on first render
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 768 : false
  );

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  /** Keep the link as the source and hand the box over to the recipe's text. */
  function pasteInstead(link: string) {
    setSourceEdit(link);
    setInput("");
    setInputError("");
    setErrorNeedsText(false);
    setStage("input");
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  function handleSubmit() {
    if (detected.kind === "link") handleImport(detected.url);
    else if (detected.kind === "text" && detected.ready) handleTextImport();
  }

  function offerText() {
    setLinkRefused(true);
    setStage("input");
  }

  async function handleImport(link: string, { orText = false } = {}) {
    if (unfetchableReason(link)) {
      setInputError(unfetchableReason(link)!);
      return;
    }
    setImportMode("url");
    setInputError("");
    setErrorNeedsText(false);
    setStage("loading");
    setError("");
    try {
      const res = await aiFetch("/api/recipes/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: link }),
      });
      const data = await res.json();
      if (!res.ok || !data.recipe) {
        const claudeRefused = res.status === 402; // it would refuse the page's text just the same
        if (orText && !claudeRefused) return offerText();
        setError(data.error ?? "Could not extract a recipe from this page.");
        setErrorNeedsText(!claudeRefused);
        setStage("error");
        return;
      }
      setDraft(data.recipe);
      setEditTitle(data.recipe.title);
      setEditDesc(data.recipe.description);
      setEditMealTimes(data.recipe.mealTimes);
      if (data.heroImageBase64) setHeroImageBase64(data.heroImageBase64);
      if (data.enrichments) setEnrichments(data.enrichments);
      setStage("review");
    } catch {
      if (orText) return offerText();
      setError("Network error — check your connection and try again.");
      setStage("error");
    }
  }

  async function handleTextImport() {
    const sourceUrl = parseLink(source);
    setImportMode("text");
    setStage("loading");
    setError("");
    try {
      const res = await aiFetch("/api/recipes/import-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: input, ...(sourceUrl ? { url: sourceUrl } : {}) }),
      });
      const data = await res.json();
      if (!res.ok || !data.recipe) {
        setError(data.error ?? "Could not extract a recipe from the pasted text.");
        setStage("error");
        return;
      }
      setDraft(data.recipe);
      setEditTitle(data.recipe.title);
      setEditDesc(data.recipe.description);
      setEditMealTimes(data.recipe.mealTimes);
      if (data.heroImageBase64) setHeroImageBase64(data.heroImageBase64);
      if (data.enrichments) setEnrichments(data.enrichments);
      setStage("review");
    } catch {
      setError("Network error — check your connection and try again.");
      setStage("error");
    }
  }

  function choosePhotos(adding: boolean) {
    addingRef.current = adding;
    fileInputRef.current?.click();
  }

  /** New photos: on their own, or added to the ones this recipe was read from. */
  async function handlePhotos(files: File[], adding = false) {
    const say = adding ? setAddError : setInputError;
    const images = files.filter(f => f.type.startsWith("image/"));
    say("");
    if (!images.length) return say("That file isn't a photo.");
    const before = adding ? photos : [];
    if (before.length + images.length > MAX_PHOTOS) return say(`A recipe can have up to ${MAX_PHOTOS} photos.`);
    setImportMode("photo");
    setLoadingCount(before.length + images.length);
    setStage("loading");
    try {
      const all = [...before, ...await preparePhotos(images)];
      if (tooLarge(all)) throw new Error("too large");
      await readPhotos(all, { adding, only: adding ? readingName : undefined });
    } catch {
      const problem = images.length > 1 || adding
        ? "These photos couldn't be prepared. Try fewer, or use JPEG or PNG."
        : "This photo couldn't be prepared. Try a JPEG or PNG, or a screenshot of it.";
      if (adding) { setAddError(problem); setStage("review"); return; }
      setPhotos([]);
      setError(problem);
      setStage("error");
    }
  }

  /** `only`: one of the other recipes found in these photos. */
  async function readPhotos(all: string[], { adding = false, only }: { adding?: boolean; only?: string } = {}) {
    const before = photos;
    setImportMode("photo");
    setPhotos(all);
    setLoadingCount(all.length);
    setReadingName(only);
    setStage("loading");
    setError("");
    const fail = (message: string, retry: boolean) => {
      if (adding) { // the recipe read so far is still good
        setPhotos(before);
        setAddError(`The new photo wasn't added. ${message}`);
        setStage("review");
        return;
      }
      setError(message);
      setCanRetryPhotos(retry);
      setStage("error");
    };
    try {
      const res = await aiFetch("/api/recipes/import-photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images: all.map(forUpload), only }),
      });
      const data = await res.json();
      if (!res.ok || !data.recipe) return fail(data.error ?? "Could not extract a recipe from this image.", res.status !== 422);
      const read = data.recipe as Recipe;
      const kept = adding ? draft : null;
      // Still no method on the added page: a suggestion made before stays.
      setDraft(kept?.methodSuggested && !read.steps.length ? { ...read, steps: kept.steps, methodSuggested: true } : read);
      // What the cook already changed by hand in the review stays.
      if (!kept || editTitle === kept.title) setEditTitle(read.title);
      if (!kept || editDesc === kept.description) setEditDesc(read.description);
      if (!kept || editMealTimes.join() === kept.mealTimes.join()) setEditMealTimes(read.mealTimes);
      const shown = adding && coverChosen ? cover : data.dishPicture ?? 0;
      setCover(shown);
      setHeroImageBase64(all[shown]);
      if (data.enrichments) setEnrichments(data.enrichments);
      if (!only) {
        const names: string[] = data.otherRecipes ?? [];
        setOthers(names);
        setQueued(q => q.filter(n => names.includes(n)));
      }
      setStage("review");
    } catch {
      fail("Network error — check your connection and try again.", true);
    }
  }

  /** On to another recipe in the same photos, in the same window. */
  function readOther(name: string, saved?: string) {
    roundRef.current++;
    setSavedTitle(saved ?? "");
    setOthers(names => names.filter(n => n !== name));
    setQueued(names => names.filter(n => n !== name));
    setDraft(null);
    setChosenId(null);
    setSaving(false);
    setCoverChosen(false);
    setAddError("");
    setEnrichments(null);
    setTmEnrichState("idle");
    setNutritionEnrichState("idle");
    setTimesEnrichState("idle");
    void readPhotos(photos, { only: name });
  }

  function forgetPhotos() {
    setPhotos([]);
    setOthers([]);
    setQueued([]);
    setReadingName(undefined);
    setSavedTitle("");
    setCoverChosen(false);
    setCanRetryPhotos(false);
    setAddError("");
    setHeroImageBase64(null);
  }

  function toggleMealTime(mt: MealTime) {
    setEditMealTimes(prev =>
      prev.includes(mt) ? prev.filter(m => m !== mt) : [...prev, mt]
    );
  }

  /** Bring the saved recipe up to date; name, photo, rating, history and hand edits stay. */
  function handleUpdateSaved() {
    if (!duplicateOf || updatePlan?.kind !== "updated") return;
    const patch = { ...updatePlan.patch, parserVersion: PARSER_VERSION };
    offerUndo({ recipeId: duplicateOf.id, label: "Recipe updated", before: snapshotFields(duplicateOf, patch) });
    setSaving(true);
    updateRecipe(duplicateOf.id, patch);
    openSaved(router, duplicateOf.slug, onClose);
  }

  async function handleSave() {
    if (!draft || duplicateOf) return;
    setSaving(true);
    const round = roundRef.current;
    const ifShown = (update: () => void) => { if (round === roundRef.current) update(); };
    let finalRecipe: Recipe = {
      ...draft,
      title: editTitle.trim() || draft.title,
      description: editDesc.trim() || draft.description,
      mealTimes: editMealTimes.length > 0 ? editMealTimes : draft.mealTimes,
    };
    // Remember what the user changed by hand so "Refresh imported recipes" never overwrites it.
    if (isEditMode && initialDraft) {
      const editedFields = mergeEditedFields(initialDraft.editedFields, diffEditedFields(initialDraft, finalRecipe));
      if (editedFields) finalRecipe = { ...finalRecipe, editedFields };
      // Edited ingredients or steps are the new baseline: restoring would throw the edit away.
      if (diffEditedFields(initialDraft, finalRecipe).some(f => f === "ingredients" || f === "steps")) {
        finalRecipe = { ...finalRecipe, beforeAdjust: undefined };
      }
    }
    addRecipe(finalRecipe);

    if (!isEditMode && heroImageBase64 && dropboxStatus === "connected") {
      const { id, heroImageUrl } = finalRecipe;
      const upload = (async () => {
        const token = await getValidAccessToken();
        if (!token) return;
        const heroImageDropboxPath = `/images/${id}.jpg`;
        await uploadBinary(token, heroImageDropboxPath, heroImageBase64);
        updateRecipe(id, { heroImageDropboxPath });
      })().catch(() => {});
      // The site's own photo shows meanwhile. A scanned recipe has only this one, so wait for it.
      if (!heroImageUrl) await upload;
    }

    // Signal recipe page that enrichment is pending (read on mount to show skeletons)
    if (!isEditMode) {
      const willEnrichNutrition = !finalRecipe.calories && !finalRecipe.protein;
      const willEnrichTm = finalRecipe.steps.length > 0 && enrichments?.thermomixSuitable !== false;
      if (willEnrichNutrition || willEnrichTm) {
        try { sessionStorage.setItem(`cooked-enriching-${finalRecipe.id}`, "1"); } catch {}
      }
    }

    // Fire Thermomix enrichment in the background after save — only if classify confirmed suitability.
    if (!isEditMode && finalRecipe.steps.length > 0 && enrichments?.thermomixSuitable !== false) {
      setTmEnrichState("pending");
      const recipeId = finalRecipe.id;
      aiFetch("/api/recipes/enrich-thermomix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ steps: finalRecipe.steps }),
      }, { background: true })
        .then(r => r.json())
        .then(data => {
          if (data.steps) {
            updateRecipe(recipeId, { steps: data.steps, thermomixAvailable: true });
            ifShown(() => setTmEnrichState("done"));
          } else {
            ifShown(() => setTmEnrichState("failed"));
          }
        })
        .catch(() => ifShown(() => setTmEnrichState("failed")));
    }

    // Fire time estimation in the background after save — only when all times are missing.
    if (!isEditMode && !finalRecipe.totalTimeMinutes) {
      setTimesEnrichState("pending");
      const recipeId = finalRecipe.id;
      aiFetch("/api/recipes/estimate-times", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: finalRecipe.title,
          servings: finalRecipe.servings,
          ingredients: finalRecipe.ingredients,
          steps: finalRecipe.steps,
        }),
      }, { background: true })
        .then(r => r.json())
        .then(data => {
          if (data.times) {
            updateRecipe(recipeId, { ...data.times, timesEstimated: true });
            ifShown(() => setTimesEnrichState("done"));
          } else {
            ifShown(() => setTimesEnrichState("failed"));
          }
        })
        .catch(() => ifShown(() => setTimesEnrichState("failed")));
    }

    // Fire nutrition estimation in the background after save — deferred to keep import fast.
    if (!isEditMode && !finalRecipe.calories && !finalRecipe.protein) {
      setNutritionEnrichState("pending");
      const recipeId = finalRecipe.id;
      aiFetch("/api/recipes/estimate-nutrition", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: finalRecipe.title,
          servings: finalRecipe.servings,
          ingredients: finalRecipe.ingredients,
        }),
      }, { background: true })
        .then(r => r.json())
        .then(data => {
          if (data.nutrition) {
            const patch = { ...data.nutrition, ...(data.servings ? { servings: data.servings } : {}) };
            updateRecipe(recipeId, patch);
            ifShown(() => setNutritionEnrichState("done"));
          } else {
            ifShown(() => setNutritionEnrichState("failed"));
          }
        })
        .catch(() => ifShown(() => setNutritionEnrichState("failed")));
    }

    const next = others.find(n => queued.includes(n));
    if (next && !isEditMode && !onSave) return readOther(next, finalRecipe.title);

    onSave?.(finalRecipe);
    // Callers that provide onSave are responsible for navigation (avoids double push).
    if (!isEditMode && !onSave) return openSaved(router, finalRecipe.slug, onClose);
    await new Promise(r => setTimeout(r, 50));
    onClose();
  }

  let hostname = "";
  try { hostname = draft ? new URL((draft as Recipe & { sourceUrl?: string }).sourceUrl ?? "").hostname.replace(/^www\./, "") : ""; } catch {}

  const stageTitle = stage === "review"
    ? (isEditMode ? "Edit Recipe" : generatedDraft ? "Generated Recipe" : "Review Recipe")
    : "Import Recipe";

  // Variants encode their own transitions so enter (spring) and exit (ease) differ
  const EXIT_EASE: [number, number, number, number] = [0.4, 0, 1, 1];
  const panelVariants = isDesktop ? {
    hidden: { x: "100%", transition: { duration: 0.22, ease: EXIT_EASE } },
    visible: { x: 0, transition: { type: "spring" as const, stiffness: 340, damping: 38 } },
  } : {
    hidden: { y: "100%", transition: { duration: 0.22, ease: EXIT_EASE } },
    visible: { y: 0, transition: { type: "spring" as const, stiffness: 340, damping: 38 } },
  };

  return (
    <AnimatePresence>
      {/* Backdrop */}
      <motion.div
        key="backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 z-50 bg-ink-900/40 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Panel
          Mobile  : bottom sheet, max 90dvh, rounded top corners
          Desktop : full-height right panel, fixed below the title bar, 480px wide, rounded left corners
      */}
      <motion.div
        key="panel"
        variants={panelVariants}
        initial="hidden"
        animate="visible"
        exit="hidden"
        className={[
          "fixed z-50 flex flex-col bg-parchment-100 overflow-hidden",
          // Mobile bottom sheet
          "bottom-0 left-0 right-0 max-h-[min(90dvh,calc(100dvh-var(--window-titlebar-bottom)))] rounded-t-[1.5rem] shadow-[0_-8px_40px_rgba(0,0,0,0.12)]",
          // Desktop right panel — fill the viewport below the title bar
          "md:top-0 md:pt-[var(--window-titlebar-bottom)] md:bottom-0 md:right-0 md:left-auto md:w-[480px] md:max-h-none md:rounded-none md:rounded-tl-[1.5rem] md:rounded-bl-[1.5rem] md:shadow-[-8px_0_48px_rgba(0,0,0,0.14)]",
        ].join(" ")}
        onClick={e => e.stopPropagation()}
        onDragOver={e => { if (stage !== "input" || !e.dataTransfer.types.includes("Files")) return; e.preventDefault(); setIsDragging(true); }}
        onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsDragging(false); }}
        onDrop={e => {
          if (stage !== "input" || !e.dataTransfer.files.length) return;
          e.preventDefault();
          setIsDragging(false);
          handlePhotos(Array.from(e.dataTransfer.files));
        }}
      >
        {/* Mobile drag handle */}
        <div className="flex justify-center pt-3 pb-1 shrink-0 md:hidden">
          <div className="w-10 h-1 bg-parchment-300 rounded-full" />
        </div>

        {/* Header — fixed height, never scrolls */}
        <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-parchment-300">
          <div className="flex items-center gap-2">
            {stage === "review" && !isEditMode && (
              <button
                onClick={() => { setStage("input"); setDraft(null); forgetPhotos(); setChosenId(null); }}
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-parchment-200 transition-colors -ml-1"
              >
                <ArrowLeft size={17} className="text-ink-500" />
              </button>
            )}
            <h2 className="font-serif text-lg text-ink-900 font-semibold">{stageTitle}</h2>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-parchment-200 transition-colors"
          >
            <X size={18} className="text-ink-500" />
          </button>
        </div>

        {/* Body — flex-1 + min-h-0 = fills remaining height and scrolls */}
        <div className="flex-1 min-h-0 overflow-y-auto">

          {/* Duplicate warning */}
          {stage === "review" && duplicateOf && (
            <div role="alert" className="m-5 flex items-start gap-3 bg-amber-100 border border-amber-400 rounded-xl px-4 py-3">
              <AlertTriangle size={20} className="text-amber-600 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-amber-900">{chosenId ? "Updating your saved recipe" : "Already in your collection"}</p>
                {updatePlan?.kind === "updated" ? (
                  <>
                    <p className="text-xs text-amber-800 mt-0.5">
                      You can update &ldquo;{duplicateOf.title}&rdquo; with this version. Its name, photo, rating and cooking history stay.
                    </p>
                    <p className="text-xs font-medium text-amber-900 mt-1.5">{updatePlan.summary.join(" · ")}</p>
                    {updatePlan.kept.length > 0 && <p className="text-xs text-amber-800 mt-0.5">Kept: {updatePlan.kept.join("; ")}</p>}
                    {chosenId && (
                      <button onClick={() => setChosenId(null)} className="mt-1.5 text-xs font-medium text-amber-900 underline underline-offset-2">
                        Save as a separate recipe
                      </button>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-amber-800 mt-0.5">
                    {updatePlan?.kind === "current"
                      ? <>&ldquo;{duplicateOf.title}&rdquo; has nothing to update{updatePlan.kept.length > 0 ? `. Kept: ${updatePlan.kept.join("; ")}` : ""}.</>
                      : <>&ldquo;{duplicateOf.title}&rdquo; was added before, so this one won&rsquo;t be saved again.</>}
                  </p>
                )}
              </div>
            </div>
          )}

          {sameName && (
            <p className="m-5 text-xs text-ink-500">
              You already have a recipe called &ldquo;{sameName.title}&rdquo;. {canUpdateSameName ? "This one looks different, so it will be saved separately." : "This one is different, so you can save both."}
              {canUpdateSameName && (
                <>
                  {" "}
                  <button onClick={() => setChosenId(sameName.id)} className="font-medium text-ink-800 underline underline-offset-2">
                    Update that one instead
                  </button>
                </>
              )}
            </p>
          )}

          {/* Hero banner (review only) — full-width, part of scroll */}
          {stage === "review" && draft && (
            <div className="relative w-full h-48 bg-parchment-200 shrink-0">
              {draft.heroImageUrl || photos[cover] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={draft.heroImageUrl || cover}
                  src={draft.heroImageUrl || photos[cover]}
                  alt={draft.title}
                  className="w-full h-full object-cover"
                  onError={e => { (e.target as HTMLImageElement).parentElement!.style.display = "none"; }}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <ChefHat size={40} className="text-ink-300" />
                </div>
              )}
              {hostname && (
                <div className="absolute bottom-3 left-3 flex items-center gap-1.5 bg-ink-900/60 backdrop-blur-sm rounded-full px-2.5 py-1">
                  <Globe size={10} className="text-parchment-300" />
                  <span className="text-[11px] text-parchment-100">{hostname}</span>
                </div>
              )}
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            aria-label="Photos of the recipe"
            className="hidden"
            onChange={e => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = ""; // so the same photo can be picked again
              if (files.length) handlePhotos(files, addingRef.current);
            }}
          />

          <div className="p-5 space-y-5">

            {/* Input */}
            {stage === "input" && (
              <>
                {linkRefused && (
                  <p role="status" className="text-sm text-ink-500">
                    Cooked couldn&rsquo;t open this page itself, so here is the text from your browser.
                  </p>
                )}
                <div
                  className={`rounded-xl border bg-parchment-200 transition-colors focus-within:ring-1 ${
                    isDragging
                      ? "border-saffron-500 ring-1 ring-saffron-400/30"
                      : "border-parchment-300 focus-within:border-saffron-400 focus-within:ring-saffron-400/30"
                  }`}
                >
                  <textarea
                    ref={inputRef}
                    value={input}
                    aria-label="Recipe link or text"
                    onChange={e => { setInput(e.target.value); setInputError(""); }}
                    onKeyDown={e => {
                      // Enter sends a link; in recipe text it's a new line (⌘/Ctrl+Enter sends).
                      if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                      if (e.metaKey || e.ctrlKey || (detected.kind === "link" && !e.shiftKey)) {
                        e.preventDefault();
                        handleSubmit();
                      }
                    }}
                    onPaste={e => {
                      // An image on the clipboard with no text is a photo or screenshot.
                      const images = Array.from(e.clipboardData.files).filter(f => f.type.startsWith("image/"));
                      if (images.length && !e.clipboardData.getData("text/plain")) {
                        e.preventDefault();
                        handlePhotos(images);
                      }
                    }}
                    placeholder={sourceEdit ? "Paste the recipe text…" : "Paste a link or a recipe…"}
                    rows={asText ? 9 : 2}
                    autoFocus={isDesktop}
                    className="block w-full px-3 pt-3 bg-transparent text-sm text-ink-900 placeholder:text-ink-300 focus:outline-none resize-none leading-relaxed"
                  />
                  <div className="px-2 pb-2">
                    <button
                      type="button"
                      onClick={() => choosePhotos(false)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-parchment-100 text-xs font-medium text-ink-700 shadow-sm hover:bg-parchment-300 transition-colors"
                    >
                      <Camera size={14} />
                      Photos
                    </button>
                  </div>
                </div>
                {inputError && (
                  <div role="alert" className="text-xs text-red-500 space-y-2">
                    <p>{inputError}</p>
                    {detected.kind === "link" && (
                      <button type="button" onClick={() => pasteInstead(detected.url)} className="font-medium text-saffron-700 underline">
                        Paste the recipe text instead
                      </button>
                    )}
                  </div>
                )}

                {(asText || (detected.kind !== "link" && sourceEdit)) && (
                  <div>
                    <div className="relative">
                      <Link2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-300 pointer-events-none" />
                      <input
                        type="url"
                        value={source}
                        onChange={e => setSourceEdit(e.target.value)}
                        aria-label="Source link"
                        placeholder="Source link (optional) — adds the photo and credit"
                        className="w-full pl-8 pr-3 py-2 bg-parchment-200 border border-parchment-300 rounded-xl text-sm text-ink-800 placeholder:text-ink-300 focus:outline-none focus:border-saffron-400 focus:ring-1 focus:ring-saffron-400/30"
                      />
                    </div>
                    {source.trim() && !parseLink(source) && (
                      <p className="text-xs text-ink-500 mt-1">That doesn&apos;t look like a link, so it will be left out.</p>
                    )}
                  </div>
                )}

                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={handleSubmit}
                  disabled={!(detected.kind === "link" || (detected.kind === "text" && detected.ready))}
                  className="w-full py-2.5 bg-saffron-500 text-white rounded-xl text-sm font-medium hover:bg-saffron-600 disabled:opacity-40 transition-colors"
                >
                  {detected.kind === "link" ? "Import from link" : asText ? "Import from text" : "Import"}
                </motion.button>
                <p className="text-xs text-ink-400">
                  {detected.kind === "text" && !detected.ready && /\s/.test(input.trim())
                    ? "A bit more text is needed to find a recipe."
                    : asText
                      ? "All pasted content is private for you."
                      : `Recipe sites, copied text, or up to ${MAX_PHOTOS} photos of one recipe. Any language.`}
                </p>
              </>
            )}

            {/* Loading */}
            {stage === "loading" && (
              <div className="flex flex-col items-center gap-4 py-20 text-center">
                {importMode === "photo" && photos.length > 0 ? <ReadingPhotos photos={photos} /> : (
                  <div className="w-14 h-14 bg-parchment-200 rounded-full flex items-center justify-center">
                    <Loader2 size={24} className="text-saffron-500 animate-spin" />
                  </div>
                )}
                <div role="status">
                  <p className="font-serif text-ink-900">
                    {importMode === "photo" ? (readingName ? <>Reading &ldquo;{readingName}&rdquo;…</> : loadingCount > 1 ? `Reading ${loadingCount} photos as one recipe…` : "Reading photo…") : importMode === "text" ? "Reading recipe text…" : "Fetching recipe…"}
                  </p>
                  <p className="text-sm text-ink-400 mt-1">{savedTitle ? <>&ldquo;{savedTitle}&rdquo; is saved</> : "Extracting ingredients and steps"}</p>
                </div>
              </div>
            )}

            {/* Error */}
            {stage === "error" && (
              <>
                <div className="flex items-start gap-3 p-4 bg-red-50 rounded-xl border border-red-100">
                  <AlertCircle size={18} className="text-red-400 shrink-0 mt-0.5" />
                  <p className="text-sm text-red-700">{error}</p>
                </div>
                {errorNeedsText && detected.kind === "link" && (
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    onClick={() => pasteInstead(detected.url)}
                    className="w-full py-2.5 bg-saffron-500 text-white rounded-xl text-sm font-medium hover:bg-saffron-600 transition-colors"
                  >
                    Paste the recipe text instead
                  </motion.button>
                )}
                {importMode === "photo" && canRetryPhotos && photos.length > 0 && (
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    onClick={() => readPhotos(photos, { only: readingName })}
                    className="w-full py-2.5 bg-saffron-500 text-white rounded-xl text-sm font-medium hover:bg-saffron-600 transition-colors"
                  >
                    Try again
                  </motion.button>
                )}
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={() => { setErrorNeedsText(false); setStage("input"); forgetPhotos(); }}
                  className="w-full py-2.5 bg-parchment-200 text-ink-700 rounded-xl text-sm font-medium hover:bg-parchment-300 transition-colors"
                >
                  {importMode === "photo" ? "Choose other photos" : importMode === "text" ? "Try again" : "Try a different link"}
                </motion.button>
              </>
            )}

            {/* Review */}
            {stage === "review" && draft && (
              <>
                {photos.length > 0 && (
                  <div className="space-y-3">
                    <ReviewPhotos
                      photos={photos}
                      cover={cover}
                      onCover={i => { setCover(i); setCoverChosen(true); setHeroImageBase64(photos[i]); }}
                      onAdd={() => choosePhotos(true)}
                    />
                    {addError && <p role="alert" className="text-sm text-red-700">{addError}</p>}
                    {others.length > 0 && !updateOf && (
                      <OtherRecipes
                        names={others}
                        queued={queued}
                        onToggle={name => setQueued(q => q.includes(name) ? q.filter(n => n !== name) : [...q, name])}
                        onReadNow={duplicateOf ? name => readOther(name) : undefined}
                      />
                    )}
                  </div>
                )}

                {/* Stats */}
                <div className="flex items-center gap-3 text-xs text-ink-500 flex-wrap py-0.5">
                  <span className="flex items-center gap-1">
                    <Clock size={12} className="text-ink-400" />
                    {formatMinutes(draft.totalTimeMinutes)}
                  </span>
                  <span className="text-parchment-300">·</span>
                  <span className="flex items-center gap-1">
                    <Users size={12} className="text-ink-400" />
                    {draft.servingsEstimated ? "~" : ""}{draft.servings} serving{draft.servings !== 1 ? "s" : ""}
                  </span>
                  <span className="text-parchment-300">·</span>
                  <span>{draft.ingredients.length} ingredients · {draft.steps.length} steps</span>
                </div>

                {!isEditMode && !duplicateOf && (draft.steps.length === 0 || draft.methodSuggested) && (
                  <div>
                    <p className="text-xs font-medium text-ink-400 uppercase tracking-wider mb-2">Method</p>
                    {draft.steps.length === 0
                      ? <SuggestMethod recipe={draft} onAddPhoto={photos.length > 0 && photos.length < MAX_PHOTOS ? () => choosePhotos(true) : undefined} onSuggested={(patch) => setDraft((d) => d && { ...d, ...patch })} />
                      : (
                        <div className="rounded-xl bg-parchment-200 p-4 text-sm text-ink-700">
                          <p className="text-ink-600">Suggested by Cooked, not from the original recipe.</p>
                          <ol className="mt-2 list-decimal space-y-1.5 pl-5">
                            {draft.steps.map((step) => <li key={step.id}>{step.instruction}</li>)}
                          </ol>
                        </div>
                      )}
                  </div>
                )}

                {/* Metadata section */}
                {enrichments && !duplicateOf && (() => {
                  const ns = enrichments.nutritionSource;
                  const showTm = draft?.steps && draft.steps.length > 0 && enrichments?.thermomixSuitable !== false;
                  const showTimes = !draft?.totalTimeMinutes;

                  type RowState = "idle" | "pending" | "done" | "failed";
                  const macroState: RowState = ns === "json-ld" || !!(draft?.calories) ? "done" : nutritionEnrichState;
                  const macroText = macroState === "done" ? (ns === "json-ld" ? "From recipe" : "Estimated") : macroState === "pending" ? "Estimating…" : macroState === "failed" ? "Unavailable" : "Adding after save";
                  const tmText = tmEnrichState === "done" ? "Added" : tmEnrichState === "pending" ? "Adding…" : tmEnrichState === "failed" ? "Not suitable" : "Adding after save";

                  function StatusIcon({ state }: { state: RowState }) {
                    if (state === "done") return <Check size={11} className="text-sage-600" />;
                    if (state === "pending") return <Loader2 size={11} className="animate-spin text-ink-400" />;
                    return null;
                  }
                  function statusTextClass(state: RowState) {
                    return state === "done" ? "text-sage-700" : state === "failed" ? "text-ink-400" : "text-ink-400";
                  }

                  return (
                    <div>
                      <p className="text-xs font-medium text-ink-400 uppercase tracking-wider mb-2">Added automatically</p>
                      <div className="bg-parchment-200 rounded-xl divide-y divide-parchment-300">
                        {enrichments.translationFailed && (
                          <div className="px-3 py-2.5 text-xs text-amber-700">
                            This recipe isn&apos;t in English and the translation didn&apos;t come through — it was saved in its original language.
                          </div>
                        )}
                        <div className="flex items-center justify-between px-3 py-2.5 first:border-t-0">
                          <span className="text-sm text-ink-700">Macros</span>
                          <span className={`flex items-center gap-1 text-xs font-medium ${statusTextClass(macroState)}`}>
                            <StatusIcon state={macroState} />
                            {macroText}
                          </span>
                        </div>
                        {showTimes && (
                          <div className="flex items-center justify-between px-3 py-2.5 border-t border-parchment-300">
                            <span className="text-sm text-ink-700">Times</span>
                            <span className={`flex items-center gap-1 text-xs font-medium ${statusTextClass(timesEnrichState)}`}>
                              <StatusIcon state={timesEnrichState} />
                              {timesEnrichState === "done" ? "Estimated" : timesEnrichState === "pending" ? "Estimating…" : timesEnrichState === "failed" ? "Unavailable" : "Adding after save"}
                            </span>
                          </div>
                        )}
                        {showTm && (
                          <div className="flex items-center justify-between px-3 py-2.5 border-t border-parchment-300">
                            <span className="text-sm text-ink-700">Thermomix steps</span>
                            <span className={`flex items-center gap-1 text-xs font-medium ${statusTextClass(tmEnrichState === "done" ? "done" : tmEnrichState === "failed" ? "failed" : tmEnrichState === "pending" ? "pending" : "idle")}`}>
                              <StatusIcon state={tmEnrichState === "done" ? "done" : tmEnrichState === "failed" ? "failed" : tmEnrichState === "pending" ? "pending" : "idle"} />
                              {tmText}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Title */}
                <div>
                  <label className="text-xs font-medium text-ink-400 uppercase tracking-wider">Title</label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={e => setEditTitle(e.target.value)}
                    className="mt-1.5 w-full px-3 py-2.5 bg-parchment-200 border border-parchment-300 rounded-xl text-sm font-serif text-ink-900 focus:outline-none focus:border-saffron-400 focus:ring-1 focus:ring-saffron-400/30"
                  />
                </div>

                {/* Meal type */}
                <div>
                  <label className="text-xs font-medium text-ink-400 uppercase tracking-wider">Meal type</label>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {MEAL_TIMES.map(({ value, label }) => (
                      <button
                        key={value}
                        onClick={() => toggleMealTime(value)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                          editMealTimes.includes(value)
                            ? "bg-ink-900 text-parchment-100"
                            : "bg-parchment-200 text-ink-500 hover:bg-parchment-300"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Description */}
                <div>
                  <label className="text-xs font-medium text-ink-400 uppercase tracking-wider">Description</label>
                  <textarea
                    value={editDesc}
                    onChange={e => setEditDesc(e.target.value)}
                    rows={4}
                    className="mt-1.5 w-full px-3 py-2.5 bg-parchment-200 border border-parchment-300 rounded-xl text-sm text-ink-700 focus:outline-none focus:border-saffron-400 focus:ring-1 focus:ring-saffron-400/30 resize-none"
                  />
                </div>

                {isEditMode && (
                  <p className="text-xs text-ink-400 bg-parchment-200 rounded-xl px-3 py-2.5">
                    To update ingredients and steps, re-import from the original URL.
                  </p>
                )}
              </>
            )}

          </div>
        </div>

        {/* Footer — fixed at bottom, never scrolls */}
        {(stage === "review" || stage === "input") && (
          <div className="shrink-0 px-5 pt-3 pb-5 md:pb-5 border-t border-parchment-300 bg-parchment-100">
            {stage === "review" ? (
              <div className="flex gap-3">
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={() => { onClose(); if (duplicateOf && updatePlan?.kind === "updated") router.push(recipeHref(duplicateOf.slug)); }}
                  className="flex-1 py-3 bg-parchment-200 text-ink-700 rounded-xl text-sm font-medium hover:bg-parchment-300 transition-colors"
                >
                  {updatePlan?.kind === "updated" ? "View recipe" : duplicateOf ? "Close" : "Cancel"}
                </motion.button>
                {updatePlan?.kind === "updated" ? (
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    onClick={handleUpdateSaved}
                    className="flex-[2] py-3 bg-sage-500 text-white rounded-xl text-sm font-medium hover:bg-sage-600 transition-colors flex items-center justify-center gap-2"
                  >
                    <Check size={15} />
                    Update the saved recipe
                  </motion.button>
                ) : duplicateOf ? (
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    onClick={() => { onClose(); router.push(recipeHref(duplicateOf.slug)); }}
                    className="flex-[2] py-3 bg-ink-900 text-parchment-100 rounded-xl text-sm font-medium hover:bg-ink-800 transition-colors flex items-center justify-center gap-2"
                  >
                    View recipe
                  </motion.button>
                ) : (
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    onClick={handleSave}
                    disabled={saving}
                    className="flex-[2] py-3 bg-sage-500 text-white rounded-xl text-sm font-medium hover:bg-sage-600 disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
                  >
                    {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                    {saving
                      ? (heroImageBase64 && dropboxStatus === "connected" ? "Saving image…" : "Saving…")
                      : isEditMode ? "Save Changes" : others.some(n => queued.includes(n)) ? "Save and read the next" : "Save Recipe"}
                  </motion.button>
                )}
              </div>
            ) : (
              <p className="text-center text-xs text-ink-300">
                Your imported recipes are saved to your own Dropbox.
              </p>
            )}
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
