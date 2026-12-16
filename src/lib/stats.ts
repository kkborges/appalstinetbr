/** Utilidades de estatística (meses em UTC). */
export const MONTHS_PT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export function monthStart(date: Date, offset = 0) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1));
}
export function monthKey(d: Date) {
  return `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
}
/** Variação percentual; null quando não há base de comparação (evita "+∞%"). */
export function growth(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}
/** Lista dos últimos N meses (do mais antigo ao atual) com rótulo. */
export function lastMonths(now: Date, n: number) {
  return Array.from({ length: n }, (_, i) => {
    const start = monthStart(now, -(n - 1 - i));
    return { key: monthKey(start), label: `${MONTHS_PT[start.getUTCMonth()]}/${String(start.getUTCFullYear()).slice(2)}`, start };
  });
}
