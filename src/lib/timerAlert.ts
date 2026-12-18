// Timer-finished feedback: vibration + a short chime. Notifications are
// deliberately not used (permission prompt = friction; Principle 1).

let ctx: AudioContext | null = null;

type AudioCtor = typeof AudioContext;

/** Call from a user gesture (starting a timer) so the browser allows sound later. */
export function primeAudio(): void {
  if (typeof window === "undefined") return;
  try {
    if (!ctx) {
      const Ctor: AudioCtor | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
      if (!Ctor) return;
      ctx = new Ctor();
    }
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    ctx = null;
  }
}

function beep(at: number, freq: number, length: number) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.25, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + length + 0.05);
}

export function playChime(): void {
  try {
    if (ctx) {
      const t = ctx.currentTime;
      beep(t, 880, 0.25);
      beep(t + 0.32, 880, 0.25);
      beep(t + 0.64, 1175, 0.5);
    }
  } catch {
    // sound is best-effort
  }
  try {
    navigator.vibrate?.([220, 120, 220, 120, 420]);
  } catch {
    // vibration is best-effort
  }
}
