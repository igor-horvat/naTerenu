import React from 'react';
import { useTranslation } from 'react-i18next';
import { offeredBy, sportName, type Sport, type SportPick } from '@library/services/clubsService';
import { Field } from './ui';

/**
 * "Koji sport?" in the console (task 69, PLAN §4.17): our admin's new club asks what the app's Prijava kluba asks -- one
 * or more sports of the list, Ostalo with a typed name. Under it, what the chosen sports switch on (the features' names,
 * `features.key.<key>.name`), so our admin sees what the club will be offered. The API checks the picks again
 * (SportsPick: 118031-118033).
 */
export interface SportsPickState { ids: number[]; otherName: string }
export const EMPTY_SPORTS: SportsPickState = { ids: [], otherName: '' };
export const MAX_SPORTS = 10;

/** What is sent: a sport of the list, Ostalo with its name (trimmed). */
export const sportsBody = (all: readonly Sport[], st: SportsPickState): SportPick[] =>
    st.ids.map((id) => {
        const sp = all.find((s) => s.SportID === id);
        return sp?.Kind === 'other' ? { SportID: id, Name: st.otherName.trim() } : { SportID: id };
    });

/** Why it cannot be sent yet, or null. A club may also be made without a sport (its board adds sections later). */
export const sportsProblem = (all: readonly Sport[], st: SportsPickState): 'otherName' | 'tooMany' | null => {
    if (st.ids.length > MAX_SPORTS) return 'tooMany';
    const other = st.ids.some((id) => all.find((s) => s.SportID === id)?.Kind === 'other');
    if (other && st.otherName.trim().length < 2) return 'otherName';
    return null;
};

export const SportsPicker: React.FC<{
    sports: readonly Sport[];
    value: SportsPickState;
    onChange: (v: SportsPickState) => void;
    idPrefix: string;
}> = ({ sports, value, onChange, idPrefix }) => {
    const { t, i18n } = useTranslation('srv');
    const lang = i18n.language?.startsWith('en') ? 'en' : 'hr';
    const toggle = (id: number) => onChange({
        ...value,
        ids: value.ids.includes(id) ? value.ids.filter((x) => x !== id) : [...value.ids, id],
    });
    const chosen = sports.filter((s) => value.ids.includes(s.SportID));
    const other = chosen.some((s) => s.Kind === 'other');
    const kinds = chosen.map((s) => s.Kind);
    const offered = offeredBy(kinds);
    return (
        <div className="sports-picker" data-testid={`${idPrefix}-sports`}>
            <div className="formrow">
                {sports.map((s) => (
                    <label key={s.SportID} data-testid={`${idPrefix}-sport-${s.Code}`}>
                        <input type="checkbox" checked={value.ids.includes(s.SportID)} onChange={() => toggle(s.SportID)} /> {sportName(s, lang)}
                    </label>
                ))}
            </div>
            {other ? (
                <Field label={t('sports.otherName')} htmlFor={`${idPrefix}-other`}>
                    <input id={`${idPrefix}-other`} className="input" maxLength={60} value={value.otherName}
                        onChange={(e) => onChange({ ...value, otherName: e.target.value })} />
                </Field>
            ) : null}
            <p className="panel__hint" data-testid={`${idPrefix}-sports-line`}>
                {chosen.length === 0 ? t('sports.noneChosen')
                    : offered.length === 0 ? t('sports.basic')
                        : t('sports.switches', { what: offered.map((k) => t(`features.key.${k}.name`)).join(', ') })}
            </p>
        </div>
    );
};
