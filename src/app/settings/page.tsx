"use client";
import { useMounted } from "@/hooks/useMounted";
import { asGoal } from "@/lib/goals";
import Image from "next/image";
import { useState } from "react";
import { Flame, Archive } from "lucide-react";
import { AnimatePresence } from "framer-motion";
import { UnitToggle } from "@/components/settings/UnitToggle";
import { DietaryPreferences } from "@/components/settings/DietaryPreferences";
import { AIIntegrationToggle } from "@/components/settings/AIIntegrationToggle";
import { ClaudeAccount } from "@/components/settings/ClaudeAccount";
import { TimingLogSection } from "@/components/settings/TimingLogSection";
import { ThermomixToggle } from "@/components/settings/ThermomixToggle";
import { ThermomixEnrichSection } from "@/components/settings/ThermomixEnrichSection";
import { DropboxConnect } from "@/components/settings/DropboxConnect";
import { RefreshImportsSection } from "@/components/settings/RefreshImportsSection";
import { ImageRefreshSection } from "@/components/settings/ImageRefreshSection";
import { PantryModal } from "@/components/pantry/PantryModal";
import { WhatsNew } from "@/components/settings/WhatsNew";
import { APP_VERSION } from "@/lib/version";
import { useSettings } from "@/hooks/useSettings";
import { usePantry } from "@/hooks/usePantry";
import { DEFAULT_SETTINGS } from "@/types/settings";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-8">
      <h2 className="font-display text-label uppercase tracking-widest text-ink-400 mb-4">{title}</h2>
      <div className="bg-parchment-200 border border-parchment-300 rounded-card px-4">
        {children}
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { settings: saved, update, toggleDietary } = useSettings();
  const { items } = usePantry();
  const [pantryOpen, setPantryOpen] = useState(false);
  // Saved values are read from localStorage, which the server cannot know: until mounted, show what
  // the server showed. Otherwise React redraws the page or keeps a switch in the wrong state (BUG-021).
  const mounted = useMounted();
  const settings = mounted ? saved : DEFAULT_SETTINGS;
  const pantryItems = mounted ? items : [];

  return (
    <div className="px-4 py-6 md:px-8 max-w-lg mx-auto">
      <div className="flex items-center gap-3 mb-8">
        <div className="w-10 h-10 bg-saffron-500 rounded-xl flex items-center justify-center">
          <Flame size={20} className="text-white" />
        </div>
        <div>
          <h1 className="font-display text-xl font-semibold text-ink-900">Cooked</h1>

          <p className="text-xs text-ink-400">v{APP_VERSION} — Your cooking companion</p>
        </div>
      </div>

      {/* Preferences — how you like to cook */}
      <Section title="Preferences">
        <div className="py-4">
          <UnitToggle value={settings.units} onChange={(v) => update({ units: v })} />
        </div>
        <div className="border-t border-parchment-300 py-4">
          <DietaryPreferences
              selected={settings.dietaryPreferences}
              onToggle={toggleDietary}
              goal={asGoal(settings.goal)}
              onGoal={(goal) => update({ goal })}
            />
        </div>
      </Section>

      {/* AI — suggestions & generation */}
      <Section title="AI">
        <AIIntegrationToggle
          enabled={settings.aiEnabled}
          onToggle={() => update({ aiEnabled: !settings.aiEnabled })}
        />
        <ClaudeAccount />
        <TimingLogSection />
      </Section>

      {/* Thermomix — toggle + retroactive enrichment */}
      <Section title="Thermomix">
        <ThermomixToggle
          enabled={settings.thermomixEnabled}
          onToggle={() => update({ thermomixEnabled: !settings.thermomixEnabled })}
        />
        <div className="border-t border-parchment-300">
          <ThermomixEnrichSection />
        </div>
      </Section>

      {/* Pantry */}
      <Section title="Pantry">
        <div className="py-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <Archive size={18} className="text-ink-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-ink-800">My Pantry</p>
                <p className="text-xs text-ink-400 mt-0.5">
                  {pantryItems.length === 0
                    ? "No items yet"
                    : `${pantryItems.length} item${pantryItems.length !== 1 ? "s" : ""}${pantryItems.filter(i => i.low).length > 0 ? ` · ${pantryItems.filter(i => i.low).length} running low` : ""}`}
                </p>
              </div>
            </div>
            <button
              onClick={() => setPantryOpen(true)}
              className="shrink-0 text-xs font-medium px-3 py-1.5 rounded-lg bg-ink-900 text-parchment-100 transition-opacity"
            >
              Manage
            </button>
          </div>
        </div>
      </Section>

      {/* Sync — cloud storage & images */}
      <Section title="Sync">
        <DropboxConnect />
        <div className="border-t border-parchment-300">
          <ImageRefreshSection />
        </div>
        <div className="border-t border-parchment-300 empty:hidden">
          <RefreshImportsSection />
        </div>
      </Section>

      {/* What's New — user-facing release notes */}
      <Section title="What's New">
        <WhatsNew />
      </Section>

      <div className="flex flex-col items-center gap-1 pt-2 pb-4">
        <Image src="/illustrations/rolling_pin.svg?v=2" width={616} height={246} unoptimized alt="" className="h-20 w-auto opacity-60" />
        <p className="text-center text-xs text-ink-300">Made with care.</p>
      </div>

      <AnimatePresence>
        {pantryOpen && <PantryModal onClose={() => setPantryOpen(false)} />}
      </AnimatePresence>
    </div>
  );
}
