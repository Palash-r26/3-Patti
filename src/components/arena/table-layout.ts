export const CORNER_SEATS: Record<number, ReadonlyArray<readonly [number, number]>> = {
  2: [
    [22, 68],
    [78, 22],
  ],
  3: [
    [22, 68],
    [22, 22],
    [78, 22],
  ],
  4: [
    [18, 68],
    [21, 20],
    [79, 20],
    [82, 68],
  ],
  5: [
    [18, 68],
    [20, 21],
    [50, 17],
    [80, 21],
    [82, 68],
  ],
  6: [
    [19, 68],
    [11, 45],
    [22, 20],
    [78, 20],
    [89, 45],
    [81, 68],
  ],
  7: [
    [19, 68],
    [11, 45],
    [22, 20],
    [50, 16],
    [78, 20],
    [89, 45],
    [81, 68],
  ],
  8: [
    [20, 69],
    [11, 45],
    [22, 20],
    [50, 16],
    [78, 20],
    [89, 45],
    [80, 69],
    [50, 76],
  ],
};

export const CHIP_TONES = [
  "is-gold",
  "is-crimson",
  "is-blue",
  "is-emerald",
  "is-purple",
  "is-amber",
  "is-teal",
] as const;

export function getCornerPosition(index: number, count: number): readonly [number, number] {
  const preset = CORNER_SEATS[count];
  if (preset?.[index]) return preset[index];
  const angle = Math.PI / 2 + (index * 2 * Math.PI) / Math.max(1, count);
  return [50 + 34 * Math.cos(angle), 50 + 33 * Math.sin(angle)];
}

export function pickRandomIndex(count: number): number {
  if (count <= 1) return 0;
  return (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) % count;
}

export function playTableCue(frequency = 520) {
  if (typeof window === "undefined" || localStorage.getItem("arena-sound") !== "true") return;
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = frequency;
    gain.gain.value = 0.025;
    osc.start();
    osc.stop(ctx.currentTime + 0.1);
    osc.onended = () => void ctx.close();
  } catch {
    /* ignore audio errors */
  }
}
