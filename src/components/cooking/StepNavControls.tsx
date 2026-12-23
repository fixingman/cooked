"use client";
import { ChevronLeft, ChevronRight, Pause, Play, ChefHat } from "lucide-react";
import { motion } from "framer-motion";
import { ProgressRing, RING_COLOR, RING_TRACK_COLOR } from "@/components/ui/ProgressRing";

interface StepNavControlsProps {
  currentStep: number;
  totalSteps: number;
  isRunning: boolean;
  hasTimer: boolean;
  onPrev: () => void;
  onNext: () => void;
  onToggleTimer: () => void;
  onAddMinute: () => void;
}

export function StepNavControls({
  currentStep,
  totalSteps,
  isRunning,
  hasTimer,
  onPrev,
  onNext,
  onToggleTimer,
  onAddMinute,
}: StepNavControlsProps) {
  const progress = (currentStep - 1) / Math.max(1, totalSteps - 1);

  return (
    <div className="w-full flex items-center justify-between px-4 min-[360px]:px-6">
      {/* Prev */}
      <motion.button
        whileTap={{ scale: 0.88 }}
        onClick={onPrev}
        disabled={currentStep === 1}
        className="w-12 h-12 rounded-full bg-parchment-200 border border-parchment-300 flex items-center justify-center text-ink-700 disabled:opacity-30 transition-opacity"
      >
        <ChevronLeft size={22} />
      </motion.button>

      {/* Centre: progress ring + play/pause. "+1 min" hangs off it so the ring stays centred. */}
      <div className="relative">
        <ProgressRing progress={progress} size={72} strokeWidth={3.5} color={RING_COLOR} trackColor={RING_TRACK_COLOR}>
          {hasTimer ? (
            <motion.button
              whileTap={{ scale: 0.88 }}
              onClick={onToggleTimer}
              className="w-10 h-10 rounded-full bg-sage-500 flex items-center justify-center text-white"
            >
              {isRunning ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" className="ml-0.5" />}
            </motion.button>
          ) : (
            <div className="text-xs font-medium text-ink-600 tabular-nums">
              {currentStep}/{totalSteps}
            </div>
          )}
        </ProgressRing>
        {hasTimer && (
          <div className="absolute left-full inset-y-0 flex items-center pl-1 min-[360px]:pl-3">
            <motion.button
              whileTap={{ scale: 0.88 }}
              onClick={onAddMinute}
              aria-label="Add one minute"
              className="w-9 h-9 min-[360px]:w-10 min-[360px]:h-10 rounded-full bg-parchment-200 border border-parchment-300 text-sm font-semibold text-ink-700 tabular-nums"
            >
              +1
            </motion.button>
          </div>
        )}
      </div>

      {/* Next / Finish on last step */}
      <motion.button
        whileTap={{ scale: 0.88 }}
        onClick={onNext}
        className="w-12 h-12 rounded-full bg-sage-500 flex items-center justify-center text-white shadow-card-md"
      >
        {currentStep < totalSteps ? <ChevronRight size={22} /> : <ChefHat size={20} />}
      </motion.button>
    </div>
  );
}
