import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useApiClient } from '@library/providers';
import { decisionFilePath, useGlasService, type DecisionDetail } from '@library/services/glasService';
import { appAlert } from '@library/utils/appAlert';

import type { HelpArticleID } from '../../assets/helpContent';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { WhatIsRow } from '../../components/WhatIsRow';
import configEnv from '../../environment/configEnv';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { DECISION_WHAT_IS, decisionHeadline, enteredLine, pollLink, replacedByLink, replacesLink, type DecisionLink } from '../../utils/decisionView';
import { shareSlipFile } from '../../utils/slipFiles';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

/**
 * ONE DECISION OF THE CLUB'S REGISTER (/odluka/<id>; PLAN §4.15; task 24; rebuilt for one hand in task 57: docs/LAYOUT-ONE-HAND.md
 * §2 "Glas kluba", §4, §7.1 found 6 and 7, Appendix A.19 item 195), READ ONLY, as before: no vote and no edit (a decision is never
 * edited; a correction or a repeal is a new decision, entered in the console). "zamijenjena odlukom 3/2026" on top as a row to the
 * newer one; the number and title as the page's answer, the body, the day and the session its line; "ispravlja odluku 1/2026" a
 * row to the older one -- a link I may not read SAYS SO in words ("Tu odluku vidi samo uprava.": the API's `Visible`), it was a grey
 * line --; THE TEXT, following Veličina (it was an inline 16 pt); the signed minutes as rows (fetched with the session's token,
 * then shared / downloaded); who entered it and who sees it; the poll that advised it (advisory: the notice on it) a row to Anketa
 * when the API lets me open it, else why not; the footnote in Što je ovo?. The API decides who reads it (a member, a member's
 * parent, staff: the published ones; the board: all). Its rules: utils/decisionView.ts.
 */
interface DecisionScreenProps {
    decisionID: number;
    onClose: () => void;
    /** The decision that replaced this one, or the one it replaces. */
    onOpenDecision: (decisionID: number) => void;
    /** The poll the decision came from. */
    onOpenPoll: (pollID: number) => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

export default function DecisionScreen({ decisionID, onClose, onOpenDecision, onOpenPoll, onOpenWhatIs, onOpenHelp }: DecisionScreenProps) {
    const styles = useThemedStyles(makeStyles);
    const { t } = useTranslation('app');
    const api = useApiClient();
    const svc = useGlasService();
    const [data, setData] = useState<DecisionDetail | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [sharing, setSharing] = useState(0);

    const load = useCallback(async () => {
        const r = await svc.decision(decisionID);
        if (r.success && r.data) { setData(r.data); setError(null); } else setError(r.error ?? t('decisions.loadFailed'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [decisionID]);
    useEffect(() => { void load(); }, [load]);

    const d = data?.decision ?? null;
    const openFile = async (fileID: number, name: string, mime: string) => {
        setSharing(fileID);
        try {
            const done = await shareSlipFile(configEnv().api.baseUrl + decisionFilePath(decisionID, fileID), name, mime, api.authHeaders(), d?.Title ?? t('decisions.title'));
            if (done === 'unavailable') appAlert(t('decisions.title'), t('decisions.fileUnavailable'));
        } catch {
            appAlert(t('decisions.title'), t('decisions.fileFailed'));
        } finally {
            setSharing(0);
        }
    };

    /** A link to the other decision: a row when I may read it, else its words and why not (no tap, no grey). */
    const link = (l: DecisionLink, testID: string) => (l.open
        ? <Row title={l.title} line={l.line} wrap onPress={() => onOpenDecision(l.DecisionID)} testID={testID} />
        : (
            <View style={styles.card} accessible accessibilityLabel={[l.title, l.line].filter(Boolean).join(', ')} testID={testID}>
                <Text style={styles.cardTitle}>{l.title}</Text>
                {l.line ? <Text style={styles.cardLine}>{l.line}</Text> : null}
            </View>
        ));
    const headline = d ? decisionHeadline(d, t) : null;
    const replacedBy = data ? replacedByLink(data, t) : null;
    const replaces = data ? replacesLink(data, t) : null;
    const poll = data ? pollLink(data, t) : null;

    return (
        <View style={styles.container} testID="decision-screen">
            <Page header={<ScreenHeader title={d ? t('decisions.one', { label: d.Label }) : t('decisions.title')} back={{ label: t('common.back'), onPress: onClose }} />}>
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="decision-error" /> : null}
                {!data && !error ? <ActivityIndicator style={styles.loading} /> : null}
                {d && data && headline ? (
                    <>
                        {replacedBy ? link(replacedBy, 'decision-replaced-by') : null}
                        <PageAnswer value={headline.value} line={headline.line} testID="decision-title" />
                        {replaces ? link(replaces, 'decision-replaces') : null}
                        <View style={styles.card}><Text style={styles.body} selectable testID="decision-text">{d.Text}</Text></View>
                        {data.files.map((f) => (
                            <Row key={f.FileID} icon="📎" title={f.FileName} external disabled={sharing === f.FileID}
                                line={sharing === f.FileID ? t('ann.fileOpening') : null}
                                onPress={() => { void openFile(f.FileID, f.FileName, f.MimeType); }} testID={`decision-file-${f.FileID}`} />
                        ))}
                        <Text style={styles.line} testID="decision-entered">{enteredLine(d, t)}</Text>
                        {poll ? (
                            poll.open
                                ? <Row title={t('decisions.poll')} line={`${poll.title}\n${poll.line}`} wrap onPress={() => onOpenPoll(poll.PollID)} testID="decision-poll" />
                                : (
                                    <View style={styles.card} accessible accessibilityLabel={[t('decisions.poll'), poll.title, poll.line].join(', ')} testID="decision-poll">
                                        <Text style={styles.cardTitle}>{t('decisions.poll')}</Text>
                                        <Text style={styles.cardLine}>{`${poll.title}\n${poll.line}`}</Text>
                                    </View>
                                )
                        ) : null}
                    </>
                ) : null}
                <WhatIsRow name="decisions.title" texts={DECISION_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="decision-what-is" />
            </Page>
        </View>
    );
}
