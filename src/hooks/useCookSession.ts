"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  addTime, clearSession, isRunning, loadSession, newTimer, pauseTimer, saveSession,
  settleTimers, startTimer, timerRemaining, type CookTimer,
} from "@/lib/cookSession";
import { playChime, primeAudio } from "@/lib/timerAlert";

export interface TimerAlert {
  stepId: string;
  silent: boolean; // finished while the page was closed
}

interface Init {
  stepIndex: number;
  timers: Record<string, CookTimer>;
  done: string[];
  alerts: TimerAlert[];
  resumed: boolean;
}

function readInit(recipeId: string, order: number[]): Init {
  const empty: Init = { stepIndex: 0, timers: {}, done: [], alerts: [], resumed: false };
  if (typeof window === "undefined") return empty;
  const now = Date.now();
  const saved = loadSession(recipeId, order, now, window.localStorage);
  if (!saved) return empty;
  const { timers, finished } = settleTimers(saved.timers, now);
  return {
    stepIndex: saved.stepIndex,
    timers,
    done: saved.done ?? [],
    alerts: finished.map((stepId) => ({ stepId, silent: true })),
    resumed: saved.stepIndex > 0 || Object.keys(timers).length > 0,
  };
}

/**
 * Step position + per-step timers for cook mode.
 * - Persists to localStorage (device-local) so a reload resumes where you were.
 * - Timers use absolute end times; the 500 ms ticker only runs while one is running.
 * - Every step keeps its own timer, so moving on never discards a running one.
 */
export function useCookSession(recipeId: string, order: number[]) {
  const stepCount = order.length;
  const [init] = useState(() => readInit(recipeId, order));
  const [stepIndex, setStepIndex] = useState(init.stepIndex);
  const [timers, setTimers] = useState(init.timers);
  const [done, setDone] = useState(init.done);
  const [alerts, setAlerts] = useState<TimerAlert[]>(init.alerts);
  const [resumed, setResumed] = useState(init.resumed);
  const [now, setNow] = useState(() => Date.now());
  const clearedRef = useRef(false);

  const anyRunning = Object.values(timers).some(isRunning);

  // Ticker — Web Worker (not throttled in background tabs), setInterval fallback.
  useEffect(() => {
    if (!anyRunning) return;
    setNow(Date.now());
    let worker: Worker | null = null;
    let interval: ReturnType<typeof setInterval> | null = null;
    const tick = () => setNow(Date.now());
    try {
      worker = new Worker("/timer-worker.js");
      worker.onmessage = tick;
      worker.postMessage("start");
    } catch {
      interval = setInterval(tick, 500);
    }
    const onVisible = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      if (worker) { worker.postMessage("stop"); worker.terminate(); }
      if (interval) clearInterval(interval);
    };
  }, [anyRunning]);

  // Settle finished timers → alert.
  useEffect(() => {
    if (!anyRunning) return;
    const { timers: settled, finished } = settleTimers(timers, now);
    if (finished.length === 0) return;
    setTimers(settled);
    setAlerts((prev) => [...prev, ...finished.map((stepId) => ({ stepId, silent: false }))]);
    playChime();
  }, [now, timers, anyRunning]);

  // Flash the tab title while an alert is pending and the page is hidden.
  useEffect(() => {
    if (alerts.length === 0) return;
    const original = document.title;
    const flash = () => { document.title = document.hidden ? "⏱ Timer done — Cooked" : original; };
    flash();
    document.addEventListener("visibilitychange", flash);
    return () => {
      document.removeEventListener("visibilitychange", flash);
      document.title = original;
    };
  }, [alerts.length]);

  // Persist.
  useEffect(() => {
    if (clearedRef.current) return;
    saveSession(recipeId, { stepIndex, timers, done, order }, Date.now(), window.localStorage);
  }, [recipeId, stepIndex, timers, done, order]);

  const toggleTimer = useCallback((stepId: string, total: number) => {
    if (total <= 0) return;
    primeAudio();
    const t = Date.now();
    setNow(t);
    setTimers((prev) => {
      const cur = prev[stepId] ?? newTimer(total);
      return { ...prev, [stepId]: isRunning(cur) ? pauseTimer(cur, t) : startTimer(cur, t) };
    });
    setAlerts((prev) => prev.filter((a) => a.stepId !== stepId));
  }, []);

  const addMinute = useCallback((stepId: string, total: number) => {
    if (total <= 0) return;
    primeAudio();
    const t = Date.now();
    setNow(t);
    setTimers((prev) => ({ ...prev, [stepId]: addTime(prev[stepId] ?? newTimer(total), 60, t) }));
    setAlerts((prev) => prev.filter((a) => a.stepId !== stepId));
  }, []);

  const dismissAlert = useCallback((stepId: string) => {
    setAlerts((prev) => prev.filter((a) => a.stepId !== stepId));
  }, []);

  const goTo = useCallback((i: number) => setStepIndex(Math.min(Math.max(0, i), stepCount - 1)), [stepCount]);

  const startOver = useCallback(() => {
    setStepIndex(0);
    setTimers({});
    setDone([]);
    setAlerts([]);
    setResumed(false);
  }, []);

  const toggleDone = useCallback((id: string) => {
    setDone((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  /** Call when the cook is finished: forget the saved session. */
  const finish = useCallback(() => {
    clearedRef.current = true;
    clearSession(recipeId, window.localStorage);
  }, [recipeId]);

  const remainingFor = useCallback(
    (stepId: string, total: number) => {
      const t = timers[stepId];
      return t ? timerRemaining(t, now) : total;
    },
    [timers, now]
  );

  return {
    stepIndex, goTo, timers, alerts, dismissAlert, resumed, dismissResumed: () => setResumed(false),
    toggleTimer, addMinute, remainingFor, isTimerRunning: (stepId: string) => !!timers[stepId] && isRunning(timers[stepId]),
    startOver, finish, done, toggleDone,
  };
}
