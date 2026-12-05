/** Date "di calendario" (scadenze, firme): 'YYYY-MM-DD' nell'API, Date locale nei datepicker. */
export function toIsoDate(d: Date | null | undefined): string | null {
  if (!d) return null;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function fromIsoDate(iso: string | null | undefined): Date | null {
  return iso ? new Date(`${iso}T00:00:00`) : null;
}

export function todayIso(): string {
  return toIsoDate(new Date())!;
}

/** Primo giorno del mese successivo: default della prima scadenza di un nuovo piano. */
export function firstOfNextMonth(now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth() + 1, 1);
}
