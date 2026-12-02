export const BEST_KEY = 'wreckline.best';

export function parseBest(stored: string | null): number {
  const value = Number(stored);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function loadBest(): number {
  try {
    return parseBest(window.localStorage.getItem(BEST_KEY));
  } catch {
    return 0;
  }
}

export function saveBest(score: number): void {
  try {
    window.localStorage.setItem(BEST_KEY, String(Math.floor(score)));
  } catch {
    return;
  }
}
