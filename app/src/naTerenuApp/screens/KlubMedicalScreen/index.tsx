import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useMedicalService, type MedicalList, type MedicalListFilter } from '@library/services/medicalService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Choice } from '../../components/Choice';
import { KlubBar } from '../../components/KlubBar';
import { MedicalDot } from '../../components/MedicalDot';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { ReadOnlyNote } from '../../components/ReadOnlyNote';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useOnTopAgain } from '../../hooks/useOnTopAgain';
import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { activeClubOf, useClubsStore } from '../../stores/useClubsStore';
import { levelBack } from '../../utils/announcementView';
import { MEDICAL_STATUS_KEY, medicalLine } from '../../utils/medical';
import {
    MEDICAL_FILTERS, MEDICAL_FILTER_KEY, MEDICAL_LIST_WHAT_IS, medicalChoiceReads, medicalGroupName, medicalGroupRowShown, medicalListAnswer, medicalMemberRow,
    medicalStatusRowTitle, medicalStatusTestID,
} from '../../utils/medicalListView';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

/**
 * "KLUB" MODE › ☰ › LIJEČNIČKE SVJEDODŽBE (/klub/lijecnicki; PLAN §2.2 "Secretary: expiring medical certificates", §4.11
 * step 7; task 20): the active club's members with their status -- the president and the secretary every one, a coach the
 * members of their groups (the API decides: 117871 to the others) -- the expired and missing first, then the ones running
 * out; a row opens the member's page (where an exam is recorded). EACH OPENING AND EACH FILTER IS A LOGGED LOOK (the API writes
 * the sensitive-data log): no re-read on a socket event. The Excel is the console's.
 *
 * **Task 63 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "The board's records", Appendix A.30 items 279–281; its rules
 * utils/medicalListView.ts): the club bar; the counts as THE ANSWER (`klub-medical-counts`); **Stanje: Svi** a row
 * (`klub-medical-status`) → Koje stanje? (`klub-medical-status-<f|all>` Choice buttons: they were chips); **Grupa: Sve grupe** a row
 * (`klub-medical-group`) → Koja grupa? (`klub-medical-group-<id>`, `-0` all); EACH MEMBER A ROW (`klub-medical-<m>`) with the dot
 * and its word → the member; the footnote in Što je ovo? (`klub-medical-what-is`); a failed read a retry row (`klub-medical-error`).
 * **THE LOOKS ARE AS BEFORE**: one on opening, ONE PER CHOICE that changes the filter (as one chip tap; the same one again reads
 * nothing, as the chip did), one per pull, one on the return from a member's page -- and none on the return from Što je ovo? or
 * the help (pages the old screen did not have), none on the socket, a timer or a focus refresh. The retry is a deliberate tap.
 */
interface KlubMedicalScreenProps {
    onClose: () => void;
    onOpenMember: (memberID: number) => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The page's inner levels: Koje stanje?, Koja grupa?. */
type MedicalLevel = 'status' | 'group';

export default function KlubMedicalScreen({ onClose, onOpenMember, onOpenWhatIs, onOpenHelp }: KlubMedicalScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const svc = useMedicalService();
    const clubID = useClubsStore((s) => activeClubOf(s)?.ClubID ?? 0);
    const [groupID, setGroupID] = useState(0);
    const [status, setStatus] = useState<MedicalListFilter>('');
    const [data, setData] = useState<MedicalList | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [levels, setLevels] = useState<MedicalLevel[]>([]);
    // Što je ovo? or the help is on top of this screen (task 63): its return reads nothing -- the old screen had no such page,
    // so no look came from it. Every other return reads as before (a member's page: the only other push from here).
    const quietRef = useRef(false);

    const load = useCallback(async () => {
        if (!clubID) { setLoading(false); return; }
        const r = await svc.clubList(clubID, { GroupID: groupID, Status: status });
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('medical.loadFailed')); }
        setLoading(false);
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, groupID, status]);
    useEffect(() => { void load(); }, [load]);
    // On top again after a member's page (task 40, weAndMe's 41): the list stayed mounted under it, so it
    // is where it was left, its filters as chosen; a certificate recorded there is read in quietly (the rows
    // stay on a failure). One logged look per return, as the old remount made -- not the second one it made on every
    // push, and none on the way back from Što je ovo? or the help (task 63: pages the old screen did not have).
    useOnTopAgain(() => {
        const quiet = quietRef.current;
        quietRef.current = false;
        if (!clubID || quiet) return;
        void svc.clubList(clubID, { GroupID: groupID, Status: status }).then((r) => { if (r.success && r.data) { setData(r.data); setError(null); } });
    });

    const openWhatIs = (p: WhatIsParams) => { quietRef.current = true; onOpenWhatIs(p); };
    const openHelp = (id?: HelpArticleID) => { quietRef.current = true; onOpenHelp(id); };

    const back = () => {
        const b = levelBack(levels);
        if (b === 'close') onClose(); else setLevels(b);
    };
    const header = (onBack: () => void) => <ScreenHeader title={t('medical.listTitle')} back={{ label: t('common.back'), onPress: onBack }} />;
    const groups = data?.groups ?? [];
    const members = data?.members ?? [];
    const answer = data ? medicalListAnswer(data.counts, t) : null;

    // ── The page ─────────────────────────────────────────────────────────────────────────────────────────────────────────
    const mainLevel = (
        <View style={styles.container}>
            <Page header={<>{header(onClose)}<KlubBar /></>} refreshing={refreshing}
                onRefresh={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }}>
                <ReadOnlyNote feature="medical" />
                {loading && !data ? <ActivityIndicator style={styles.loading} /> : null}
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="klub-medical-error" /> : null}
                {answer ? <PageAnswer value={answer.value} line={answer.line} testID="klub-medical-counts" /> : null}
                {data ? <Row title={medicalStatusRowTitle(status, t)} onPress={() => setLevels(['status'])} testID="klub-medical-status" /> : null}
                {data && medicalGroupRowShown(groups.length, groupID) ? (
                    <Row title={t('klubToday.groupRow', { name: medicalGroupName(groups, groupID, t) })} onPress={() => setLevels(['group'])} testID="klub-medical-group" />
                ) : null}
                {data && members.length === 0 ? <Text style={styles.empty} testID="klub-medical-empty">{t('medical.listNone')}</Text> : null}
                {members.length > 0 ? (
                    <View style={[styles.group, { gap: sizes.gap }]} testID="klub-medical-list">
                        {members.map((m) => {
                            const r = medicalMemberRow(m, t(MEDICAL_STATUS_KEY[m.Status]), medicalLine(t, m), t);
                            return (
                                <Row key={m.MemberID} picture={<MedicalDot row={m} />} title={r.title} line={r.line} wrap value={r.value} valueTone={r.valueTone} valueWrap
                                    accessibilityLabel={r.said} onPress={() => onOpenMember(m.MemberID)} testID={`klub-medical-${String(m.MemberID)}`} />
                            );
                        })}
                    </View>
                ) : null}
                <WhatIsRow name="medical.listTitle" texts={MEDICAL_LIST_WHAT_IS} onOpenWhatIs={openWhatIs} onOpenHelp={openHelp} testID="klub-medical-what-is" />
            </Page>
        </View>
    );

    // ── Its levels: Koje stanje?, Koja grupa? (each choice that changes the filter is one logged look, as a chip was) ─────────
    const levelOf = (l: MedicalLevel): React.ReactNode => (
        <View style={styles.container}>
            <Page header={header(back)} testID={l === 'status' ? 'klub-medical-status-page' : 'klub-medical-groups-page'}>
                {l === 'status' ? (
                    <>
                        <Text style={styles.question} accessibilityRole="header">{t('medical.whichStatus')}</Text>
                        {MEDICAL_FILTERS.map((f) => (
                            <Choice key={f || 'all'} label={t(MEDICAL_FILTER_KEY[f])} chosen={status === f}
                                onPress={() => { if (medicalChoiceReads(status, f)) setStatus(f); back(); }} testID={medicalStatusTestID(f)} />
                        ))}
                    </>
                ) : (
                    <>
                        <Text style={styles.question} accessibilityRole="header">{t('klubToday.whichGroup')}</Text>
                        <Choice label={t('medical.allGroups')} chosen={groupID === 0} onPress={() => { if (medicalChoiceReads(groupID, 0)) setGroupID(0); back(); }}
                            testID="klub-medical-group-0" />
                        {groups.map((g) => (
                            <Choice key={g.GroupID} label={g.Name} chosen={groupID === g.GroupID}
                                onPress={() => { if (medicalChoiceReads(groupID, g.GroupID)) setGroupID(g.GroupID); back(); }} testID={`klub-medical-group-${String(g.GroupID)}`} />
                        ))}
                    </>
                )}
            </Page>
        </View>
    );

    // The levels nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={levelOf(levels[i])} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="klub-medical-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}
