import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { formatEur } from '@library/services/feesService';
import { useLessonsService, type CoachMeAnswer, type CoachSlotRow } from '@library/services/lessonsService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { DateStep } from '../../components/DateStep';
import { Facts } from '../../components/Facts';
import { KlubBar } from '../../components/KlubBar';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { ReadOnlyNote } from '../../components/ReadOnlyNote';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Stepper } from '../../components/Stepper';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { TimeStep } from '../../components/TimeStep';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { activeClubOf, useClubsStore } from '../../stores/useClubsStore';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import { dateLocale } from '../../utils/dateLocale';
import { addDays as addIsoDays, todayIso, weekdayName } from '../../utils/dateStep';
import {
    COACH_WHAT_IS, TYPE_RANGES, coachSlotRow, eurCents, emptySlotDraft, emptyTypeDraft, minorsLine, monthLine, slotBody, slotCount, slotLengths, slotNext,
    typeBody, typeDraftOf, typeNext, typeReason, type SlotDraft, type SlotStep, type TypeDraft, type TypeStep,
} from '../../utils/lessonView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';

interface KlubLessonsScreenProps {
    onClose: () => void;
    onOpenLesson: (lessonID: number) => void;
    onOpenClubs: () => void;
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

type Level = { kind: 'slot'; step: SlotStep } | { kind: 'type'; step: TypeStep } | { kind: 'slotPage' } | { kind: 'done'; text: string };
/** The coach's own times on the page: the next four weeks (the API's window is 62 days at most). */
const SLOT_DAYS = 27;

const pad = (n: number) => String(n).padStart(2, '0');
const nowLocal = (): string => { const d = new Date(); return `${todayIso(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };

/**
 * "KLUB" ☰ › PRIVATNI SATI (/klub/privatni-sati; PLAN §4.19 steps 1-3, 6; task 72): the coach's own page in the active club --
 * whether lessons with minors are open to me and, if not, WHY (a ban, a missing or out-of-date criminal-record certificate: tasks 21
 * and 25; only here, never to a parent), this month's count (Održano, the hours, Nije došao, Neoznačeno), my free and booked times of
 * the next four weeks (a booked one opens its lesson; a free one can be removed, alone or with the free ones after it in its series),
 * **Otvori termine** (one question per page: the day, from, until, how long one lesson is, the court or none -- a slot on a court
 * HOLDS the court, a taken court is refused with the API's sentence --, once or weekly until a day; the summary says how many open)
 * and my lesson types with their pack (one question per page; the API's own ranges). Types can be prepared before the board marks
 * me "Daje privatne sate"; the times need the mark. Nothing here decides: LessonsCoachGet, LessonSlotsOpen, LessonSlotRemove,
 * LessonTypeSave do.
 */
export default function KlubLessonsScreen({ onClose, onOpenLesson, onOpenClubs, onOpenWhatIs, onOpenHelp }: KlubLessonsScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useLessonsService();
    const locale = dateLocale();
    const lang: 'hr' | 'en' = locale.startsWith('en') ? 'en' : 'hr';
    const club = useClubsStore((s) => activeClubOf(s));
    const clubID = club ? Number(club.ClubID) : 0;
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const today = todayIso();

    const [data, setData] = useState<CoachMeAnswer | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [levels, setLevels] = useState<Level[]>([]);
    const [slot, setSlot] = useState<SlotDraft>(() => emptySlotDraft(addIsoDays(todayIso(), 1)));
    const [type, setType] = useState<TypeDraft>(() => emptyTypeDraft());
    const [picked, setPicked] = useState<CoachSlotRow | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        const r = await svc.me(clubID, today, addIsoDays(today, SLOT_DAYS));
        if (r.success && r.data) { setData(r.data); setLoadError(null); } else setLoadError(r.error ?? t('lessons.loadFailed'));
        // svc is a fresh object every render; the club and the day are the input
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, today]);
    useEffect(() => { void load(); }, [load, bump]);

    const back = () => { setError(null); setLevels((l) => l.slice(0, -1)); };
    const push = (l: Level) => { setError(null); setLevels((x) => [...x, l]); };
    const finish = (text: string) => { setLevels([{ kind: 'done', text }]); void load(); };
    const coachUserID = Number(data?.me.CoachUserID ?? 0);
    const courts = data?.places ?? [];

    const openSlots = async () => {
        if (busy) return;
        setBusy(true); setError(null);
        const r = await svc.slotsOpen(clubID, slotBody(slot, coachUserID));
        setBusy(false);
        if (!r.success || !r.data) { setError(r.error ?? t('lessons.failed')); return; }
        finish(t('lessons.slotOpened', { n: Number(r.data.Created) }));
    };
    const saveType = async () => {
        if (busy || typeReason(type)) return;
        setBusy(true); setError(null);
        const r = await svc.typeSave(clubID, type.typeID, typeBody(type, coachUserID));
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('lessons.failed')); return; }
        finish(t('lessons.saved'));
    };
    const removeSlot = async (series: boolean) => {
        if (busy || !picked) return;
        setBusy(true); setError(null);
        const r = await svc.slotRemove(Number(picked.SlotID), series);
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('lessons.failed')); return; }
        setLevels([]); setPicked(null);
        void load();
    };

    // ── the words ──────────────────────────────────────────────────────────────────────────────────────────────────────
    const header = (onBack: () => void) => <ScreenHeader title={t('lessons.klubTitle')} back={{ label: t('common.back'), onPress: onBack }} />;
    const question = (q: string) => <Text style={styles.question} accessibilityRole="header">{q}</Text>;
    const errorLine = (testID: string) => (error ? (
        <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID={testID}>{error}</Text>
    ) : null);
    const weekday = (iso: string) => { const w = weekdayName(iso, locale) ?? ''; return w.charAt(0).toLocaleUpperCase() + w.slice(1); };
    const input = (value: string, onChange: (v: string) => void, label: string, testID: string, placeholder?: string, numeric = false) => (
        <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={value} onChangeText={onChange} autoFocus maxLength={60}
            keyboardType={numeric ? 'decimal-pad' : 'default'} placeholder={placeholder} placeholderTextColor={colors.textSecondary} accessibilityLabel={label} testID={testID} />
    );
    const next = (label: string, onPress: () => void, testID: string, reason: string | null = null) => (
        <BottomButton label={label} disabled={!!reason} reason={reason} onPress={onPress} testID={testID} />
    );

    const slotPage = (step: SlotStep): React.ReactNode => {
        const go = () => push({ kind: 'slot', step: slotNext(step, slot, courts.length) });
        const setS = (p: Partial<SlotDraft>) => setSlot((x) => {
            const y = { ...x, ...p };
            // A length that no longer cuts the span in whole lessons becomes the first that does (0 = one time over the span).
            const fits = slotLengths(y);
            return fits.includes(y.length) || y.length === 0 ? y : { ...y, length: fits[fits.length - 1] ?? 0 };
        });
        switch (step) {
            case 'day':
                return (
                    <Page header={header(back)} bottom={next(t('lessons.next'), go, 'klub-slot-day-next')} testID="klub-slot-day-page">
                        {question(t('lessons.slotDayQ'))}
                        <DateStep byDay value={slot.day} onChange={(v) => { if (v) setS({ day: v, until: slot.until < v ? addIsoDays(v, 28) : slot.until }); }} min={today}
                            max={addIsoDays(today, 180)} today={today} testID="klub-slot-day" />
                    </Page>
                );
            case 'from':
                return (
                    <Page header={header(back)} bottom={next(t('lessons.next'), go, 'klub-slot-from-next')} testID="klub-slot-from-page">
                        {question(t('lessons.slotFromQ'))}
                        <TimeStep minuteStep={15} value={slot.from} onChange={(v) => setS({ from: v })} label={t('lessons.slotFromQ')} testID="klub-slot-from" />
                    </Page>
                );
            case 'to': {
                const c = slotCount(slot, nowLocal());
                return (
                    <Page header={header(back)} bottom={next(t('lessons.next'), go, 'klub-slot-to-next', slot.to <= slot.from ? t('lessons.reasonToAfterFrom') : null)}
                        testID="klub-slot-to-page">
                        {question(t('lessons.slotToQ'))}
                        <TimeStep minuteStep={15} value={slot.to} onChange={(v) => setS({ to: v })} label={t('lessons.slotToQ')} testID="klub-slot-to" />
                        {'n' in c ? null : <Text style={styles.line}>{t(c.reason)}</Text>}
                    </Page>
                );
            }
            case 'length':
                return (
                    <Page header={header(back)} testID="klub-slot-length-page">
                        {question(t('lessons.slotLengthQ'))}
                        {slotLengths(slot).map((n) => (
                            <Choice key={n} label={t('lessons.minutes', { n })} chosen={slot.length === n} onPress={() => { setS({ length: n }); go(); }} testID={`klub-slot-length-${String(n)}`} />
                        ))}
                        <Choice label={t('lessons.slotWhole', { from: slot.from, to: slot.to })} chosen={slot.length === 0} onPress={() => { setSlot((x) => ({ ...x, length: 0 })); go(); }}
                            testID="klub-slot-length-0" />
                    </Page>
                );
            case 'court':
                return (
                    <Page header={header(back)} testID="klub-slot-court-page">
                        {question(t('lessons.slotCourtQ'))}
                        {courts.map((p) => (
                            <Choice key={p.PlaceID} label={p.Name} line={t('lessons.slotCourtLine')} chosen={slot.placeID === Number(p.PlaceID)}
                                onPress={() => { setSlot((x) => ({ ...x, placeID: Number(p.PlaceID) })); go(); }} testID={`klub-slot-court-${String(p.PlaceID)}`} />
                        ))}
                        <Choice label={t('lessons.slotNoCourt')} line={t('lessons.slotNoCourtLine')} chosen={slot.placeID === 0} onPress={() => { setSlot((x) => ({ ...x, placeID: 0 })); go(); }}
                            testID="klub-slot-court-0" />
                    </Page>
                );
            case 'repeat':
                return (
                    <Page header={header(back)} testID="klub-slot-repeat-page">
                        {question(t('lessons.slotRepeatQ'))}
                        <Choice label={t('lessons.once')} chosen={!slot.weekly} onPress={() => { setSlot((x) => ({ ...x, weekly: false })); push({ kind: 'slot', step: 'summary' }); }}
                            testID="klub-slot-once" />
                        <Choice label={t('lessons.weekly')} line={weekday(slot.day)} chosen={slot.weekly}
                            onPress={() => { setSlot((x) => ({ ...x, weekly: true })); push({ kind: 'slot', step: 'until' }); }} testID="klub-slot-weekly" />
                    </Page>
                );
            case 'until':
                return (
                    <Page header={header(back)} bottom={next(t('lessons.next'), go, 'klub-slot-until-next')} testID="klub-slot-until-page">
                        {question(t('lessons.untilQ'))}
                        <DateStep byDay value={slot.until} onChange={(v) => { if (v) setSlot((x) => ({ ...x, until: v })); }} min={slot.day} max={addIsoDays(slot.day, 98)} today={today}
                            testID="klub-slot-until" />
                    </Page>
                );
            case 'summary': {
                const c = slotCount(slot, nowLocal());
                const court = courts.find((p) => Number(p.PlaceID) === slot.placeID)?.Name ?? t('lessons.slotNoCourt');
                return (
                    <Page header={header(back)} testID="klub-slot-summary-page"
                        bottom={<BottomButton label={busy ? t('lessons.slotOpening') : t('lessons.slotOpen')} busy={busy} disabled={!('n' in c)} reason={'n' in c ? null : t(c.reason)}
                            onPress={() => { void openSlots(); }} testID="klub-slot-open" />}>
                        <PageAnswer value={`${slot.from}–${slot.to}`} line={'n' in c ? t('lessons.slotCount', { n: c.n }) : null} testID="klub-slot-answer" />
                        <Facts items={[
                            [t('lessons.slotDayQ'), `${weekday(slot.day)} ${slot.day.slice(8, 10)}.${slot.day.slice(5, 7)}.`],
                            [t('lessons.slotLengthQ'), slot.length ? t('lessons.minutes', { n: slot.length }) : t('lessons.slotWhole', { from: slot.from, to: slot.to })],
                            [t('lessons.slotCourtQ'), court],
                            [t('lessons.slotRepeatQ'), slot.weekly ? `${t('lessons.weekly')} · ${slot.until.slice(8, 10)}.${slot.until.slice(5, 7)}.` : t('lessons.once')],
                        ]} testID="klub-slot-facts" />
                        {errorLine('klub-slot-error')}
                    </Page>
                );
            }
            default:
                return null;
        }
    };

    const typePage = (step: TypeStep): React.ReactNode => {
        const go = () => push({ kind: 'type', step: typeNext(step, type) });
        const setT = (p: Partial<TypeDraft>) => setType((x) => ({ ...x, ...p }));
        const price = (c: number) => (Number.isNaN(c) ? '—' : c > 0 ? formatEur(c, lang) : t('lessons.free'));
        switch (step) {
            case 'name':
                return (
                    <Page header={header(back)} bottom={next(t('lessons.next'), go, 'klub-type-name-next', type.name.trim().length < TYPE_RANGES.nameMin ? t('lessons.reasonName') : null)}
                        testID="klub-type-name-page">
                        {question(t('lessons.typeNameQ'))}
                        {input(type.name, (v) => setT({ name: v }), t('lessons.typeNameQ'), 'klub-type-name', t('lessons.typeNamePlaceholder'))}
                    </Page>
                );
            case 'minutes':
                return (
                    <Page header={header(back)} bottom={next(t('lessons.next'), go, 'klub-type-minutes-next')} testID="klub-type-minutes-page">
                        {question(t('lessons.typeMinutesQ'))}
                        <Stepper value={type.minutes} min={TYPE_RANGES.minutesMin} max={TYPE_RANGES.minutesMax} step={TYPE_RANGES.minutesStep} label={t('lessons.typeMinutesQ')}
                            format={(n) => t('lessons.minutes', { n })} onChange={(v) => setT({ minutes: v ?? 60 })} testID="klub-type-minutes" />
                    </Page>
                );
            case 'players':
                return (
                    <Page header={header(back)} bottom={next(t('lessons.next'), go, 'klub-type-players-next')} testID="klub-type-players-page">
                        {question(t('lessons.typePlayersQ'))}
                        <Stepper value={type.players} min={TYPE_RANGES.playersMin} max={TYPE_RANGES.playersMax} label={t('lessons.typePlayersQ')}
                            onChange={(v) => setT({ players: v ?? 1 })} testID="klub-type-players" />
                    </Page>
                );
            case 'price': {
                const c = eurCents(type.price);
                return (
                    <Page header={header(back)} bottom={next(t('lessons.next'), go, 'klub-type-price-next', Number.isNaN(c) || c > TYPE_RANGES.priceMax ? t('lessons.reasonPrice') : null)}
                        testID="klub-type-price-page">
                        {question(t('lessons.typePriceQ'))}
                        {input(type.price, (v) => setT({ price: v }), t('lessons.typePriceQ'), 'klub-type-price', t('lessons.typePricePlaceholder'), true)}
                        <Text style={styles.line}>{price(c)}</Text>
                    </Page>
                );
            }
            case 'pack':
                return (
                    <Page header={header(back)} testID="klub-type-pack-page">
                        {question(t('lessons.typePackQ'))}
                        <Choice label={t('lessons.noPack')} chosen={!type.pack} onPress={() => { setT({ pack: false }); push({ kind: 'type', step: 'summary' }); }} testID="klub-type-pack-no" />
                        <Choice label={t('lessons.withPack')} chosen={type.pack} onPress={() => { setT({ pack: true }); push({ kind: 'type', step: 'packLessons' }); }} testID="klub-type-pack-yes" />
                    </Page>
                );
            case 'packLessons':
                return (
                    <Page header={header(back)} bottom={next(t('lessons.next'), go, 'klub-type-pack-lessons-next')} testID="klub-type-pack-lessons-page">
                        {question(t('lessons.packLessonsQ'))}
                        <Stepper value={type.packLessons} min={TYPE_RANGES.packLessonsMin} max={TYPE_RANGES.packLessonsMax} label={t('lessons.packLessonsQ')}
                            onChange={(v) => setT({ packLessons: v ?? 5 })} testID="klub-type-pack-lessons" />
                    </Page>
                );
            case 'packPrice': {
                const c = eurCents(type.packPrice);
                return (
                    <Page header={header(back)} bottom={next(t('lessons.next'), go, 'klub-type-pack-price-next', Number.isNaN(c) || c <= 0 || c > TYPE_RANGES.packPriceMax ? t('lessons.reasonPackPrice') : null)}
                        testID="klub-type-pack-price-page">
                        {question(t('lessons.packPriceQ'))}
                        {input(type.packPrice, (v) => setT({ packPrice: v }), t('lessons.packPriceQ'), 'klub-type-pack-price', t('lessons.packPricePlaceholder'), true)}
                        <Text style={styles.line}>{price(c)}</Text>
                    </Page>
                );
            }
            case 'packWeeks':
                return (
                    <Page header={header(back)} bottom={next(t('lessons.next'), go, 'klub-type-pack-weeks-next')} testID="klub-type-pack-weeks-page">
                        {question(t('lessons.packWeeksQ'))}
                        <Stepper value={type.packWeeks} min={TYPE_RANGES.weeksMin} max={TYPE_RANGES.weeksMax} label={t('lessons.packWeeksQ')}
                            format={(n) => t('lessons.weeks', { n })} onChange={(v) => setT({ packWeeks: v ?? 10 })} testID="klub-type-pack-weeks" />
                    </Page>
                );
            case 'summary': {
                const why = typeReason(type);
                const rows: Array<{ step: TypeStep; title: string; value: string }> = [
                    { step: 'name', title: t('lessons.typeNameQ'), value: type.name.trim() || '—' },
                    { step: 'minutes', title: t('lessons.typeMinutesQ'), value: t('lessons.minutes', { n: type.minutes }) },
                    { step: 'players', title: t('lessons.typePlayersQ'), value: String(type.players) },
                    { step: 'price', title: t('lessons.typePriceQ'), value: price(eurCents(type.price)) },
                    { step: 'pack', title: t('lessons.typePackQ'), value: type.pack
                        ? t('lessons.packWords', { n: type.packLessons, amount: price(eurCents(type.packPrice)), weeks: type.packWeeks }) : t('lessons.noPack') },
                ];
                return (
                    <Page header={header(back)} testID="klub-type-summary-page"
                        bottom={<BottomButton label={busy ? t('lessons.typeSaving') : t('lessons.typeSave')} busy={busy} disabled={!!why} reason={why ? t(why) : null}
                            onPress={() => { void saveType(); }} testID="klub-type-save" />}>
                        {rows.map((r) => <Row key={r.step} title={r.title} value={r.value} valueWrap onPress={() => push({ kind: 'type', step: r.step })} testID={`klub-type-sum-${r.step}`} />)}
                        {errorLine('klub-type-error')}
                    </Page>
                );
            }
            default:
                return null;
        }
    };

    const slotOwnPage = (): React.ReactNode => {
        if (!picked) return null;
        const v = coachSlotRow(picked, weekday(picked.StartLocal.slice(0, 10)), t);
        if (picked.LessonID) {
            return (
                <Page header={header(back)} testID="klub-slot-page">
                    <PageAnswer tone={{ kind: 'warn', word: v.value }} line={v.title} testID="klub-slot-page-answer" />
                    <Text style={styles.line}>{t('lessons.slotHasLesson')}</Text>
                    <Row title={t('lessons.see')} line={v.line} onPress={() => { const id = Number(picked.LessonID); setLevels([]); onOpenLesson(id); }} testID="klub-slot-open-lesson" />
                </Page>
            );
        }
        return (
            <Ask
                header={{ title: t('lessons.klubTitle'), back: { label: t('common.back'), onPress: back } }}
                question={t('lessons.slotRemoveAsk')}
                body={`${v.title} · ${v.line}. ${t('lessons.slotRemoveBody')}`}
                actions={picked.SeriesID ? [
                    { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'klub-slot-remove-no' },
                    { label: t('lessons.slotRemoveSeries'), look: 'danger', busy, onPress: () => { void removeSlot(true); }, testID: 'klub-slot-remove-series' },
                    { label: t('lessons.slotRemove'), look: 'danger', busy, onPress: () => { void removeSlot(false); }, testID: 'klub-slot-remove-ok' },
                ] : [
                    { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'klub-slot-remove-no' },
                    { label: t('lessons.slotRemove'), look: 'danger', busy, onPress: () => { void removeSlot(false); }, testID: 'klub-slot-remove-ok' },
                ]}
                error={error}
                testID="klub-slot-remove-ask"
            />
        );
    };

    const renderLevel = (l: Level): React.ReactNode => {
        if (l.kind === 'slot') return slotPage(l.step);
        if (l.kind === 'type') return typePage(l.step);
        if (l.kind === 'slotPage') return slotOwnPage();
        return (
            <Page header={header(() => setLevels([]))} bottom={<BottomButton label={t('lessons.done')} onPress={() => setLevels([])} testID="klub-lessons-done-close" />}
                testID="klub-lessons-done-page">
                <PageAnswer tone={{ kind: 'good', word: l.text }} testID="klub-lessons-done" />
            </Page>
        );
    };

    const me = data?.me;
    const minors = me ? minorsLine(me, t) : null;
    const gives = Number(me?.GivesLessons ?? 0) === 1;
    const mainLevel = (
        <View style={styles.container}>
            <Page header={<>{header(onClose)}<KlubBar onOpenClubs={onOpenClubs} /></>} refreshing={false} onRefresh={() => void load()} testID="klub-lessons-page"
                bottom={gives ? <BottomButton label={t('lessons.openSlots')} onPress={() => { setSlot(emptySlotDraft(addIsoDays(today, 1))); push({ kind: 'slot', step: 'day' }); }}
                    testID="klub-lessons-open" /> : null}>
                <ReadOnlyNote feature="lessons" />
                {!data && !loadError ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => void load()} testID="klub-lessons-load-error" /> : null}
                {data && minors ? (
                    <>
                        <PageAnswer tone={{ kind: minors.tone, word: minors.word }} line={minors.line} testID="klub-lessons-minors" />
                        {!gives ? <Text style={styles.line} testID="klub-lessons-not-giving">{t('lessons.notGiving')}</Text> : null}
                        <Facts items={[[t('lessons.monthHeading'), monthLine(data.month, t), null, 'klub-lessons-month']]} testID="klub-lessons-month-facts" />
                        <Text style={styles.heading} accessibilityRole="header">{t('lessons.slotsHeading')}</Text>
                        {data.slots.length === 0 ? <Text style={styles.line} testID="klub-lessons-no-slots">{t('lessons.noSlots')}</Text> : null}
                        {data.slots.map((s) => {
                            const v = coachSlotRow(s, weekday(s.StartLocal.slice(0, 10)), t);
                            return (
                                <Row key={s.SlotID} title={v.title} line={v.line} value={v.value} valueTone={v.tone}
                                    onPress={() => { setPicked(s); push({ kind: 'slotPage' }); }} testID={`klub-lessons-slot-${String(s.SlotID)}`} />
                            );
                        })}
                        <Text style={styles.heading} accessibilityRole="header">{t('lessons.typesHeading')}</Text>
                        {data.types.map((ty) => {
                            const offer = data.offers.find((o) => Number(o.TypeID) === Number(ty.TypeID) && Number(o.Active ?? 1) === 1);
                            const line = [t('lessons.minutes', { n: Number(ty.Minutes) }), Number(ty.MaxPlayers) > 1 ? t('lessons.playersUpTo', { n: Number(ty.MaxPlayers) }) : null,
                                Number(ty.PriceCents) > 0 ? formatEur(Number(ty.PriceCents), lang) : t('lessons.free'),
                                offer ? t('lessons.packWords', { n: Number(offer.Lessons), amount: formatEur(Number(offer.PriceCents), lang), weeks: Number(offer.ValidWeeks) }) : null,
                                Number(ty.Active ?? 1) === 1 ? null : t('lessons.inactive')].filter(Boolean).join(' · ');
                            // The club's own types (no coach) are the board's to change (the console): read here only.
                            return ty.CoachUserID ? (
                                <Row key={ty.TypeID} title={ty.Name} line={line} onPress={() => { setType(typeDraftOf(ty, data.offers)); push({ kind: 'type', step: 'summary' }); }}
                                    testID={`klub-lessons-type-${String(ty.TypeID)}`} />
                            ) : (
                                <Facts key={ty.TypeID} items={[[ty.Name, `${line} · ${t('lessons.clubType')}`]]} testID={`klub-lessons-type-${String(ty.TypeID)}`} />
                            );
                        })}
                        <Row title={t('lessons.typeNew')} icon="＋" onPress={() => { setType(emptyTypeDraft()); push({ kind: 'type', step: 'name' }); }} testID="klub-lessons-type-new" />
                        <WhatIsRow name="lessons.klubTitle" texts={[...COACH_WHAT_IS]} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="klub-lessons-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderLevel(levels[i])}</View>} onBack={levels[i].kind === 'done' ? () => setLevels([]) : back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="klub-lessons-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}

// Task 72: on the one-hand blocks; the fonts at Srednja (useThemedStyles scales them), every height and gap the blocks' own.
const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    heading: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
});
