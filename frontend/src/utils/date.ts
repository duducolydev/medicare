const FR_DAYS   = ['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];
const FR_MONTHS = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];

/** "MARDI 5 MAI 2026 · 14H22" — utilisé dans Topbar */
export function formatTopbarDate(): string {
  const now = new Date();
  const day   = FR_DAYS[now.getDay()].toUpperCase();
  const date  = now.getDate();
  const month = FR_MONTHS[now.getMonth()].toUpperCase();
  const year  = now.getFullYear();
  const h     = String(now.getHours()).padStart(2, '0');
  const m     = String(now.getMinutes()).padStart(2, '0');
  return `${day} ${date} ${month} ${year} · ${h}H${m}`;
}

/** "Semaine du 4 mai" depuis un lundi */
export function currentWeekLabel(): string {
  const now   = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  return `Semaine du ${monday.getDate()} ${FR_MONTHS[monday.getMonth()]}`;
}

/** Numéro de semaine ISO */
export function isoWeek(d = new Date()): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil((((t as unknown as number) - (yearStart as unknown as number)) / 86400000 + 1) / 7);
}

/** "SEMAINE 19 · 4 — 8 MAI 2026" */
export function currentWeekHeader(): string {
  const now    = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const friday = new Date(monday);
  friday.setDate(monday.getDate() + 4);
  const month  = FR_MONTHS[friday.getMonth()].toUpperCase();
  return `SEMAINE ${isoWeek(now)} · ${monday.getDate()} — ${friday.getDate()} ${month} ${now.getFullYear()}`;
}

/** Retourne les 5 jours ouvrés (Lun–Ven) de la semaine à `offset` semaines de maintenant */
export function getWeekDates(offset = 0): Date[] {
  const now    = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7) + offset * 7);
  monday.setHours(0, 0, 0, 0);
  return Array.from({ length: 5 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
}

/** "SEMAINE 19 · 4 — 8 MAI 2026" pour un offset donné */
export function weekHeader(offset = 0): string {
  const days   = getWeekDates(offset);
  const monday = days[0];
  const friday = days[4];
  const month  = FR_MONTHS[friday.getMonth()].toUpperCase();
  return `SEMAINE ${isoWeek(monday)} · ${monday.getDate()} — ${friday.getDate()} ${month} ${friday.getFullYear()}`;
}

/** "Semaine du 4 mai" pour un offset donné */
export function weekLabel(offset = 0): string {
  const monday = getWeekDates(offset)[0];
  return `Semaine du ${monday.getDate()} ${FR_MONTHS[monday.getMonth()]}`;
}

/** Formate un montant avec le symbole de devise */
export function formatAmount(amount: number, currency: string): string {
  const symbols: Record<string, string> = { XOF: 'FCFA', XAF: 'FCFA', EUR: '€', USD: '$', GNF: 'GNF', MRO: 'MRU' };
  const symbol = symbols[currency] ?? currency;
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(2)}M ${symbol}`;
  if (amount >= 1_000)     return `${(amount / 1_000).toFixed(0)} ${symbol}`;
  return `${amount} ${symbol}`;
}
