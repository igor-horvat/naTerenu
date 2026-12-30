import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useApiClient } from '@library/providers';
import { cardPdfPath, useCardsService, type MyCardMember } from '@library/services/cardsService';
import { appAlert } from '@library/utils/appAlert';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { Facts } from '../../components/Facts';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper, useSwipeBackLive } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import configEnv from '../../environment/configEnv';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useCardsStore } from '../../stores/useCardsStore';
import { spacing } from '../../stylesheets/shared';
import { msToNextWindow, qrPath } from '../../utils/cardCode';
import { pickCardPhoto } from '../../utils/cardPhoto';
import { CARDS_WHAT_IS, cardCodeAt, cardDay, cardFacts, cardMore, cardPdfName, cardRow, cardsAnswer, refreshedLine } from '../../utils/cardView';
import { feesLang } from '../../utils/fees';
import { shareSlipFile } from '../../utils/slipFiles';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { appWidthAt } from '../../utils/wideLayout';
import { makeStyles } from './styles';

interface CardsScreenProps {
    onClose: () => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    /** A help article from Što je ovo? (AppContent's `onOpenHelp`). */
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The screen's levels: a card's page, then a question over it. */
type Ask_ = 'print' | 'cancelPrinted' | 'renew' | 'photo' | 'photoRemove';
type Level = { kind: 'card'; memberID: number } | { kind: 'ask'; memberID: number; ask: Ask_ };

/** The code is drawn at most this wide (a picture: it is the scanner's, not a block). */
const CODE_MAX = 300;
const PHOTO_SIDE = 96;

/**
 * MOJE › ČLANSKA ISKAZNICA (/iskaznica; PLAN §4.23 steps 1-3; task 78): my card and my children's -- a parent holds them all, a
 * helper (the grandmother) the children she brings, without the member number. A card's page: the name, the photo if one was
 * chosen ON THIS PHONE, THE CODE (it changes every 30 seconds, made here with the card's key: utils/cardCode.ts), the club, the
 * groups, the season, the category, the member number, and "Osvježeno prije 5 min".
 *   * IT OPENS WITH NO SIGNAL: the last answer is on the phone (stores/useCardsStore); the code then carries the offline mark and
 *     the page says so ("Bez signala: trener je prihvaća s oznakom").
 *   * Više (own and a parent only, the API's CanPrint): Tiskana iskaznica (a PDF to print for a child without a phone; printing
 *     again cancels the one before), Poništi tiskanu iskaznicu, Nova iskaznica u aplikaciji (a lost phone: the old code stops
 *     working), Fotografija (on this phone only). Each asks on the page first.
 *   * The code is drawn again by ONE one-shot timer for the next 30-second window, set only while the card's page is on top.
 * What it shows: utils/cardView.ts (pure, with its test).
 */
export default function CardsScreen({ onClose, onOpenWhatIs, onOpenHelp }: CardsScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const width = appWidthAt(useWindowDimensions().width);
    const api = useApiClient();
    const svc = useCardsService();
    const live = useSwipeBackLive();
    const mine = useCardsStore((s) => s.mine);
    const refreshedAt = useCardsStore((s) => s.refreshedAt);
    const offsetMs = useCardsStore((s) => s.offsetMs);
    const photos = useCardsStore((s) => s.photos);
    const setMine = useCardsStore((s) => s.setMine);
    const setPhoto = useCardsStore((s) => s.setPhoto);
    const [fresh, setFresh] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [levels, setLevels] = useState<Level[]>([]);
    const [tick, setTick] = useState(0);

    const load = useCallback(async () => {
        const r = await svc.mine();
        if (r.success && r.data) { setMine(r.data, Date.now()); setFresh(true); setError(null); }
        else if (r.unreachable) setFresh(false);
        else setError(r.error ?? t('cards.loadFailed'));
        setLoading(false);
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void load(); }, [load]);

    const top = levels[levels.length - 1];
    const openCardID = top?.kind === 'card' ? top.memberID : 0;
    // The code changes every 30 s: one one-shot timer for the next window, only while the card's page is on top (live).
    useEffect(() => {
        if (!live || !openCardID) return;
        const id = setTimeout(() => setTick((n) => n + 1), msToNextWindow(Date.now() + offsetMs) + 50);
        return () => clearTimeout(id);
    }, [live, openCardID, offsetMs, tick]);

    const members = mine?.members ?? [];
    const memberOf = (id: number): MyCardMember | undefined => members.find((m) => m.MemberID === id);
    const back = () => setLevels((l) => l.slice(0, -1));
    const ask = (memberID: number, a: Ask_) => setLevels((l) => [...l, { kind: 'ask', memberID, ask: a }]);
    const header = (title: string, onBack: () => void) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: onBack }} />;
    const ago = refreshedLine(refreshedAt, Date.now());
    const codeSide = Math.min(width - 2 * spacing.lg - 2 * spacing.md, CODE_MAX);

    // ── the actions, each after its question ─────────────────────────────────────────────────────────────────────────────
    const run = async (fn: () => Promise<boolean>) => {
        if (busy) return;
        setBusy(true);
        try { if (await fn()) { back(); await load(); } } finally { setBusy(false); }
    };
    const print = (m: MyCardMember) => run(async () => {
        const r = await svc.print(m.MemberID);
        if (!r.success || !r.data) { appAlert(t('cards.printTitle'), r.error ?? t('cards.actionFailed')); return false; }
        try {
            const url = configEnv().api.baseUrl + cardPdfPath(r.data.CardID, feesLang());
            const done = await shareSlipFile(url, cardPdfName(m, r.data.PrintNo), 'application/pdf', api.authHeaders(), t('cards.printTitle'));
            if (done === 'unavailable') appAlert(t('cards.printTitle'), t('slip.shareUnavailable'));
        } catch {
            appAlert(t('cards.printTitle'), t('slip.shareFailed'));
        }
        return true;
    });
    const cancel = (cardID: number, reason: 'lost' | 'renewed', title: string) => run(async () => {
        const r = await svc.cancel(cardID, reason);
        if (!r.success) { appAlert(title, r.error ?? t('cards.actionFailed')); return false; }
        return true;
    });
    const photo = (m: MyCardMember, source: 'camera' | 'library') => run(async () => {
        const r = await pickCardPhoto(source);
        if (!r.ok) {
            if (r.reason !== 'cancelled') appAlert(t('cards.photoTitle'), t(r.reason === 'denied' ? 'cards.photoDenied' : 'cards.actionFailed'));
            return false;
        }
        setPhoto(m.MemberID, r.uri);
        back();
        return false;
    });

    // ── a card's page ────────────────────────────────────────────────────────────────────────────────────────────────────
    const cardPage = (m: MyCardMember) => {
        const code = cardCodeAt(m, Date.now(), offsetMs, !fresh);
        const q = code ? qrPath(code) : null;
        const more = cardMore(m, fresh);
        const pic = photos[m.MemberID];
        const name = `${m.Name} ${m.Surname}`.trim();
        return (
            <Page header={header(t('cards.title'), back)} testID={`card-${String(m.MemberID)}`}>
                <PageAnswer value={name} line={m.ClubName} testID="card-name" />
                <View style={styles.codeCard} testID="card-code-card">
                    {pic ? <Image source={{ uri: pic }} style={[styles.photo, { width: PHOTO_SIDE, height: PHOTO_SIDE }]} accessibilityLabel={t('cards.photoLabel', { name })} testID="card-photo" /> : null}
                    <Text style={styles.codeName}>{name}</Text>
                    {q && code ? (
                        <View accessible accessibilityRole="image" accessibilityLabel={t('cards.codeLabel', { name })} testID="card-code">
                            <Svg width={codeSide} height={codeSide} viewBox={`0 0 ${String(q.view)} ${String(q.view)}`}>
                                <Rect x={0} y={0} width={q.view} height={q.view} fill="#ffffff" />
                                <Path d={q.d} fill="#000000" />
                            </Svg>
                        </View>
                    ) : (
                        <Text style={styles.codeLine} testID="card-no-code">{t(m.ClubStatus === 'paused' ? 'cards.noCodePaused' : 'cards.noCode')}</Text>
                    )}
                    {code ? <Text style={styles.codeLine}>{t('cards.codeChanges')}</Text> : null}
                </View>
                <Text style={styles.line} testID="card-refreshed">{t(ago.key, ago.vars)}</Text>
                {!fresh && code ? (
                    <Text style={[styles.note, { color: toneColors(colors, 'warn').text }]} accessibilityLiveRegion="polite" testID="card-offline">{t('cards.offlineNote')}</Text>
                ) : null}
                <Facts items={cardFacts(m).map(([label, value]) => [t(label), value.startsWith('cards.') ? t(value) : value] as const)} testID="card-facts" />
                {more.print || more.cancelPrinted || more.renew || more.photo ? (
                    <MoreGroup>
                        {more.print ? (
                            <Row title={t(m.printed ? 'cards.reprint' : 'cards.print')}
                                line={m.printed ? t('cards.printedLine', { n: m.printed.PrintNo, day: cardDay(m.printed.IssuedAt) }) : t('cards.printLine')} wrap
                                onPress={() => ask(m.MemberID, 'print')} testID="card-print" />
                        ) : null}
                        {more.cancelPrinted ? <Row title={t('cards.cancelPrinted')} danger onPress={() => ask(m.MemberID, 'cancelPrinted')} testID="card-cancel-printed" /> : null}
                        {more.renew ? <Row title={t('cards.renew')} line={t('cards.renewLine')} wrap onPress={() => ask(m.MemberID, 'renew')} testID="card-renew" /> : null}
                        {more.photo ? (
                            pic ? <Row title={t('cards.photoRemove')} danger onPress={() => ask(m.MemberID, 'photoRemove')} testID="card-photo-remove" />
                                : <Row title={t('cards.photoAdd')} line={t('cards.photoLine')} wrap onPress={() => ask(m.MemberID, 'photo')} testID="card-photo-add" />
                        ) : null}
                    </MoreGroup>
                ) : null}
                <WhatIsRow name="cards.title" texts={CARDS_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="card-what-is" />
            </Page>
        );
    };

    // ── the questions ────────────────────────────────────────────────────────────────────────────────────────────────────
    const askPage = (m: MyCardMember, a: Ask_) => {
        const no = { label: t('common.cancel'), look: 'secondary' as const, onPress: back, testID: 'card-ask-no' };
        const hdr = { title: t('cards.title'), back: { label: t('common.back'), onPress: back } };
        switch (a) {
            case 'print':
                return <Ask header={hdr} question={t('cards.printAsk')} body={t('cards.printBody', { name: m.Name })}
                    actions={[no, { label: t('cards.printDo'), busy, onPress: () => { void print(m); }, testID: 'card-print-ok' }]} testID="card-print-ask" />;
            case 'cancelPrinted':
                return <Ask header={hdr} question={t('cards.cancelPrintedAsk')} body={t('cards.cancelPrintedBody')}
                    actions={[no, { label: t('cards.cancelPrintedDo'), look: 'danger', busy, onPress: () => { if (m.printed) void cancel(m.printed.CardID, 'lost', t('cards.cancelPrinted')); }, testID: 'card-cancel-printed-ok' }]}
                    testID="card-cancel-printed-ask" />;
            case 'renew':
                return <Ask header={hdr} question={t('cards.renewAsk')} body={t('cards.renewBody')}
                    actions={[no, { label: t('cards.renewDo'), look: 'danger', busy, onPress: () => { if (m.card) void cancel(m.card.CardID, 'renewed', t('cards.renew')); }, testID: 'card-renew-ok' }]}
                    testID="card-renew-ask" />;
            case 'photo':
                return <Ask header={hdr} question={t('cards.photoAsk')} body={t('cards.photoBody')}
                    actions={Platform.OS === 'web'
                        ? [no, { label: t('cards.photoLibrary'), busy, onPress: () => { void photo(m, 'library'); }, testID: 'card-photo-library' }]
                        : [{ label: t('cards.photoCamera'), look: 'secondary', busy, onPress: () => { void photo(m, 'camera'); }, testID: 'card-photo-camera' },
                            { label: t('cards.photoLibrary'), busy, onPress: () => { void photo(m, 'library'); }, testID: 'card-photo-library' }, no]}
                    testID="card-photo-ask" />;
            case 'photoRemove':
                return <Ask header={hdr} question={t('cards.photoRemoveAsk')} body={t('cards.photoRemoveBody')}
                    actions={[no, { label: t('cards.photoRemove'), look: 'danger', onPress: () => { setPhoto(m.MemberID, null); back(); }, testID: 'card-photo-remove-ok' }]}
                    testID="card-photo-remove-ask" />;
        }
    };

    // ── the list ─────────────────────────────────────────────────────────────────────────────────────────────────────────
    const answer = cardsAnswer(mine ? members : undefined);
    const mainLevel = (
        <View style={styles.container}>
            <Page header={header(t('cards.title'), onClose)} refreshing={false} onRefresh={() => { void load(); }}>
                {loading && !mine ? <ActivityIndicator style={styles.loading} /> : null}
                {mine ? <PageAnswer value={answer.key === 'cards.answerNone' ? t('cards.answerNone') : t('cards.answerSome', { n: answer.n })} line={t(ago.key, ago.vars)} testID="cards-answer" /> : null}
                {!fresh && !loading ? (
                    <Text style={[styles.note, { color: toneColors(colors, 'warn').text }]} accessibilityLiveRegion="polite" testID="cards-offline">
                        {mine ? t('cards.offlineList') : t('cards.offlineNone')}
                    </Text>
                ) : null}
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="cards-error" /> : null}
                <View style={{ gap: sizes.gap }} testID="cards-list">
                    {members.map((m) => {
                        const r = cardRow(m);
                        return (
                            <Row key={m.MemberID} title={r.title} line={r.line} value={t(r.valueKey)} valueTone={r.tone} wrap
                                onPress={() => setLevels([{ kind: 'card', memberID: m.MemberID }])} testID={`cards-member-${String(m.MemberID)}`} />
                        );
                    })}
                </View>
                {mine && members.length === 0 ? <Text style={styles.line} testID="cards-none">{t('cards.noneLine')}</Text> : null}
                <WhatIsRow name="cards.title" texts={CARDS_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="cards-what-is" />
            </Page>
        </View>
    );

    const renderLevel = (l: Level): React.ReactNode => {
        const m = memberOf(l.memberID);
        if (!m) return <Page header={header(t('cards.title'), back)}><Text style={styles.line}>{t('cards.gone')}</Text></Page>;
        return l.kind === 'card' ? cardPage(m) : askPage(m, l.ask);
    };
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderLevel(levels[i])}</View>} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="cards-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}
