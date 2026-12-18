import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useSizes } from '../../hooks/useSizes';
import { clockOf, clockRange, formatTime, HOUR_RANGE, minuteRange, minutesOf, parseTime } from '../../utils/dateStep';
import { Stepper } from '../Stepper';
import { styles } from './styles';

interface TimeStepProps {
    /** `HH:MM`; anything else starts at 09:00. */
    value: string;
    onChange: (value: string) => void;
    /**
     * The minutes by 1 or by 5 (weAndMe's: an hour and a minute Stepper, no carry), or by 15: Na Terenu's event form (§2:
     * "± 15 min"), one Stepper over the day's minutes with the hour carrying (17:45 + → 18:00). Default 5.
     */
    minuteStep?: 1 | 5 | 15;
    /** What it sets, for VoiceOver and as the clock's line ("Početak", "Završetak"); default "Vrijeme". */
    label?: string;
    /** The steppers' testIDs: the clock's `<testID>`, the parts' `<testID>-hour` / `-minute`, each with `-minus` / `-plus`. */
    testID?: string;
}

/** Where a time that is not one starts. */
const START = { h: 9, min: 0 };
const two = (n: number) => String(n).padStart(2, '0');

/**
 * A time chosen without typing (task 46 = weAndMe's task 51; docs/LAYOUT-ONE-HAND.md §2 "A form asks one question per
 * screen"): an hour and a minute Stepper, the minutes by 1 or by 5, or one clock Stepper by 15 minutes, in utils/dateStep.ts
 * (tested). A stored time off the grid (17:10) is shown and kept until − or + moves it, never the wrong way. JavaScript only,
 * no native picker. The event form's Početak and Završetak use it by 15 minutes (task 53).
 */
export function TimeStep({ value, onChange, minuteStep = 5, label, testID }: TimeStepProps) {
    const { t } = useTranslation();
    const sizes = useSizes();
    const now = parseTime(value) ?? START;
    if (minuteStep === 15) {
        const range = clockRange(15);
        const words = label ?? t('dateStep.time');
        return (
            <View style={[styles.box, { gap: sizes.gap }]}>
                <Stepper
                    value={minutesOf(value) ?? now.h * 60 + now.min}
                    min={range.min}
                    max={range.max}
                    step={range.step}
                    format={clockOf}
                    label={words}
                    unit={words}
                    testID={testID}
                    onChange={(m) => { if (m !== null) onChange(clockOf(m)); }}
                />
            </View>
        );
    }
    const minutes = minuteRange(minuteStep);
    return (
        <View style={[styles.box, { gap: sizes.gap }]}>
            <Stepper
                value={now.h}
                min={HOUR_RANGE.min}
                max={HOUR_RANGE.max}
                format={two}
                label={t('dateStep.hour')}
                unit={t('dateStep.hour')}
                testID={testID ? `${testID}-hour` : undefined}
                onChange={(h) => { if (h !== null) onChange(formatTime({ ...now, h })); }}
            />
            <Stepper
                value={now.min}
                min={minutes.min}
                max={minutes.max}
                step={minutes.step}
                format={two}
                label={t('dateStep.minute')}
                unit={t('dateStep.minute')}
                testID={testID ? `${testID}-minute` : undefined}
                onChange={(min) => { if (min !== null) onChange(formatTime({ ...now, min })); }}
            />
        </View>
    );
}
