import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
    addDays, addMonths, canStepClock, canStepDate, canStepDay, canStepTime, clampDate, CLOCK_STEP, clockOf, dateInWords, dayMonthInWords,
    dayNumberOf, dayRange, daysInMonth, dayWordKey, formatDate, HOUR_RANGE, inBounds, isLeap, isoOfDay, minuteRange, minutesOf, monthName,
    parseDate, parseTime, partOf, partRange, QUICK_PICK_KEYS, quickPickDate, stepClock, stepDate, stepDay, stepTime, todayIso, weekdayName,
    withoutYear, withPart, withYear, yearRange,
    YEAR_MAX, YEAR_MIN,
} from '../dateStep';
import EN from '../../../assets/i18n/app/EN.json';
import HR from '../../../assets/i18n/app/HR.json';

/**
 * Task 46 (weAndMe's task 51): the date and time a form chooses without typing (components/DateStep, components/TimeStep),
 * weAndMe's cases, then Na Terenu's day at a time and clock by 15 minutes (docs/LAYOUT-ONE-HAND.md §2, the event form).
 */
describe('a date chosen without typing (utils/dateStep.ts, task 46 = weAndMe\'s 51)', () => {
    it('reads and writes the forms\' YYYY-MM-DD, and --MM-DD for a year not known', () => {
        assert.deepEqual(parseDate('2026-11-29'), { y: 2026, m: 11, d: 29 });
        assert.deepEqual(parseDate('--02-29'), { y: null, m: 2, d: 29 });
        assert.equal(formatDate({ y: 2026, m: 3, d: 7 }), '2026-03-07');
        assert.equal(formatDate({ y: null, m: 12, d: 24 }), '--12-24');
        for (const bad of ['', null, undefined, '2026-13-01', '2026-00-10', '2026-04-31', '2027-02-29', '26-11-29', '2026-1-1', 'x']) {
            assert.equal(parseDate(bad), null, String(bad));
        }
        assert.deepEqual(parseDate(' 2028-02-29 '), { y: 2028, m: 2, d: 29 });
    });

    it('month ends and leap years', () => {
        assert.deepEqual([2024, 2025, 2026, 2028, 1900, 2000, 2100].map(isLeap), [true, false, false, true, false, true, false]);
        assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => daysInMonth(2026, m)), [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]);
        assert.equal(daysInMonth(2028, 2), 29);
        assert.equal(daysInMonth(null, 2), 29, 'a birthday on 29 February, year unknown');
        assert.equal(addDays('2026-12-31', 1), '2027-01-01');
        assert.equal(addDays('2028-02-28', 1), '2028-02-29');
        assert.equal(addDays('2026-03-01', -1), '2026-02-28');
        assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
        assert.equal(addMonths('2028-01-31', 1), '2028-02-29');
        assert.equal(addMonths('2026-12-15', 1), '2027-01-15');
        // Summer time (30 March 2026 in Europe) moves no day: they are counted in UTC.
        assert.equal(addDays('2026-03-28', 2), '2026-03-30');
    });

    it('each part steps inside its own range, no carry; a shorter month keeps the day on its last day', () => {
        assert.equal(stepDate('2026-11-29', 'day', 1), '2026-11-30');
        assert.equal(stepDate('2026-11-30', 'day', 1), '2026-11-30', 'no carry into December');
        assert.equal(canStepDate('2026-11-30', 'day', 1), false);
        assert.equal(stepDate('2026-11-01', 'day', -1), '2026-11-01');
        assert.equal(stepDate('2026-01-31', 'month', 1), '2026-02-28');
        assert.equal(stepDate('2028-01-31', 'month', 1), '2028-02-29');
        assert.equal(stepDate('2026-03-31', 'month', 1), '2026-04-30');
        assert.equal(stepDate('2026-12-10', 'month', 1), '2026-12-10', 'no carry into the next year');
        assert.equal(stepDate('2026-01-10', 'month', -1), '2026-01-10');
        assert.equal(stepDate('2028-02-29', 'year', 1), '2029-02-28');
        assert.equal(stepDate('2027-02-28', 'year', 1), '2028-02-28');
    });

    it('the day chosen last comes back where the month has it: 31 Jan → Feb 28 → Mar 31', () => {
        const feb = stepDate('2026-01-31', 'month', 1, { wanted: 31 });
        assert.equal(feb, '2026-02-28');
        assert.equal(stepDate(feb, 'month', 1, { wanted: 31 }), '2026-03-31');
        assert.equal(stepDate(feb, 'month', 1), '2026-03-28', 'without it, the day as it stands');
        assert.equal(stepDate('2029-02-28', 'year', -1, { wanted: 29 }), '2028-02-29');
    });

    it('min and max hold every press: it lands on them, and a press that would change nothing is off', () => {
        const b = { min: '2026-11-29', max: '2027-02-15' };
        assert.equal(stepDate('2026-11-29', 'day', -1, b), '2026-11-29');
        assert.equal(canStepDate('2026-11-29', 'day', -1, b), false);
        assert.equal(stepDate('2026-12-10', 'month', -1, b), '2026-11-29', 'November 10 is before min: min');
        assert.equal(stepDate('2027-01-20', 'month', 1, b), '2027-02-15', 'February 20 is after max: max');
        assert.equal(stepDate('2026-12-10', 'year', 1, b), '2027-02-15');
        assert.equal(canStepDate('2027-02-15', 'year', 1, b), false);
        assert.deepEqual(yearRange(b), { min: 2026, max: 2027 });
        assert.deepEqual(yearRange({}), { min: YEAR_MIN, max: YEAR_MAX });
        assert.equal(stepDate(`${YEAR_MAX}-06-01`, 'year', 1), `${YEAR_MAX}-06-01`);
        assert.equal(clampDate('2026-01-01', b), '2026-11-29');
        assert.equal(clampDate('2030-01-01', { max: '2027-02-15' }), '2027-02-15');
        assert.equal(clampDate('2026-12-24', b), '2026-12-24');
        assert.equal(inBounds('2026-12-24', b), true);
        assert.equal(inBounds('2026-11-28', b), false);
        assert.equal(inBounds('--12-24', b), false);
    });

    it('each part\'s numbers for its Stepper, narrowed to what has a day between min and max, and back to a date', () => {
        const b = { min: '2026-11-29', max: '2027-02-15' };
        assert.deepEqual(partRange('2026-11-30', 'day', b), { min: 29, max: 30 });
        assert.deepEqual(partRange('2026-12-10', 'day', b), { min: 1, max: 31 });
        assert.deepEqual(partRange('2027-02-03', 'day', b), { min: 1, max: 15 });
        assert.deepEqual(partRange('2026-12-10', 'month', b), { min: 11, max: 12 });
        assert.deepEqual(partRange('2027-01-10', 'month', b), { min: 1, max: 2 });
        assert.deepEqual(partRange('2026-12-10', 'year', b), { min: 2026, max: 2027 });
        assert.deepEqual(partRange('2026-02-10', 'day'), { min: 1, max: 28 });
        assert.deepEqual(partRange('--02-10', 'day'), { min: 1, max: 29 });
        assert.deepEqual(partRange('--02-10', 'month', b), { min: 1, max: 12 }, 'no year: no place on the line');
        assert.equal(withPart('2026-01-31', 'month', 2), '2026-02-28');
        assert.equal(withPart('2026-02-28', 'month', 3, { wanted: 31 }), '2026-03-31');
        assert.equal(withPart('2026-12-10', 'month', 11, b), '2026-11-29');
        assert.equal(withPart('2028-02-29', 'year', 2027), '2027-02-28');
        assert.equal(withPart('--02-29', 'year', 2027), '--02-29');
        assert.deepEqual(['day', 'month', 'year'].map((p) => partOf('2026-11-29', p as 'day')), [29, 11, 2026]);
        assert.equal(partOf('--11-29', 'year'), null);
        assert.equal(partOf('x', 'day'), null);
        // The time's: the hours, and the minutes to the hour's last grid line.
        assert.deepEqual(HOUR_RANGE, { min: 0, max: 23 });
        assert.deepEqual(minuteRange(5), { min: 0, max: 55, step: 5 });
        assert.deepEqual(minuteRange(1), { min: 0, max: 59, step: 1 });
    });

    it('a date with no year: day and month step, Feb 29 is a day, the year has no stepper', () => {
        assert.equal(stepDate('--02-28', 'day', 1), '--02-29');
        assert.equal(stepDate('--01-31', 'month', 1), '--02-29');
        assert.equal(stepDate('--03-15', 'year', 1), '--03-15');
        assert.equal(clampDate('--03-15', { min: '2026-01-01' }), '--03-15');
        // "Year unknown" and back: the year forgotten, then known again (29 February in 2027 is the 28th).
        assert.equal(withoutYear('2028-02-29'), '--02-29');
        assert.equal(withYear('--02-29', 2028), '2028-02-29');
        assert.equal(withYear('--02-29', 2027), '2027-02-28');
        assert.equal(withYear('--12-24', 2030, { max: '2027-12-31' }), '2027-12-31');
        assert.equal(withoutYear('x'), 'x');
    });

    it('the quick picks from the phone\'s today, with their words in HR and EN', () => {
        assert.equal(quickPickDate('today', '2026-11-29'), '2026-11-29');
        assert.equal(quickPickDate('tomorrow', '2026-12-31'), '2027-01-01');
        assert.equal(quickPickDate('inAWeek', '2026-11-29'), '2026-12-06');
        assert.equal(quickPickDate('inAMonth', '2026-01-31'), '2026-02-28');
        assert.equal(todayIso(new Date(2026, 10, 29, 23, 59)), '2026-11-29');
        const files = { EN, HR } as unknown as Record<string, { dateStep: Record<string, string> }>;
        for (const [lang, file] of Object.entries(files)) {
            for (const key of [...Object.values(QUICK_PICK_KEYS), 'dateStep.yesterday', 'dateStep.day', 'dateStep.month', 'dateStep.year', 'dateStep.hour',
                'dateStep.minute', 'dateStep.date', 'dateStep.time']) {
                const words = file.dateStep[key.replace('dateStep.', '')];
                assert.ok(typeof words === 'string' && words.trim(), `${lang} ${key}`);
            }
        }
        assert.equal(HR.dateStep.inAWeek, 'Za tjedan dana');
    });

    it('the weekday and the month in the app\'s two languages\' words, through Intl', () => {
        // 29 November 2026 is a Sunday.
        const sunday: Record<string, string> = { en: 'Sunday', hr: 'nedjelja' };
        for (const [locale, word] of Object.entries(sunday)) assert.equal(weekdayName('2026-11-29', locale), word, locale);
        assert.equal(weekdayName('2028-02-29', 'en'), 'Tuesday');
        assert.equal(weekdayName('--02-29', 'en'), null);
        assert.equal(weekdayName(null, 'en'), null);
        // The month as it stands alone: Croatian's "studeni", not the "studenoga" of a date.
        assert.equal(monthName(11, 'hr'), 'studeni');
        assert.equal(monthName(11, 'en'), 'November');
    });
});

describe('a time chosen without typing (utils/dateStep.ts TimeStep, task 46 = weAndMe\'s 51)', () => {
    it('reads HH:MM; the hour 0–23 with no carry', () => {
        assert.deepEqual(parseTime('07:05'), { h: 7, min: 5 });
        assert.deepEqual(parseTime('7:05'), { h: 7, min: 5 });
        for (const bad of ['', null, '24:00', '12:60', '1200', 'x']) assert.equal(parseTime(bad), null, String(bad));
        assert.equal(stepTime('07:05', 'hour', 1), '08:05');
        assert.equal(stepTime('23:05', 'hour', 1), '23:05');
        assert.equal(stepTime('00:05', 'hour', -1), '00:05');
        assert.equal(canStepTime('23:05', 'hour', 1), false);
    });

    it('minutes by 1 or by 5: a stored minute off the grid is kept until a press moves it', () => {
        assert.equal(stepTime('07:13', 'minute', 1, 1), '07:14');
        assert.equal(stepTime('07:13', 'minute', 1, 5), '07:15');
        assert.equal(stepTime('07:13', 'minute', -1, 5), '07:10');
        assert.equal(stepTime('07:15', 'minute', 1, 5), '07:20');
        assert.equal(stepTime('07:55', 'minute', 1, 5), '07:55', 'no carry into the hour');
        assert.equal(stepTime('07:57', 'minute', 1, 5), '07:57', 'the next grid line is past :59');
        assert.equal(stepTime('07:57', 'minute', -1, 5), '07:55');
        assert.equal(stepTime('07:59', 'minute', 1, 1), '07:59');
        assert.equal(stepTime('07:00', 'minute', -1, 5), '07:00');
        assert.equal(canStepTime('07:55', 'minute', 1, 5), false);
        assert.equal(canStepTime('07:56', 'minute', -1, 5), true);
    });
});

describe('Na Terenu\'s day at a time: ‹ − 1 dan · + 1 dan ›, the date in words (task 46; the event form, task 53)', () => {
    it('a day earlier or later, across the month\'s and the year\'s end and a leap day', () => {
        assert.equal(stepDay('2027-01-31', 1), '2027-02-01');
        assert.equal(stepDay('2027-03-01', -1), '2027-02-28');
        assert.equal(stepDay('2028-03-01', -1), '2028-02-29');
        assert.equal(stepDay('2026-12-31', 1), '2027-01-01');
        assert.equal(stepDay('2027-01-01', -1), '2026-12-31');
        assert.equal(stepDay('2026-11-30', 1), '2026-12-01');
        // Days in UTC: a summer-time change (29 March 2026, 25 October 2026) moves nothing.
        assert.equal(stepDay('2026-03-28', 1), '2026-03-29');
        assert.equal(stepDay('2026-03-29', 1), '2026-03-30');
        assert.equal(stepDay('2026-10-25', 1), '2026-10-26');
        assert.equal(isoOfDay(dayNumberOf('2026-12-08')!), '2026-12-08');
    });

    it('held inside min and max; outside them it comes back to its end, never the other way; no date stays as it is', () => {
        const b = { min: '2026-12-08', max: '2026-12-31' };
        assert.equal(stepDay('2026-12-08', -1, b), '2026-12-08');
        assert.equal(canStepDay('2026-12-08', -1, b), false);
        assert.equal(stepDay('2026-12-31', 1, b), '2026-12-31');
        assert.equal(canStepDay('2026-12-31', 1, b), false);
        assert.equal(stepDay('2026-12-09', -1, b), '2026-12-08');
        assert.equal(stepDay('2026-12-01', 1, b), '2026-12-08', 'below min: + comes in at min');
        assert.equal(stepDay('2026-12-01', -1, b), '2026-12-01', 'below min: − cannot move it');
        assert.equal(stepDay('2027-02-01', -1, b), '2026-12-31');
        assert.equal(stepDay('--12-24', 1), '--12-24');
        assert.equal(stepDay('x', 1), 'x');
        assert.deepEqual(dayRange({}), { min: dayNumberOf('1900-01-01'), max: dayNumberOf('2100-12-31') });
    });

    it('"Danas", "Sutra", "Jučer" next to today, else the day and the month; the whole date under it', () => {
        assert.equal(dayWordKey('2026-12-08', '2026-12-08'), 'dateStep.today');
        assert.equal(dayWordKey('2026-12-09', '2026-12-08'), 'dateStep.tomorrow');
        assert.equal(dayWordKey('2026-12-07', '2026-12-08'), 'dateStep.yesterday');
        assert.equal(dayWordKey('2027-01-01', '2026-12-31'), 'dateStep.tomorrow');
        assert.equal(dayWordKey('2026-12-10', '2026-12-08'), null);
        assert.equal(dayWordKey(null, '2026-12-08'), null);
        assert.equal([HR.dateStep.today, HR.dateStep.tomorrow, HR.dateStep.yesterday].join(' · '), 'Danas · Sutra · Jučer');
        assert.equal([EN.dateStep.today, EN.dateStep.tomorrow, EN.dateStep.yesterday].join(' · '), 'Today · Tomorrow · Yesterday');
        assert.equal(dayMonthInWords('2026-12-16', 'hr'), '16. prosinca');
        assert.equal(dayMonthInWords('2026-12-16', 'en'), 'December 16');
        assert.equal(dateInWords('2026-12-16', 'hr'), 'srijeda, 16. prosinca 2026.');
        assert.equal(dateInWords('2026-12-16', 'en'), 'Wednesday, December 16, 2026');
        assert.equal(dateInWords('--12-16', 'en'), null);
        assert.equal(dayMonthInWords(null, 'en'), null);
    });
});

describe('Na Terenu\'s clock by 15 minutes: the event form\'s times (task 46; task 53)', () => {
    it('± 15 min with the hour carrying, 00:00 to 23:45, no carry into another day', () => {
        assert.equal(CLOCK_STEP, 15);
        assert.equal(stepClock('17:00', 1), '17:15');
        assert.equal(stepClock('17:45', 1), '18:00');
        assert.equal(stepClock('18:00', -1), '17:45');
        assert.equal(stepClock('18:30', -1), '18:15');
        assert.equal(stepClock('23:45', 1), '23:45');
        assert.equal(canStepClock('23:45', 1), false);
        assert.equal(stepClock('00:00', -1), '00:00');
        assert.equal(canStepClock('00:00', -1), false);
        assert.equal(minutesOf('17:15'), 1035);
        assert.equal(clockOf(1035), '17:15');
        assert.equal(minutesOf('x'), null);
    });

    it('a stored time off the grid is kept until a press moves it, to the grid line on its side, never the wrong way', () => {
        assert.equal(stepClock('17:10', 1), '17:15');
        assert.equal(stepClock('17:10', -1), '17:00');
        assert.equal(stepClock('23:50', 1), '23:50', 'past the last line: + cannot move it');
        assert.equal(stepClock('23:50', -1), '23:45');
        assert.equal(stepClock('nope', 1), 'nope');
        // The hour and minute steppers by 15 too (the minute: :00 · :15 · :30 · :45).
        assert.deepEqual(minuteRange(15), { min: 0, max: 45, step: 15 });
        assert.equal(stepTime('17:30', 'minute', 1, 15), '17:45');
        assert.equal(stepTime('17:45', 'minute', 1, 15), '17:45');
    });
});
