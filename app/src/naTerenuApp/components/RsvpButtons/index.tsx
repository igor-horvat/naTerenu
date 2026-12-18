import React, { useCallback, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useEventsService, type RsvpAnswer } from '@library/services/eventsService';

import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { NO_REASON_KEYS } from '../../utils/events';
import { NO_REASON_IDS, REASON_MAX, noTapAction, reasonReady } from '../../utils/rsvpView';
import { BottomButton } from '../BottomButton';
import { Choice } from '../Choice';
import { Page } from '../Page';
import { ScreenHeader } from '../ScreenHeader';
import { makeStyles } from './styles';

/** What Zašto ne dolazi? asks about: one member at one occurrence, and what to do once it is sent. */
export interface RsvpReasonAsk {
    eventID: number;
    date: string;
    memberID: number;
    /** Who and what, the page's line under the question: "Luka · ⚽ Trening U11 · sri, 9. 12. 17:00". */
    about: string;
    /** The buttons' testID: the page's parts are `<testID>-reason` (the typed reason), `-reason-<ill|school|away>`, `-send`. */
    testID: string;
    /** The caller's re-read once the answer went (Raspored's store, Početna's answer, Termin, the child's page). */
    onDone?: (answer: RsvpAnswer, reason: string) => void;
}

/**
 * "DOLAZIM · NE DOLAZIM" for ONE MEMBER at ONE OCCURRENCE (task 16; PLAN §4.7 step 2; task 49 rebuilt it for one hand,
 * docs/LAYOUT-ONE-HAND.md §2 "Raspored and Termin", §6 questions 7 and 8): two `BottomButton`s side by side in their `inCard`
 * placement, 50 pt high and 10 apart -- under Početna's occurrence tile, Raspored's and the child's page's occurrences
 * (components/EventCard), Termin's Dolazi li?, and for the staff (`staff`: "Dolazi · Ne dolazi") on Tko dolazi for someone who
 * phoned. Dolazim sends at once; Ne dolazim sends at once when the event asks no reason, else opens **Zašto ne dolazi?** -- a
 * page, an inner level of the screen it is on: the screen holds it with `useRsvpReason()` and hands its `open` here as
 * `onAskReason` (utils/rsvpView.ts `noTapAction`). The API decides (a helper may, a stranger 403s, after the deadline 117710);
 * its sentence is shown under the buttons, or on the reason's page. An answer can be changed, never cleared, as before.
 * testIDs: `<testID>-yes`, `-no`, `-error`; on the page `-reason`, `-reason-<id>`, `-send`.
 */
export function RsvpButtons({ eventID, date, memberID, answer, reasonNeeded, canAnswer, onDone, onAskReason, about, staff, testID }: {
    eventID: number; date: string; memberID: number; answer: RsvpAnswer | null; reasonNeeded: boolean; canAnswer: boolean;
    onDone?: (a: RsvpAnswer, reason: string) => void;
    /** Opens Zašto ne dolazi? as an inner level of the screen (its `useRsvpReason().open`). */
    onAskReason: (ask: RsvpReasonAsk) => void;
    /** The reason page's line: who and what. */
    about?: string;
    /** The staff answer for a player: "Dolazi · Ne dolazi". */
    staff?: boolean;
    testID: string;
}) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const svc = useEventsService();
    // Which answer is on its way (its button shows the spinner, the other is off).
    const [sending, setSending] = useState<RsvpAnswer | null>(null);
    const [error, setError] = useState<string | null>(null);

    const send = async (a: RsvpAnswer) => {
        setSending(a); setError(null);
        const r = await svc.reply(eventID, date, memberID, a, '');
        setSending(null);
        if (r.success) onDone?.(a, '');
        else setError(r.error ?? t('events.replyFailed'));
    };
    const onNo = () => {
        if (noTapAction(reasonNeeded) === 'ask') {
            setError(null);
            onAskReason({ eventID, date, memberID, about: about ?? '', testID, onDone });
            return;
        }
        void send('no');
    };

    if (!canAnswer) return null;
    const yesWord = staff ? t('events.staffYes') : t('events.yes');
    const noWord = staff ? t('events.staffNo') : t('events.no');
    return (
        <View testID={testID}>
            <BottomButton
                placement="inCard"
                beside={{
                    label: `${answer === 'yes' ? '✓ ' : ''}${yesWord}`, look: 'primary', busy: sending === 'yes', disabled: !!sending && sending !== 'yes',
                    onPress: () => void send('yes'), testID: `${testID}-yes`,
                }}
                label={`${answer === 'no' ? '✗ ' : ''}${noWord}`}
                look="secondary"
                busy={sending === 'no'}
                disabled={!!sending && sending !== 'no'}
                onPress={onNo}
                testID={`${testID}-no`}
            />
            {error ? <Text style={styles.error} accessibilityLiveRegion="polite" testID={`${testID}-error`}>{error}</Text> : null}
        </View>
    );
}

/**
 * Zašto ne dolazi? as an inner level of the screen that draws the buttons (docs/LAYOUT-ONE-HAND.md §6 question 29: a page
 * that lives on a screen's data): `open` (RsvpButtons' `onAskReason`), `close`, and `page` -- the screen draws it as its
 * `SwipeBackWrapper`'s level, so ‹ Natrag, the edge swipe, Android's back, Esc and VoiceOver's Z go back (today's Odustani).
 */
export function useRsvpReason(): { ask: RsvpReasonAsk | null; open: (ask: RsvpReasonAsk) => void; close: () => void; page: React.ReactNode } {
    const [ask, setAsk] = useState<RsvpReasonAsk | null>(null);
    const open = useCallback((a: RsvpReasonAsk) => setAsk(a), []);
    const close = useCallback(() => setAsk(null), []);
    const page = ask ? <RsvpReasonPage key={`${ask.eventID}-${ask.date}-${ask.memberID}`} ask={ask} onBack={close} /> : null;
    return { ask, open, close, page };
}

/**
 * **Zašto ne dolazi?** (task 49; before, a box under the buttons with 24 pt chips that replaced the text): the question "Zašto
 * ne dolazi? (klub to traži)", who and what, **Bolest · Škola · Putujemo** as `Choice` buttons that SEND AT ONCE ("Ne dolazi:
 * Bolest") and go back, **Drugi razlog** typed (two characters or more: utils/rsvpView.ts `reasonReady`), **Pošalji: ne
 * dolazi** at the bottom. The API's sentence on a refusal (117710 after the deadline) is the page's notice; it stays open.
 */
export function RsvpReasonPage({ ask, onBack }: { ask: RsvpReasonAsk; onBack: () => void }) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useEventsService();
    const [typed, setTyped] = useState('');
    // What is on its way: a quick reason's id, or 'typed'.
    const [sending, setSending] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const send = async (which: string, reason: string) => {
        setSending(which); setError(null);
        const why = reason.trim();
        const r = await svc.reply(ask.eventID, ask.date, ask.memberID, 'no', why);
        setSending(null);
        if (r.success) { ask.onDone?.('no', why); onBack(); }
        else setError(r.error ?? t('events.replyFailed'));
    };
    const ready = reasonReady(typed);
    return (
        <View style={styles.container} testID={`${ask.testID}-page`}>
            <Page
                header={<ScreenHeader title={t('events.no')} back={{ label: t('common.back'), onPress: onBack }} />}
                bottom={(
                    <BottomButton label={t('events.noSend')} busy={sending === 'typed'} disabled={!ready || (!!sending && sending !== 'typed')}
                        reason={!ready ? t('events.reasonShort') : null} onPress={() => void send('typed', typed)} testID={`${ask.testID}-send`} />
                )}
            >
                <Text style={styles.question} accessibilityRole="header">{t('events.reasonAsk')}</Text>
                {ask.about ? <Text style={styles.about}>{ask.about}</Text> : null}
                {error ? <Text style={styles.error} accessibilityLiveRegion="polite" testID={`${ask.testID}-error`}>{error}</Text> : null}
                {NO_REASON_IDS.map((id, i) => (
                    <Choice key={id} label={t(NO_REASON_KEYS[i])} disabled={!!sending} onPress={() => void send(id, t(NO_REASON_KEYS[i]))}
                        testID={`${ask.testID}-reason-${id}`} />
                ))}
                <Text style={styles.label}>{t('events.reasonOther')}</Text>
                <TextInput
                    style={[styles.input, { minHeight: sizes.heights.bottomButton }]}
                    value={typed}
                    onChangeText={setTyped}
                    placeholder={t('events.reasonPlaceholder')}
                    placeholderTextColor={colors.textSecondary}
                    maxLength={REASON_MAX}
                    accessibilityLabel={t('events.reasonOther')}
                    returnKeyType="send"
                    onSubmitEditing={() => { if (ready && !sending) void send('typed', typed); }}
                    testID={`${ask.testID}-reason`}
                />
            </Page>
        </View>
    );
}
