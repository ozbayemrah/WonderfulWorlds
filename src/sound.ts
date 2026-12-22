// Tiny synthesized UI sounds (no audio files yet). The AudioContext is only
// created on the first user gesture, as browsers require.

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(from: number, to: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime + delay;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t0);
  osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  pick() {
    tone(480, 760, 0.09, 'triangle', 0.12);
  },
  place() {
    tone(260, 540, 0.13, 'sine', 0.28);
    tone(980, 1400, 0.09, 'triangle', 0.07, 0.06);
  },
  remove() {
    tone(520, 170, 0.2, 'sine', 0.2);
  },
  /** bubbly pop for items dropped in the air */
  poof() {
    tone(620, 1500, 0.07, 'triangle', 0.16);
    tone(420, 130, 0.2, 'sine', 0.16, 0.04);
  },
  /** pitch climbs with the new level, so a hill "sings" upward */
  raise(level: number) {
    const base = 220 * Math.pow(1.335, level - 1);
    tone(base, base * 1.6, 0.14, 'sine', 0.24);
  },
  lower(level: number) {
    const base = 300 * Math.pow(1.335, level - 1);
    tone(base, base * 0.55, 0.16, 'triangle', 0.2);
  },
  /** little arpeggio: falling into night, rising into day */
  chime(night: boolean) {
    const notes = [523, 659, 784, 1047];
    (night ? [...notes].reverse() : notes).forEach((n, i) => tone(n, n, 0.35, 'sine', 0.1, i * 0.09));
  },
  deny() {
    tone(150, 120, 0.08, 'square', 0.05);
  },
};
