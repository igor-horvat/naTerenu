import React, { useEffect, useRef } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { dateLocale } from '../../utils/dateLocale';
import {
    clampDate, dateInWords, dayMonthInWords, dayNumberOf, dayRange, dayWordKey, inBounds, isoOfDay, monthName, parseDate, partOf, partRange,
    QUICK_PICK_KEYS, quickPickDate, todayIso, weekdayName, withoutYear, withPart, withYear, type DatePart, type QuickPickKind,
} from '../../utils/dateStep';
import { Choice } from '../Choice';
import { Stepper } from '../Stepper';
import { makeStyles } from './styles';

/** A quick pick: one of the usual ones (worked out from today), or a form's own date with its words. */
export type DatePick = QuickPickKind | { label: string; date: string };

interface DateStepProps {
    /** `YYYY-MM-DD`; `--MM-DD` while the year is unknown; null for none. */
    value: string | null;
    onChange: (value: string | null) => void;
    /**
     * Na Terenu's day stepper (docs/LAYOUT-ONE-HAND.md §2, the event form: "‹ − 1 dan · + 1 dan ›, Danas / Sutra / the date in
     * words"): one Stepper whose − and + move the date by a day, across the month's and the year's end, its value "Danas",
     * "Sutra", "Jučer" or the day and the month, the whole date under it. Without it: weAndMe's day, month and year Steppers.
     */
    byDay?: boolean;
    /** The quick picks, big buttons above the steppers (Danas, Sutra, Za tjedan dana …); one outside min / max is left out. */
    picks?: readonly DatePick[];
    /** The first and the last date allowed, `YYYY-MM-DD`. */
    min?: string | null;
    max?: string | null;
    /**
     * The "none" choice, under the steppers: for the whole date (`part: 'date'`: the value is null) or for its year (`part:
     * 'year'`: the value is `--MM-DD`). A second tap brings the date back.
     */
    none?: { label: string; part: 'date' | 'year' };
    /** Today, `YYYY-MM-DD` (default the phone's): where the quick picks and Danas / Sutra count from. */
    today?: string;
    /** The steppers' testIDs: `<testID>-day` (the day stepper: `<testID>`), `-month`, `-year`, each with its `-minus` / `-plus`. */
    testID?: string;
}

/**
 * A date chosen without typing (task 46 = weAndMe's task 51; docs/LAYOUT-ONE-HAND.md §2 "A form asks one question per
 * screen"): Choice buttons for the quick picks a form passes, then day, month and year Steppers with the weekday written under
 * them, or (`byDay`) one day Stepper; an optional "none". The date arithmetic is utils/dateStep.ts (tested): each part steps
 * inside its own range, no carry; a shorter month keeps the day on its last day and gives back the day chosen last where the
 * next month has it (31 Jan → Feb 28 → Mar 31); the day stepper carries across the month's end; min and max hold every press.
 * The words in the app's language (`dateLocale()`). JavaScript only, no native picker. Used since task 53 by the event form
 * (`byDay`: Koji dan?, the end day, Do) and Moj profil trenera's dates; the medical exam's is task 59's.
 */
export function DateStep({ value, onChange, byDay, picks, min, max, none, today, testID }: DateStepProps) {
    const { t } = useTranslation();
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const locale = dateLocale();
    const bounds = { min, max };
    const now = today ?? todayIso();
    const parts = parseDate(value);
    // The day chosen last: a month or a year that has it brings it back.
    const wanted = useRef(parts?.d ?? 1);
    // The date before "none" was chosen, to come back to.
    const lastDate = useRef<string>(value && parts?.y !== null && parts ? value : clampDate(now, bounds));
    useEffect(() => {
        if (value && parseDate(value)?.y) lastDate.current = value;
    }, [value]);

    const pickDate = (p: DatePick) => (typeof p === 'string' ? quickPickDate(p, now) : p.date);
    const pickLabel = (p: DatePick) => (typeof p === 'string' ? t(QUICK_PICK_KEYS[p]) : p.label);
    const shownPicks = (picks ?? []).filter((p) => inBounds(pickDate(p), bounds));
    const choose = (iso: string) => {
        wanted.current = parseDate(iso)?.d ?? wanted.current;
        onChange(iso);
    };
    const noneOn = none ? (none.part === 'date' ? value === null : !!parts && parts.y === null) : false;
    const toggleNone = () => {
        if (!none) return;
        if (none.part === 'date') return onChange(noneOn ? clampDate(lastDate.current, bounds) : null);
        if (!value) return;
        // The year comes back as it was before the year was unknown, else this year.
        const y = parseDate(lastDate.current)?.y ?? parseDate(now)?.y ?? new Date().getFullYear();
        onChange(noneOn ? withYear(value, y, bounds) : withoutYear(value));
    };

    const stepper = (part: DatePart) => {
        if (!value || !parts) return null;
        const n = partOf(value, part);
        if (n === null) return null;
        const range = partRange(value, part, bounds);
        const words = t(`dateStep.${part}`);
        return (
            <Stepper
                key={part}
                value={n}
                min={range.min}
                max={range.max}
                label={words}
                unit={words}
                format={part === 'month' ? (m) => monthName(m, locale) : undefined}
                testID={testID ? `${testID}-${part}` : undefined}
                onChange={(v) => {
                    if (v === null) return;
                    if (part === 'day') wanted.current = v;
                    onChange(withPart(value, part, v, { ...bounds, wanted: wanted.current }));
                }}
            />
        );
    };

    // Na Terenu's day stepper: the date as a day number, a day per press (utils/dateStep.ts stepDay's rule).
    const dayStepper = () => {
        const n = dayNumberOf(value);
        if (!value || n === null) return null;
        const range = dayRange(bounds);
        const wordOf = (d: number) => {
            const iso = isoOfDay(d);
            const key = dayWordKey(iso, now);
            return key ? t(key) : (dayMonthInWords(iso, locale) ?? iso);
        };
        return (
            <Stepper
                value={n}
                min={range.min}
                max={range.max}
                label={t('dateStep.date')}
                unit={dateInWords(value, locale)}
                format={wordOf}
                testID={testID}
                onChange={(d) => { if (d !== null) choose(isoOfDay(d)); }}
            />
        );
    };
    const weekday = weekdayName(value, locale);

    // Two quick picks to a row, each half wide.
    const rows: DatePick[][] = [];
    for (let i = 0; i < shownPicks.length; i += 2) rows.push(shownPicks.slice(i, i + 2));

    return (
        <View style={[styles.box, { gap: sizes.gap }]}>
            {rows.map((row, i) => (
                <View key={i} style={[styles.pickRow, { gap: sizes.gap }]}>
                    {row.map((p) => {
                        const iso = pickDate(p);
                        return <Choice key={iso} half label={pickLabel(p)} chosen={value === iso} onPress={() => choose(iso)} />;
                    })}
                </View>
            ))}
            {value !== null ? (
                byDay ? dayStepper() : (
                    <>
                        {stepper('day')}
                        {stepper('month')}
                        {parts?.y !== null ? stepper('year') : null}
                        {weekday ? <Text style={styles.weekday} accessibilityLiveRegion="polite">{weekday}</Text> : null}
                    </>
                )
            ) : null}
            {none ? <Choice label={none.label} chosen={noneOn} onPress={toggleNone} /> : null}
        </View>
    );
}
