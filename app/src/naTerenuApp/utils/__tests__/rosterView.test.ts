/**
 * Task 52 (docs/LAYOUT-ONE-HAND.md §2 "Grupe, the roster, the member, Članovi", §6 questions 18 and 19, §7.1 found 2, 3 and 7,
 * Appendix A.9-A.12, items 102-123): utils/rosterView.ts -- the roster's three dots with EACH ONE'S OWN WORDS (the RSVP read the
 * fee's words to VoiceOver until task 52), the row's line that says in words what needs attention (nothing for what the role does
 * not get), the parents' chat switch asking before it closes, Grupe's empty texts, the member page's rows (who gets which block:
 * the app's own role lists, unchanged; a refusal draws nothing, a failure is said), the record's lines a field at a time, the
 * contacts' rows, Što je ovo?, Članovi' line. Then the screens' sources: THE MEDICAL READS EXACTLY AS BEFORE (the roster's icons
 * once per opening and on a pull, never on `club:changed`; the member's certificate only on the row's tap, once per opening of the
 * page), the switch asking on the page, the blocks, the testIDs the UI scripts drive and the scripts' new steps.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
    ATTENDANCE_ROLES, DOTS, DOT_WORD_KEY, MEDICAL_ROLES, MEDICAL_WORD_KEY, answerState, attendanceRowValue, attentionLine, cashShown, chatRowShown,
    coachesOf, contactActions, dotSaid, dotWordKey, feesRowView, feesStatus, groupsEmptyKey, listState, medicalStatus, memberAttention, memberBlocksFor,
    memberFacts, memberGroups, memberRowSaid, memberWhatIs, parentsSwitchStep, rsvpStatus, searchCountKey, warningsRowShown,
} from '../rosterView';

const root = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
const code = (rel: string) => read(rel).replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
type Tree = { [k: string]: string | Tree };
const HR = JSON.parse(read('../assets/i18n/app/HR.json')) as Tree;
const EN = JSON.parse(read('../assets/i18n/app/EN.json')) as Tree;
const lookup = (tree: Tree, key: string): string | undefined => {
    const v = key.replace(/^app:/, '').split('.').reduce<string | Tree | undefined>((o, k) => (o && typeof o === 'object' ? o[k] : undefined), tree);
    return typeof v === 'string' ? v : undefined;
};
/** A `t` that answers in Croatian, as the app does, with its {{variables}}. */
const tHr = (key: string, vars?: Record<string, unknown>) =>
    (lookup(HR, key) ?? `?${key}`).replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars?.[k] ?? ''));

describe('R1: the roster\'s three dots, each with its own words (§7.1 found 3)', () => {
    it('the RSVP of the group\'s next event: coming green, not coming red, no answer orange, not on its list or no event grey (task 16, unchanged)', () => {
        const answers = new Map<number, 'yes' | 'no' | null>([[1, 'yes'], [2, 'no'], [3, null]]);
        assert.equal(rsvpStatus(answers, 1), 'ok');
        assert.equal(rsvpStatus(answers, 2), 'bad');
        assert.equal(rsvpStatus(answers, 3), 'warn');
        assert.equal(rsvpStatus(answers, 4), undefined);
        assert.equal(rsvpStatus(null, 1), undefined);
    });
    it('the fee: FeeState for a coach, a team manager and the treasurer; Owes for the president and the secretary; nothing sent grey (task 12, unchanged)', () => {
        assert.equal(feesStatus({ FeeState: 'bad' }), 'bad');
        assert.equal(feesStatus({ FeeState: 'ok', Owes: 1 }), 'ok');
        assert.equal(feesStatus({ Owes: 1 }), 'warn');
        assert.equal(feesStatus({ Owes: 0 }), 'ok');
        assert.equal(feesStatus({}), undefined);
        assert.equal(medicalStatus('warn'), 'warn');
        assert.equal(medicalStatus(undefined), undefined);
    });
    it('EACH DOT READS ITS OWN WORDS: the RSVP "dolazi / bez odgovora / ne dolazi", never the fee\'s "u redu / duguje / duguje dugo"', () => {
        assert.deepEqual(DOTS.map((d) => d.icon), ['📅', '🩺', '💶']);
        assert.equal(dotSaid(tHr, 'rsvp', 'ok'), 'Dolazak: dolazi');
        assert.equal(dotSaid(tHr, 'rsvp', 'warn'), 'Dolazak: bez odgovora');
        assert.equal(dotSaid(tHr, 'rsvp', 'bad'), 'Dolazak: ne dolazi');
        assert.equal(dotSaid(tHr, 'fees', 'warn'), 'Članarina: duguje');
        assert.equal(dotSaid(tHr, 'fees', 'bad'), 'Članarina: duguje dugo');
        assert.equal(dotSaid(tHr, 'medical', 'bad'), 'Liječnički pregled: istekla ili je nema');
        assert.equal(dotSaid(tHr, 'rsvp', undefined), 'Dolazak: ne prikazuje se');
        for (const s of ['ok', 'warn', 'bad'] as const) assert.notEqual(DOT_WORD_KEY.rsvp[s], DOT_WORD_KEY.fees[s]);
        for (const kind of ['rsvp', 'medical', 'fees'] as const) {
            for (const s of ['ok', 'warn', 'bad', 'none', undefined] as const) {
                const key = dotWordKey(kind, s);
                assert.ok(lookup(HR, key) && lookup(EN, key), `${kind} ${String(s)}: ${key}`);
            }
        }
        // The component draws them: its labels are dotSaid's, no word of its own.
        const icons = code('components/RosterStatusIcons/index.tsx');
        assert.match(icons, /accessibilityLabel=\{dotSaid\(t, kind, status\)\}/);
        assert.doesNotMatch(icons, /STATUS_KEY|roster\.status\./);
        assert.doesNotMatch(icons, /RosterStatusLegend/, 'the legend went into Što je ovo?');
    });
});

describe('R2: the row\'s line says in words what needs attention (§6, 18)', () => {
    it('nothing for what the role does not get; null when it gets none of the three', () => {
        assert.equal(memberAttention({}), null);
        assert.equal(attentionLine(tHr, null), null);
        // the treasurer: the fee only
        assert.deepEqual(memberAttention({ fees: 'warn' })?.parts.map((p) => p.kind), ['fees']);
    });
    it('all known and fine: "sve u redu" in the good tone; "none" (not needed) is fine too', () => {
        const a = memberAttention({ rsvp: 'ok', medical: { Icon: 'ok', Status: 'valid' }, fees: 'ok' });
        assert.deepEqual(a, { parts: [], tone: 'good' });
        assert.equal(attentionLine(tHr, a), 'sve u redu');
        assert.equal(attentionLine(tHr, memberAttention({ fees: 'none' })), 'sve u redu');
    });
    it('orange and red in the dots\' order, each with its glyph and its own word; red wins the tone', () => {
        const a = memberAttention({ rsvp: 'ok', medical: { Icon: 'bad', Status: 'expired' }, fees: 'warn' });
        assert.equal(attentionLine(tHr, a), '🩺 istekla · 💶 duguje');
        assert.equal(a?.tone, 'bad');
        const b = memberAttention({ rsvp: 'warn', medical: { Icon: 'warn', Status: 'expiring' }, fees: 'bad' });
        assert.equal(attentionLine(tHr, b), '📅 bez odgovora · 🩺 uskoro istječe · 💶 duguje dugo');
        assert.equal(memberAttention({ rsvp: 'warn' })?.tone, 'warn');
        assert.equal(attentionLine(tHr, memberAttention({ rsvp: 'bad' })), '📅 ne dolazi');
        // a new member's grace month: the icon orange, the word the status's
        assert.equal(attentionLine(tHr, memberAttention({ medical: { Icon: 'warn', Status: 'missing' } })), '🩺 nema svjedodžbe');
        for (const k of Object.values(MEDICAL_WORD_KEY)) assert.ok(lookup(HR, k) && lookup(EN, k), k);
    });
    it('VoiceOver reads the row: the name, its line, then each dot with its own words', () => {
        assert.equal(memberRowSaid(tHr, 'Luka Horvat', '2015. godište · 11 god.', { rsvp: 'warn', fees: 'bad' }),
            'Luka Horvat, 2015. godište · 11 god., Dolazak: bez odgovora, Liječnički pregled: ne prikazuje se, Članarina: duguje dugo');
    });
});

describe('R3: the roster\'s page, Grupe and Članovi', () => {
    it('the coach register\'s warnings: a row only where the API says this role sees them and there are some', () => {
        assert.equal(warningsRowShown(1, 2), true);
        assert.equal(warningsRowShown(1, 0), false);
        assert.equal(warningsRowShown(0, 2), false);
        assert.equal(warningsRowShown(undefined, 2), false);
    });
    it('THE PARENTS\' CHAT: on at once, off asks on the page first (it closed unasked until task 52: §7.1 found 2)', () => {
        assert.equal(parentsSwitchStep(true), 'send');
        assert.equal(parentsSwitchStep(false), 'ask');
    });
    it('a list: spinning while nothing came, the failure only without rows (a failed re-read keeps them), empty, rows', () => {
        assert.equal(listState(null, null), 'loading');
        assert.equal(listState(null, 'Nema veze.'), 'failed');
        assert.equal(listState([], null), 'empty');
        assert.equal(listState([1], 'Nema veze.'), 'rows');
    });
    it('Grupe\'s empty texts as before; a group\'s coaches; Članovi\' line', () => {
        assert.equal(groupsEmptyKey(false, true), 'app:groups.noSeason');
        assert.equal(groupsEmptyKey(true, true), 'app:groups.noGroups');
        assert.equal(groupsEmptyKey(true, false), 'app:groups.noGroupsCoach');
        assert.deepEqual(coachesOf([{ GroupID: 1, n: 'a' }, { GroupID: 2, n: 'b' }, { GroupID: 1, n: 'c' }], 1).map((c) => c.n), ['a', 'c']);
        assert.equal(tHr(searchCountKey(''), { n: 214 }), 'Sadašnjih članova: 214');
        assert.equal(tHr(searchCountKey('Luka'), { n: 3 }), 'Pronađeno: 3');
    });
});

describe('R4: the member\'s page -- who gets which row, the values, the record', () => {
    it('THE APP\'S OWN ROLE LISTS, as before: Dolasci PR SE C TM, the medical certificate PR SE C; the treasurer neither', () => {
        assert.deepEqual([...ATTENDANCE_ROLES], ['president', 'secretary', 'coach', 'team_manager']);
        assert.deepEqual([...MEDICAL_ROLES], ['president', 'secretary', 'coach']);
        assert.deepEqual(memberBlocksFor(['president']), { attendance: true, medical: true });
        assert.deepEqual(memberBlocksFor(['secretary']), { attendance: true, medical: true });
        assert.deepEqual(memberBlocksFor(['coach']), { attendance: true, medical: true });
        assert.deepEqual(memberBlocksFor(['team_manager']), { attendance: true, medical: false });
        assert.deepEqual(memberBlocksFor(['treasurer']), { attendance: false, medical: false });
        assert.deepEqual(memberBlocksFor(['treasurer', 'team_manager']), { attendance: true, medical: false });
        assert.deepEqual(memberBlocksFor([]), { attendance: false, medical: false });
        // Poruka igraču i roditeljima: a current member only (a former member without the chat button, as before)
        assert.equal(chatRowShown({ LeftDate: null }), true);
        assert.equal(chatRowShown({ LeftDate: '2026-06-30' }), false);
    });
    it('A REFUSAL DRAWS NOTHING (as before), A FAILURE IS SAID (§7.1 found 4)', () => {
        assert.equal(answerState({ success: true, data: { View: 'icon' } }), 'data');
        assert.equal(answerState({ success: false, errorCode: '117501', error: 'Nije pronađeno.' }), 'refused');
        assert.equal(answerState({ success: false, error: 'Nema veze.', unreachable: true }), 'failed');
        assert.equal(answerState({ success: false, error: 'Greška poslužitelja.' }), 'failed', 'a 5xx carries no code');
        assert.equal(answerState({ success: true, data: null }), 'failed');
    });
    it('Članarine\'s value per the API\'s View: the card the word and the balance; owes "Duguje" / "Ne duguje"; one word; never an amount but the card\'s', () => {
        assert.deepEqual(feesRowView({ View: 'card', state: { FeeState: 'bad', BalanceCents: 9000 } }), { wordKey: 'app:fees.state.bad', tone: 'bad', balanceCents: 9000 });
        assert.deepEqual(feesRowView({ View: 'owes', state: { Owes: 1 } }), { wordKey: 'app:fees.klub.owes', tone: 'warn', balanceCents: null });
        assert.deepEqual(feesRowView({ View: 'owes', state: { Owes: 0 } }), { wordKey: 'app:fees.klub.owesNot', tone: 'good', balanceCents: null });
        assert.deepEqual(feesRowView({ View: 'icon', state: { FeeState: 'warn', BalanceCents: 100 } }), { wordKey: 'app:fees.state.warn', tone: 'warn', balanceCents: null });
        assert.deepEqual(feesRowView({ View: 'icon', state: {} }), { wordKey: 'app:fees.state.ok', tone: 'good', balanceCents: null });
        // Naplati gotovinu: the card only (the treasurer's and the president's), as before
        assert.equal(cashShown({ View: 'card', state: {} }, true), true);
        assert.equal(cashShown({ View: 'owes', state: {} }, true), false);
        assert.equal(cashShown({ View: 'icon', state: {} }, true), false);
        assert.equal(cashShown(null, true), false);
    });
    it('Dolasci\' value: this month\'s present and late of all but the excused', () => {
        const row = (Scope: string, Present: number, Late: number, Absent: number) => ({ Scope, Present, Late, Absent });
        assert.deepEqual(attendanceRowValue({ totals: [row('season', 20, 2, 3), row('month', 6, 1, 1)] }), { came: 7, of: 8 });
        assert.equal(attendanceRowValue({ totals: [row('season', 1, 0, 0)] }), null);
        assert.equal(attendanceRowValue(null), null);
    });
    it('THE RECORD\'S LINES, A LINE ONLY WHEN ITS FIELD ARRIVED (each role its own columns), with the old lines\' testIDs', () => {
        const words = { day: (v: string | null | undefined) => (v ? v.split('-').reverse().join('.') : ''), age: 11, categoryKey: 'app:category.active' };
        // a coach: the number, the name, the birth date (the API sends nothing more)
        assert.deepEqual(memberFacts(tHr, { MemberNo: 5, BirthDate: '2015-03-04' }, words), [
            { label: 'Datum rođenja', value: '04.03.2015 · 11 god.', testID: 'member-birth' },
        ]);
        // the treasurer: the category
        assert.deepEqual(memberFacts(tHr, { MemberNo: 5, Category: 'active' }, { ...words, age: null }).map((f) => f.label), ['Kategorija']);
        // the president and the secretary: everything, in the old order
        const all = memberFacts(tHr, {
            MemberNo: 5, Category: 'active', BirthDate: '2015-03-04', Sex: 'm', Oib: null, HasOib: 1, Address: 'Ilica 1', PostalCode: '10000', City: 'Zagreb',
            JoinedDate: '2024-09-01', LeftDate: '2026-06-30', LeftReason: 'Preselio', Claimed: 1, Note: 'Alergija na pelud',
        }, words);
        assert.deepEqual(all.map((f) => f.label), ['Kategorija', 'Datum rođenja', 'Spol', 'OIB', 'Adresa', 'Datum pristupanja', 'Prestanak članstva', 'Razlog prestanka',
            'Račun u aplikaciji', 'Napomena']);
        assert.deepEqual(all.map((f) => f.testID).filter(Boolean), ['member-category', 'member-birth', 'member-oib', 'member-address']);
        assert.equal(all.find((f) => f.label === 'OIB')?.value, 'upisan');
        assert.equal(all.find((f) => f.label === 'Adresa')?.value, 'Ilica 1, 10000 Zagreb');
        assert.equal(memberFacts(tHr, { MemberNo: 5, Oib: null, HasOib: 1, OibUnreadable: 1 }, words)[0].value, 'nije moguće pročitati');
        assert.equal(memberFacts(tHr, { MemberNo: 5, BirthDate: null }, words)[0].value, 'nije upisano');
    });
    it('a contact\'s rows: Nazovi (the digits only) and Pošalji e-poštu; none without either', () => {
        assert.deepEqual(contactActions({ Phone: '091 234 5678', Email: 'ana@primjer.hr' }), [
            { kind: 'call', url: 'tel:0912345678', shown: '091 234 5678' }, { kind: 'mail', url: 'mailto:ana@primjer.hr', shown: 'ana@primjer.hr' },
        ]);
        assert.deepEqual(contactActions({ Phone: '+385 91 234', Email: '' }).map((a) => a.url), ['tel:+38591234']);
        assert.deepEqual(contactActions({ Phone: '', Email: '' }), []);
    });
    it('the groups now and before; Što je ovo?\'s texts', () => {
        const g = memberGroups([{ ToDate: null, n: 1 }, { ToDate: '2026-06-30', n: 2 }]);
        assert.deepEqual([g.current.length, g.past.length], [1, 1]);
        assert.deepEqual(memberGroups(undefined), { current: [], past: [] });
        assert.deepEqual(memberWhatIs({ canEdit: true, feesView: 'card', chat: true }), ['member.editInConsole', 'fees.klub.cardHint', 'chat.playerAndParentsHint']);
        assert.deepEqual(memberWhatIs({ canEdit: false, feesView: 'owes', chat: false }), ['fees.klub.narrowHint']);
        assert.deepEqual(memberWhatIs({ canEdit: false, feesView: null, chat: true }), ['chat.playerAndParentsHint']);
    });
});

describe('R5: the screens\' sources -- the medical reads as before, the switch asking, the blocks, the testIDs', () => {
    const roster = code('screens/RosterScreen/index.tsx');
    const member = code('screens/MemberScreen/index.tsx');
    const search = code('screens/MemberSearchScreen/index.tsx');
    const groups = code('components/GroupsList/index.tsx');
    const fees = code('components/MemberFeesBlock/index.tsx');
    const att = code('components/AttendanceBlock.tsx');
    const medical = code('components/MedicalBlock/index.tsx');
    const chat = code('components/ChatLinks.tsx');
    const app = code('App.tsx');
    it('THE ROSTER\'S MEDICAL ICONS: read once per opening and on a pull, never on club:changed, a timer or the bump', () => {
        assert.equal(count(roster, /useMedicalIcons\(/g), 1);
        assert.match(roster, /const medical = useMedicalIcons\(\{ groupID \}\);/);
        assert.equal(count(roster, /medical\.reload\(\)/g), 1);
        assert.match(roster, /const refresh = \(\) => \{ setRefreshing\(true\); void Promise\.all\(\[load\(\), medical\.reload\(\)\]\)/);
        assert.match(roster, /realtime\.on\('club:changed', \(p\) => \{\s*if \([^\n]*\) void load\(\);\s*\}\)/);
        assert.doesNotMatch(roster, /setInterval|setTimeout|bumpCounter|useOnTopAgain/);
    });
    it('THE MEMBER\'S CERTIFICATE: only on the row\'s tap (its page), the block opened there, what it read kept -- no second look while the member stays open', () => {
        assert.equal(count(member, /<MedicalBlock /g), 1);
        // Task 59: the block draws the whole page (its exams' pages and questions its own levels); what it read stays kept here.
        assert.match(member, /case 'medical':[^]*<MedicalBlock memberID=\{memberID\} variant="staff"[^]*kept=\{\{ data: medicalKept, keep: setMedicalKept \}\}/);
        assert.match(member, /\{blocks\.medical \? \(\s*<Row icon="🩺" title=\{t\('medical\.title'\)\}[^]*onPress=\{\(\) => setPage\('medical'\)\} testID="member-medical-open"/);
        assert.doesNotMatch(member, /useMedicalService|useMedicalIcons/);
        assert.match(medical, /const hadKept = !!kept\?\.data;\s*useEffect\(\(\) => \{ if \(on && !hadKept\) void load\(\); \}, \[on, load, hadKept\]\);/);
        assert.equal(count(medical, /svc\.member\(/g), 1);
        // Task 59: the page reads through the one hook, opened = on (the member's row was the tap), with what the member's page kept.
        assert.match(medical, /const med = useMemberMedical\(memberID, true, kept\);/);
        assert.equal(count(medical, /useMemberMedical\(/g), 2);
    });
    it('the other reads at the same times: the fees on opening and on club:changed fees, the attendance on opening and the bump (PR SE C TM)', () => {
        assert.match(member, /const fees = useMemberFees\(memberID, !!data\?\.member\);/);
        assert.match(member, /const attendance = useMemberAttendance\(memberID, blocks\.attendance && !!data\?\.member\);/);
        assert.match(fees, /if \(!on\) return;/);
        assert.match(fees, /realtime\.on\('club:changed', \(p\) => \{\s*if \(\(p as \{ What\?: string \} \| null\)\?\.What === 'fees'\) void load\(\);/);
        assert.match(att, /useEffect\(\(\) => \{ void load\(\); \}, \[load, bump\]\);/);
        assert.match(att, /if \(!on\) return;/);
        // the blocks say a failure; a refusal draws nothing
        for (const s of [fees, att]) assert.match(s, /const s = answerState\(r\);/);
        assert.match(member, /fees\.state === 'failed'/);
        assert.match(member, /attendance\.state === 'failed'/);
        // Task 59: the membership page draws the same rows (its card AttendanceBlock went): a failure said with its retry.
        assert.match(code('screens/MembershipScreen/index.tsx'), /if \(attendance\.state === 'failed'\)/);
    });
    it('THE PARENTS\' CHAT SWITCH ASKS ON THE PAGE before it closes (an Ask level); the rows are Rows, no system Switch', () => {
        assert.match(roster, /toggle=\{\{ on: !!chats\.parents, busy: chats\.busy, onChange: switchParents \}\} testID="roster-parents-switch"/);
        assert.match(roster, /if \(parentsSwitchStep\(want\) === 'ask'\) setPage\('parentsAsk'\);\s*else void chats\.setParents\(true\);/);
        assert.equal(count(roster, /chats\.setParents\(false\)/g), 1);
        assert.match(roster, /const closeParents = async \(\) => \{ if \(await chats\.setParents\(false\)\) closePage\(\); \};/);
        assert.match(roster, /<Ask[^]*question=\{t\('chat\.parentsCloseTitle'\)\}[^]*testID: 'roster-parents-ok'/);
        assert.match(roster, /<SwipeBackWrapper parent=\{rosterLevel\} onBack=\{closePage\}>/);
        assert.doesNotMatch(chat, /<Switch|TouchableOpacity/);
        assert.doesNotMatch(roster + member + search + chat, /appAlert\(t\('chat|Alert\.alert/);
    });
    it('the blocks: Page, PageAnswer, Row, Tile, Facts, MoreGroup, WhatIsRow, BottomButton; no TouchableOpacity, no literal height', () => {
        for (const [name, s] of [['roster', roster], ['member', member], ['search', search], ['groups', groups], ['fees', fees], ['chat', chat]] as const) {
            assert.doesNotMatch(s, /TouchableOpacity|ListRow|height: \d|minHeight: \d/, name);
        }
        for (const s of [roster, member, search, groups]) assert.doesNotMatch(s, /fontSize: \d/);
        assert.match(roster, /<Tile label=\{t\('klubToday\.nextTile'\)\}[^]*onPress=\{\(\) => onOpenEvent\(rsvp\.next\.EventID, rsvp\.next\.OccurDate\)\} testID="roster-next-event"/);
        assert.match(roster, /<WhatIsRow name="roster\.title" texts=\{\['roster\.legend'\]\}/);
        assert.match(member, /bottom=\{cashShown\(fees\.data, true\) \? <BottomButton label=\{t\('cash\.open'\)\} onPress=\{\(\) => onOpenCash\(memberID\)\} testID="member-fees-cash" \/> : null\}/);
        assert.match(member, /<SwipeBackWrapper parent=\{memberLevel\} onBack=\{closePage\}>/);
        assert.match(search, /minHeight: sizes\.heights\.bottomButton/);
        assert.match(groups, /valueLine=\{g\.Active === 0 \? t\('groups\.inactive'\) : null\}/);
        assert.doesNotMatch(groups, /opacity/);
    });
    it('the testIDs the UI scripts and webShot drive stay on what does the same thing', () => {
        for (const id of ['roster-screen', 'roster-group', 'roster-next-event', 'roster-coach-warnings', 'roster-error', 'roster-empty', 'roster-parents-switch']) {
            assert.match(roster, new RegExp(`testID="${id}"`), id);
        }
        assert.match(roster, /testID=\{`roster-row-\$\{m\.MemberID\}`\}/);
        assert.match(roster, /testID=\{`roster-icons-\$\{m\.MemberID\}`\}/);
        assert.match(roster, /`roster-coach-warning-\$\{w\.Kind\}-\$\{String\(w\.UserID\)\}`/);
        assert.match(code('components/RosterStatusIcons/index.tsx'), /testID=\{props\.testID \? `\$\{props\.testID\}-\$\{kind\}-\$\{status \?\? 'later'\}` : undefined\}/);
        for (const id of ['roster-chats', 'roster-chat-group', 'roster-chat-parents']) assert.match(chat, new RegExp(`testID="${id}"`), id);
        // task 72: the member page's button keeps 'member-chat' (and its error 'member-chat-error'); a lesson's page names its own
        assert.match(chat, /testID = 'member-chat'/);
        assert.match(chat, /testID=\{`\$\{testID\}-error`\}/);
        for (const id of ['member-screen', 'member-record', 'member-fees-open', 'member-attendance-open', 'member-medical-open', 'member-contacts', 'member-fees-cash', 'member-fees-hint']) {
            assert.match(member, new RegExp(`testID="${id}"`), id);
        }
        assert.match(member, /testID="member-attendance">\s*<AttendanceNumbers data=\{attendance\.data\} testID="member-attendance" \/>/);
        assert.match(member, /testID="member-medical"/);
        for (const id of ['member-fees', 'member-fees-balance', 'member-fees-overdue']) assert.match(fees, new RegExp(`testID="${id}"`), id);
        for (const id of ['member-fees-owes', 'member-fees-state']) assert.match(fees, new RegExp(`word\\('${id}'\\)`), id);
        for (const id of ['member-search', 'member-search-input', 'member-search-count', 'member-search-empty', 'member-search-error']) {
            assert.match(search, new RegExp(`testID="${id}"`), id);
        }
        assert.match(search, /testID=\{`member-search-row-\$\{item\.MemberID\}`\}/);
        for (const id of ['groups-screen', 'groups-error', 'groups-season', 'groups-empty']) assert.match(groups, new RegExp(`testID="${id}"`), id);
        assert.match(groups, /testID=\{`group-row-\$\{g\.GroupID\}`\}/);
    });
    it('the UI scripts open Članarine before its card (the fees moved one tap deeper): 12ui, 14ui, 15ui', () => {
        const s12 = read('../../../api/bin/e2eTask12ui.sh');
        assert.equal(count(s12, /\$\(w member-fees-open 20000\),\$\(c member-fees-open\)/g), 3);
        assert.match(read('../../../api/bin/e2eTask14ui.sh'), /\$\(w member-fees-open 30000\),\$\(c member-fees-open\),\$\(w member-fees 30000\),\$\(w member-fees-cash 20000\),\$\(c member-fees-cash\)/);
        assert.match(read('../../../api/bin/e2eTask15ui.sh'), /\$\(c klub-debtor-\$LUKA\),\$\(w member-fees-open 20000\)/);
    });
    it('AppContent hands the roster Termin, Što je ovo? and the help, and the member Što je ovo? and the help', () => {
        assert.match(app, /<RosterScreen[^]*?onOpenEvent=\{\(eventID, date\) => pushScreen\(\{ screen: 'event', eventID, date \}\)\}\s*onOpenWhatIs=\{screenProps\.onOpenWhatIs\}\s*onOpenHelp=\{onOpenHelp\}/);
        assert.match(app, /<MemberScreen[^]*?onOpenWhatIs=\{screenProps\.onOpenWhatIs\}\s*onOpenHelp=\{onOpenHelp\}/);
    });
    it('the new words in both languages, "vi", one form for every number; the old line\'s key gone', () => {
        for (const k of ['roster.rsvpStatus.ok', 'roster.rsvpStatus.warn', 'roster.rsvpStatus.bad', 'roster.allFine', 'roster.coachWarningsRow', 'groups.inactive',
            'chat.parentsCloseTitle', 'chat.parentsCloseBody', 'chat.parentsCloseOk', 'member.callRow', 'member.mailRow']) {
            assert.ok(lookup(HR, k) && lookup(EN, k), k);
        }
        assert.equal(lookup(HR, 'chat.parentsCloseTitle'), 'Zatvoriti razgovor roditelja?');
        assert.equal(lookup(HR, 'roster.allFine'), 'sve u redu');
        assert.equal(lookup(HR, 'roster.nextEvent'), undefined);
    });
});
