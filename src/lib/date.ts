export const BUSINESS_TIME_ZONE = 'Europe/Rome';

function partsFor(date: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);

  const values: Record<string, string> = {};

  for (const part of parts) {
    if (
      part.type === 'year' ||
      part.type === 'month' ||
      part.type === 'day'
    ) {
      values[part.type] = part.value;
    }
  }

  return {
    year: values.year,
    month: values.month,
    day: values.day
  };
}

export function businessDateISO(date = new Date()) {
  const { year, month, day } = partsFor(date);
  return `${year}-${month}-${day}`;
}

export function businessMonthStartISO(date = new Date()) {
  return `${businessDateISO(date).slice(0, 7)}-01`;
}

export function businessYesterdayISO(date = new Date()) {
  // Noon UTC avoids DST edge cases when stepping calendar dates.
  const { year, month, day } = partsFor(date);
  const utcNoon = new Date(
    Date.UTC(Number(year), Number(month) - 1, Number(day), 12, 0, 0)
  );
  utcNoon.setUTCDate(utcNoon.getUTCDate() - 1);

  return businessDateISO(utcNoon);
}

export function formatDate(value?: string | null) {
  if (!value) return '—';

  // DATE columns arrive as YYYY-MM-DD. Format directly without creating
  // a Date object, which prevents timezone shifting.
  const plainDate = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);

  if (plainDate) {
    return `${plainDate[3]}.${plainDate[2]}.${plainDate[1]}`;
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(parsed);

  const values: Record<string, string> = {};
  for (const part of parts) values[part.type] = part.value;

  return `${values.day}.${values.month}.${values.year}`;
}

export function formatDateTime(value?: string | null) {
  if (!value) return '—';

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(parsed);

  const values: Record<string, string> = {};
  for (const part of parts) values[part.type] = part.value;

  return `${values.day}.${values.month}.${values.year} ${values.hour}:${values.minute}`;
}

export function displayDateToISO(value: string) {
  const trimmed = value.trim();

  // People also type 3.12.2026 or 3/12/2026. ISO is how dates are already stored.
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  const display = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(trimmed);
  const parts = iso ? iso.slice(1) : display?.slice(1).reverse();
  if (!parts) return null;

  const [year, month, day] = parts;
  const candidate = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;

  // Calendar validation.
  const test = new Date(
    Date.UTC(Number(year), Number(month) - 1, Number(day), 12)
  );

  if (
    test.getUTCFullYear() !== Number(year) ||
    test.getUTCMonth() + 1 !== Number(month) ||
    test.getUTCDate() !== Number(day)
  ) {
    return null;
  }

  return candidate;
}

/** HH:MM for a time typed as 07:30, 7:30 or 7.30, or answered by the database as 07:30:00. */
export function displayTimeToHHMM(value: string) {
  const time = /^(\d{1,2})[:.](\d{2})(?::\d{2}(?:\.\d{1,6})?)?$/.exec(value.trim());
  if (!time) return null;

  const [, hour, minute] = time;
  // 24:00 is the end of the day.
  if (Number(minute) > 59 || Number(hour) * 60 + Number(minute) > 24 * 60) return null;

  return `${hour.padStart(2, '0')}:${minute}`;
}
