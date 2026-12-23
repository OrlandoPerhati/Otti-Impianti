/**
 * An amount typed as 2,5 or 2.5. Null when it is not a number, or when it could be two
 * different ones: "1.000" is a thousand in Italian and one in English.
 */
export function amountFromText(value: string): number | null {
  const text = value.trim();
  if (!/^\d+(?:[.,]\d+)?$/.test(text) || /^[1-9]\d{0,2}[.,]\d{3}$/.test(text)) return null;
  return Number(text.replace(",", "."));
}
