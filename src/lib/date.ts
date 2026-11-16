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

  if (!trimmed) return null;

  // Also accept ISO internally so older saved values do not break.
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (iso) return trimmed;

  const display = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(trimmed);
  if (!display) return null;

  const [, day, month, year] = display;
  const candidate = `${year}-${month}-${day}`;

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
