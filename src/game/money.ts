export function isMoney(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
}
export function isPositiveMoney(n: unknown): n is number {
  return isMoney(n) && n > 0;
}
export function splitPot(total: number, count: number): number[] {
  if (!isMoney(total) || !isPositiveMoney(count)) throw new RangeError("VALIDATION_ERROR");
  const share = Math.floor(total / count);
  const remainder = total - share * count;
  return Array.from({ length: count }, (_, i) => share + (i === 0 ? remainder : 0));
}
