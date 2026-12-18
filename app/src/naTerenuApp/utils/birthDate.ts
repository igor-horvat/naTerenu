import { dateLocale } from './dateLocale';

/**
 * A birth date as people type it in Croatia ("4.3.2015", "04.03.2015.", also "2015-03-04")
 * -> the API's calendar day 'YYYY-MM-DD', or null when it is not a real day. A calendar day,
 * never an instant: no time zone is involved.
 */
export const parseBirthDate = (text: string): string | null => {
    const s = text.trim().replace(/\s+/g, '');
    let y = 0, m = 0, d = 0;
    const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
    const hr = /^(\d{1,2})[./](\d{1,2})[./](\d{4})\.?$/.exec(s);
    if (iso) { y = Number(iso[1]); m = Number(iso[2]); d = Number(iso[3]); }
    else if (hr) { d = Number(hr[1]); m = Number(hr[2]); y = Number(hr[3]); }
    else return null;
    const date = new Date(Date.UTC(y, m - 1, d));
    if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
    if (y < 1900) return null;
    return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

/** '2015-03-04' (or the same day with a time after it) -> "4. 3. 2015." in the app's language. */
export const formatBirthDate = (value: string | null | undefined): string => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ''));
    if (!m) return '';
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'numeric', year: 'numeric' });
};
