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

// ---- ambient wind: looped noise through a bandpass, swelling with gusts ----
let windNodes: { gain: GainNode; filter: BiquadFilterNode } | null = null;

/** start the wind bed (call from a user gesture) */
export function startWind(): void {
  const a = audio();
  if (!a || windNodes) return;
  const len = a.sampleRate * 3;
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  // brown-ish noise: softer and lower than white noise
  let last = 0;
  for (let i = 0; i < len; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 3.5;
  }
  const src = a.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const filter = a.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 500;
  filter.Q.value = 0.6;
  const gain = a.createGain();
  gain.gain.value = 0;
  src.connect(filter).connect(gain).connect(a.destination);
  src.start();
  windNodes = { gain, filter };
}

/** strength 0..1 (from wind.gust) */
export function setWind(strength: number): void {
  if (!windNodes || !ctx) return;
  const t = ctx.currentTime;
  windNodes.gain.gain.setTargetAtTime(0.05 + 0.22 * strength, t, 0.6);
  windNodes.filter.frequency.setTargetAtTime(320 + 520 * strength, t, 0.6);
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
  /** sparkly rising arpeggio */
  save() {
    [659, 784, 988, 1319].forEach((n, i) => tone(n, n * 1.01, 0.22, 'triangle', 0.12, i * 0.07));
  },
  /** soft "whoomp" as a world rises */
  open() {
    tone(180, 420, 0.35, 'sine', 0.2);
    tone(700, 1100, 0.2, 'triangle', 0.06, 0.2);
  },
  deny() {
    tone(150, 120, 0.08, 'square', 0.05);
  },
};
