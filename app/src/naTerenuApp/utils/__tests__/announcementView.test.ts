import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
    ANNOUNCEMENT_LIMITS, announcementFormFields, type AnnouncementAudience, type AnnouncementDetail, type AnnouncementOptions, type AnnouncementPreview,
    type AnnouncementScope, type AnnouncementSeenByRow, type ClubAnnouncementRow, type ClubAnnouncementsList,
} from '@library/services/clubAnnouncementsService';
import {
    ANN_AUDIENCE_SHORT_KEY, AUDIENCES, announcementAnswer, announcementFacts, announcementMore, audienceOf, audienceWhatIs, blockedReason, clubAnnouncementRow,
    clubListAnswer, correctedLine, emptyAudience, formWhatIs, komeValue, leaveAsks, levelBack, nobody, photosLeft, photosValue, prefillAudience, previewLines,
    previewWanted, scopeEmpty, scopesOf, seenPerson, seenValue, shownAudiences, toggleID, withdrawnLine, withoutPhoto, withPicked, type AudienceState,
} from '../announcementView';

/**
 * Task 56 (docs/LAYOUT-ONE-HAND.md §2 "Announcements", "The coach on the field, counted", §6 13 and 24, Appendix A.18 items
 * 172–182): Obavijest, Obavijesti kluba and Nova obavijest as utils/announcementView.ts works them out, each part held against THE
 * OLD SCREENS' CODE (copied below as it stood on 2026-12-08): Obavijest's Više for exactly whom the old cards showed them, Tko je
 * pročitao never a contact, the form's audience prefilled as before, WHAT IS SENT field for field, why Pošalji is off in the old
 * order. And the screens' sources: "seen" called once per opening, the blocks (no TouchableOpacity, Switch or asking appAlert),
 * Naslov autofocused, Pošalji the bottom button, the testIDs `api/bin/e2eTask19ui.sh` drives and its new Kome step.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
const trOf = (set: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^app:/, ''));
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : key;
};
const tr = trOf(HR);

// A small deterministic random source, so a failure is the same every run.
let seed = 56;
const rnd = (): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
const coin = (): boolean => rnd() < 0.5;

const detail = (over: { a?: Partial<NonNullable<AnnouncementDetail['announcement']>>; my?: Partial<AnnouncementDetail['my']> } & Partial<Omit<AnnouncementDetail, 'announcement' | 'my'>> = {}): AnnouncementDetail => ({
    announcement: {
        AnnouncementID: 4, ClubID: 1, ClubName: 'NK Primjer', Title: 'Roditeljski sastanak', Body: 'U srijedu u 18:30.', Scope: 'groups', ToParents: 1, ToPlayers: 0,
        ToCoaches: 0, ToBoard: 0, IsImportant: 0, AuthorName: 'Ana Horvat', AuthorRole: 'coach', SentAt: '2026-11-13T13:05:00.000Z', CorrectedAt: null,
        WithdrawnAt: null, WithdrawnByName: '', WithdrawReason: '', Hidden: 0, RecipientCount: 14, ...over.a,
    },
    targets: over.targets ?? [{ Kind: 'group', RefID: 7, Name: 'U11' }],
    files: over.files ?? [],
    edits: over.edits ?? [],
    my: { IsRecipient: 1, IsAuthor: 0, IsBoard: 0, CanManage: 0, CanSeeSeen: 0, SeenAt: null, Kinds: 'parent', Via: [{ MemberID: 5, PersonID: 8, Name: 'Luka', Relation: 'mother' }], ...over.my },
    counts: over.counts === undefined ? null : over.counts,
});
const opts = (over: Partial<AnnouncementOptions['access']> = {}, groups: AnnouncementOptions['groups'] = [{ GroupID: 7, Name: 'U11', SectionID: 1, Members: 12 }]): AnnouncementOptions => ({
    access: { Role: 'coach', Scopes: 'groups', MayBoard: 0, ClubStatus: 'active', CanSend: 1, ...over },
    sections: [{ SectionID: 1, Sport: 'Nogomet' }, { SectionID: 2, Sport: 'Košarka' }],
    groups,
});
const preview = (over: Partial<AnnouncementPreview> = {}): AnnouncementPreview => ({
    People: 14, Parents: 12, Helpers: 2, Players: 0, Coaches: 0, Board: 0, Contacts: 9, Push: 5, Mails: 13, MailOff: 1, NoEmail: 0, SendCode: 0, ...over,
});

// ── THE OLD CODE (screens/KlubAnnouncementFormScreen and screens/AnnouncementScreen on 2026-12-08), copied ──────────────────────
type OldTo = Record<'ToParents' | 'ToPlayers' | 'ToCoaches' | 'ToBoard', boolean>;
const OLD_AUDIENCES = ['ToParents', 'ToPlayers', 'ToCoaches', 'ToBoard'] as const;
const oldAudience = (scope: AnnouncementScope, sectionIDs: number[], groupIDs: number[], important: boolean, to: OldTo): AnnouncementAudience => ({
    Scope: scope, SectionIDs: sectionIDs, GroupIDs: groupIDs, Important: important ? 1 : 0,
    ToParents: to.ToParents ? 1 : 0, ToPlayers: to.ToPlayers ? 1 : 0, ToCoaches: to.ToCoaches ? 1 : 0, ToBoard: to.ToBoard ? 1 : 0,
});
const oldBlocked = (title: string, body: string, correcting: boolean, scope: AnnouncementScope, sectionIDs: number[], groupIDs: number[], to: OldTo,
    pv: AnnouncementPreview | null, t: (k: string) => string): string | null => {
    const scopeEmpty = (scope === 'sections' && sectionIDs.length === 0) || (scope === 'groups' && groupIDs.length === 0);
    const nobody = !OLD_AUDIENCES.some((k) => to[k]);
    return title.trim().length < ANNOUNCEMENT_LIMITS.titleMin ? t('ann.form.needTitle')
        : body.trim().length === 0 ? t('ann.form.needBody')
            : correcting ? null
                : scopeEmpty ? t('ann.form.needScope')
                    : nobody ? t('ann.form.needAudience')
                        : pv && pv.SendCode !== 0 ? t(`translation:errorcode.${String(pv.SendCode)}`)
                            : pv && pv.People === 0 ? t('ann.form.nobody') : null;
};
/** The old form's state once the options came: groups, nothing chosen, Roditelji i pratnja; then the club or the only group. */
const oldPrefill = (o: AnnouncementOptions): { scope: AnnouncementScope; groupIDs: number[] } => {
    let scope: AnnouncementScope = 'groups';
    let groupIDs: number[] = [];
    if (o.access.Scopes.includes('club')) scope = 'club';
    else if (o.groups.length === 1) groupIDs = [o.groups[0].GroupID];
    return { scope, groupIDs };
};
/** The old Obavijest's cards: Prije ispravka when edits came, Tko je pročitao when counts came, Ispravi / Povuci for CanManage. */
const oldCards = (d: AnnouncementDetail): string[] => [
    ...(d.edits.length > 0 ? ['edits'] : []), ...(d.counts ? ['seen'] : []), ...(d.my.CanManage === 1 ? ['correct', 'withdraw'] : []),
];

const randomState = (): AudienceState => ({
    scope: pick(['club', 'sections', 'groups'] as const),
    sectionIDs: [1, 2].filter(() => coin()),
    groupIDs: [7, 8, 9].filter(() => coin()),
    to: { ToParents: coin(), ToPlayers: coin(), ToCoaches: coin(), ToBoard: coin() },
    important: coin(),
});

describe('Obavijest: the answer, its lines, its facts (A 172–174)', () => {
    it('the answer: ❗ and the title, "NK Primjer · Ana Horvat, trener · <when>"', () => {
        const a = detail({ a: { IsImportant: 1 } }).announcement!;
        const v = announcementAnswer(a, tr);
        assert.equal(v.value, '❗ Roditeljski sastanak');
        assert.match(v.line, /^NK Primjer · Ana Horvat, trener · \d/);
        assert.equal(announcementAnswer(detail().announcement!, tr).value, 'Roditeljski sastanak');
    });
    it('withdrawn and corrected in the old words; nothing while it stands', () => {
        const a = detail({ a: { WithdrawnAt: '2026-11-14T09:00:00.000Z', WithdrawnByName: 'Tanja Tajnica', WithdrawReason: 'Greška' } }).announcement!;
        assert.match(withdrawnLine(a, tr) ?? '', /^Obavijest je povukao\/la Tanja Tajnica, .+\. Razlog: Greška$/);
        assert.match(withdrawnLine({ ...a, WithdrawReason: '' }, tr) ?? '', /^Obavijest je povukao\/la Tanja Tajnica, [^R]+$/);
        assert.equal(withdrawnLine(detail().announcement!, tr), null);
        assert.match(correctedLine(detail({ a: { CorrectedAt: '2026-11-14T09:10:00.000Z' } }).announcement!, tr) ?? '', /^✎ Ispravljeno \d/);
        assert.equal(correctedLine(detail().announcement!, tr), null);
    });
    it('Za: the targets\' names (or the scope\'s words) and the audiences, as the old line; Dobili ste je kao only for a recipient with a way', () => {
        assert.deepEqual(announcementFacts(detail({ a: { ToPlayers: 1 } }), tr), [['Za', 'U11 · Roditelji i pratnja, Igrači'], ['Dobili ste je kao', 'mama · Luka']]);
        assert.deepEqual(announcementFacts(detail({ a: { Scope: 'club', ToBoard: 1, ToParents: 0 }, targets: [] }), tr)[0], ['Za', 'Cijeli klub · Uprava']);
        assert.equal(announcementFacts(detail({ my: { IsRecipient: 0 } }), tr).length, 1);
        assert.equal(announcementFacts(detail({ my: { Via: [] } }), tr).length, 1);
        assert.deepEqual(announcementFacts({ ...detail(), announcement: null }, tr), []);
    });
});

describe('Obavijest\'s Više: for exactly whom the old cards showed them (A 175–177)', () => {
    it('every mix of edits, counts and CanManage (the author, PR, SE) against the old cards', () => {
        for (const edits of [[], [{ EditID: 1, OldTitle: 'Stari', OldBody: 'Stari tekst', ByName: 'Ana', EditedAt: '2026-11-14T09:10:00.000Z' }]]) {
            for (const counts of [null, { Recipients: 14, Seen: 12, Mailed: 3 }]) {
                for (const CanManage of [0, 1]) {
                    for (const IsRecipient of [0, 1]) {
                        for (const WithdrawnAt of [null, '2026-11-14T09:00:00.000Z']) {
                            const d = detail({ edits, counts, my: { CanManage, CanSeeSeen: counts ? 1 : 0, IsRecipient }, a: { WithdrawnAt } });
                            assert.deepEqual(announcementMore(d), oldCards(d), JSON.stringify({ e: edits.length, counts: !!counts, CanManage, IsRecipient, WithdrawnAt }));
                        }
                    }
                }
            }
        }
    });
    it('Tko je pročitao\'s value "Otvorilo 12 od 14"', () => {
        assert.equal(seenValue({ Seen: 12, Recipients: 14 }, tr), 'Otvorilo 12 od 14');
        assert.equal(seenValue({ Seen: 1, Recipients: 2 }, trOf(EN)), 'Opened by 1 of 2');
    });
    it('a person: ✓ / ○, the name, how they are in the audience, opened in the good tone or the mail\'s state; NEVER a contact', () => {
        const p = (over: Partial<AnnouncementSeenByRow>): AnnouncementSeenByRow => ({
            RecipientID: 3, Kind: 'account', Name: 'Marta Horvatić', Kinds: 'parent', Via: [{ MemberID: 5, PersonID: 8, Name: 'Luka', Relation: 'mother' }],
            SeenAt: null, MailState: 'sent', MailedAt: null, Push: 1, ...over,
        });
        const seen = seenPerson(p({ SeenAt: '2026-11-13T14:00:00.000Z' }), tr);
        assert.equal(seen.title, '✓ Marta Horvatić');
        assert.equal(seen.kinds, 'roditelj · mama · Luka');
        assert.match(seen.state, /^Otvoreno \d/);
        assert.equal(seen.tone, 'good');
        const not = seenPerson(p({ Kind: 'contact', Name: '', Kinds: 'contact', Via: [], MailState: 'noEmail' }), tr);
        assert.equal(not.title, '○ (bez imena) (bez aplikacije)');
        assert.equal(not.kinds, 'kontakt bez aplikacije');
        assert.equal(not.state, 'nije otvoreno · bez e-pošte');
        assert.equal(not.tone, null);
        for (const v of [seen, not]) assert.doesNotMatch(JSON.stringify(v), /@|\+385|\d{3} ?\d{3,4}/);
    });
    it('one page at a time, then out', () => {
        assert.deepEqual(levelBack(['seen']), []);
        assert.deepEqual(levelBack(['audience', 'photos']), ['audience']);
        assert.equal(levelBack([]), 'close');
    });
});

describe('Obavijesti kluba (A 178)', () => {
    const list = (CanWrite: number, total = 3): ClubAnnouncementsList => ({ access: { CanWrite, Role: 'coach', ClubStatus: CanWrite ? 'active' : 'setup' }, total, announcements: [] });
    it('＋ Nova obavijest only with access.CanWrite; else the setup note is the answer\'s line', () => {
        assert.deepEqual(clubListAnswer(list(1), tr), { value: 'Obavijesti: 3', line: null, canWrite: true });
        assert.deepEqual(clubListAnswer(list(0, 0), tr), { value: 'Obavijesti: 0', line: 'Klub je u pripremi: obavijesti se šalju tek kad je klub aktivan.', canWrite: false });
    });
    it('a row: the state\'s words first (never cut), then the targets, the author, when; ❗ Važno in the danger tone', () => {
        const row = (over: Partial<ClubAnnouncementRow>): ClubAnnouncementRow => ({
            AnnouncementID: 4, Title: 'Sastanak', Scope: 'groups', Targets: 'U11', ToParents: 1, ToPlayers: 0, ToCoaches: 0, ToBoard: 0, IsImportant: 0,
            AuthorName: 'Ana Horvat', AuthorRole: 'coach', IsMine: 1, SentAt: '2026-11-13T13:05:00.000Z', CorrectedAt: null, WithdrawnAt: null, Files: 0,
            Recipients: 14, Seen: 12, Mailed: 3, ...over,
        });
        const plain = clubAnnouncementRow(row({}), tr);
        assert.equal(plain.title, 'Sastanak');
        assert.match(plain.line, /^otvorilo 12\/14 · U11 · Ana Horvat · \d/);
        assert.equal(plain.value, null);
        const all = clubAnnouncementRow(row({ IsImportant: 1, Files: 2, CorrectedAt: '2026-11-14T09:10:00.000Z', WithdrawnAt: '2026-11-15T09:10:00.000Z' }), tr);
        assert.equal(all.title, 'Sastanak 📎');
        assert.match(all.line, /^ispravljeno · povučeno · otvorilo 12\/14 · U11/);
        assert.equal(all.value, '❗ Važno');
        assert.equal(all.valueTone, 'bad');
    });
});

describe('Nova obavijest: the audience prefilled as before, what is sent, why Pošalji is off (A 179–182)', () => {
    it('before the options: groups, nothing chosen, Roditelji i pratnja on, not important', () => {
        assert.deepEqual(emptyAudience(), { scope: 'groups', sectionIDs: [], groupIDs: [], to: { ToParents: true, ToPlayers: false, ToCoaches: false, ToBoard: false }, important: false });
    });
    it('prefilled exactly as the old form: the whole club where offered, else a coach\'s only group', () => {
        const cases = [
            opts({ Scopes: 'club,sections,groups', MayBoard: 1, Role: 'president' }),
            opts({ Scopes: 'groups' }),
            opts({ Scopes: 'groups' }, [{ GroupID: 7, Name: 'U9', SectionID: 1, Members: 10 }, { GroupID: 8, Name: 'U11', SectionID: 1, Members: 12 }]),
            opts({ Scopes: 'groups' }, []),
            opts({ Scopes: 'sections,groups' }, [{ GroupID: 9, Name: 'U13', SectionID: 1, Members: 9 }]),
        ];
        for (const o of cases) {
            const s = prefillAudience(emptyAudience(), o);
            const old = oldPrefill(o);
            assert.equal(s.scope, old.scope, o.access.Scopes);
            assert.deepEqual(s.groupIDs, old.groupIDs, o.access.Scopes);
            assert.deepEqual(s.to, emptyAudience().to);
        }
    });
    it('WHAT IS SENT = the old form\'s fields for the same answers (3 000 random ones); the preview asked for as before', () => {
        for (let i = 0; i < 3000; i++) {
            const s = randomState();
            const old = oldAudience(s.scope, s.sectionIDs, s.groupIDs, s.important, s.to);
            assert.deepEqual(audienceOf(s), old);
            const title = pick(['  Sastanak ', 'Ab', 'Trening sutra']);
            const body = pick(['', 'Tekst', '  ']);
            assert.deepEqual(announcementFormFields(title.trim(), body, audienceOf(s)), announcementFormFields(title.trim(), body, old));
            const correcting = coin();
            const o = coin() ? opts() : null;
            const oldScopeEmpty = (s.scope === 'sections' && s.sectionIDs.length === 0) || (s.scope === 'groups' && s.groupIDs.length === 0);
            const oldNobody = !OLD_AUDIENCES.some((k) => s.to[k]);
            assert.equal(scopeEmpty(s), oldScopeEmpty);
            assert.equal(nobody(s), oldNobody);
            assert.equal(previewWanted(correcting, o, s), !(correcting || !o || oldScopeEmpty || oldNobody));
        }
    });
    it('why Pošalji is off: the old chain, in its order and words (3 000 random answers, the API\'s SendCode and nobody included)', () => {
        const t = (k: string) => k;
        for (let i = 0; i < 3000; i++) {
            const s = randomState();
            const title = pick(['', 'Ab', ' Abc ', 'Sastanak']);
            const body = pick(['', ' ', 'Tekst']);
            const correcting = coin();
            const pv = pick([null, preview(), preview({ SendCode: 117009 }), preview({ People: 0 })]);
            assert.equal(blockedReason(title, body, correcting, s, pv, t), oldBlocked(title, body, correcting, s.scope, s.sectionIDs, s.groupIDs, s.to, pv, t));
        }
        assert.equal(blockedReason('Sastanak', 'Tekst', false, emptyAudience(), null, tr), 'Odaberite barem jednu sekciju ili grupu.');
    });
    it('the scopes offered, Uprava only with MayBoard, a chosen row toggles', () => {
        assert.deepEqual(scopesOf(null), ['groups']);
        assert.deepEqual(scopesOf(opts({ Scopes: 'club,sections,groups' })), ['club', 'sections', 'groups']);
        assert.deepEqual(shownAudiences(opts({ MayBoard: 0 })), ['ToParents', 'ToPlayers', 'ToCoaches']);
        assert.deepEqual(shownAudiences(opts({ MayBoard: 1 })), ['ToParents', 'ToPlayers', 'ToCoaches', 'ToBoard']);
        assert.deepEqual(toggleID([7], 8), [7, 8]);
        assert.deepEqual(toggleID([7, 8], 7), [8]);
        assert.deepEqual([...AUDIENCES], [...OLD_AUDIENCES]);
    });
    it('the Kome row says where, who and how many: "U11 · roditelji · 14 osoba"; nothing chosen in words', () => {
        const coach = prefillAudience(emptyAudience(), opts());
        assert.equal(komeValue(opts(), coach, preview(), tr), 'U11 · roditelji · 14\u00a0osoba');
        assert.equal(komeValue(opts(), coach, null, tr), 'U11 · roditelji');
        const board = prefillAudience(emptyAudience(), opts({ Scopes: 'club,sections,groups', MayBoard: 1 }));
        assert.equal(komeValue(opts({ Scopes: 'club,sections,groups', MayBoard: 1 }), { ...board, to: { ...board.to, ToBoard: true } }, preview({ People: 32 }), tr),
            'Cijeli klub · roditelji, uprava · 32\u00a0osoba');
        assert.equal(komeValue(opts(), { ...coach, scope: 'sections', sectionIDs: [2] }, null, tr), 'Košarka · roditelji');
        assert.equal(komeValue(opts(), { ...coach, groupIDs: [], to: { ...coach.to, ToParents: false } }, preview(), tr), 'nije odabrano · nije odabrano');
        assert.equal(komeValue(opts(), coach, preview(), trOf(EN)), 'U11 · parents · 14\u00a0people');
        for (const k of AUDIENCES) assert.ok(typeof lookup(HR, ANN_AUDIENCE_SHORT_KEY[k].slice(4)) === 'string' && typeof lookup(EN, ANN_AUDIENCE_SHORT_KEY[k].slice(4)) === 'string', k);
    });
    it('the preview\'s two lines (how many, the channels) as before', () => {
        assert.deepEqual(previewLines(preview(), tr), ['Obavijest će dobiti 14 osoba.', 'Push: 5 · e-poštom: 13 · e-pošta isključena: 1 · bez e-pošte: 0 · kontakti bez aplikacije: 9']);
    });
    it('Slike: "0 od 5", at most five picked, one taken off', () => {
        assert.equal(photosValue(0, tr), '0 od 5');
        assert.equal(photosLeft(3), 2);
        assert.equal(photosLeft(7), 0);
        assert.deepEqual(withPicked([1, 2, 3], [4, 5, 6]), [1, 2, 3, 4, 5]);
        assert.deepEqual(withoutPhoto(['a', 'b', 'c'], 1), ['a', 'c']);
    });
    it('leaving asks with a title, a text or a picture; a correction only when changed', () => {
        assert.equal(leaveAsks({ title: '', body: '' }, { title: '', body: '', photos: 0 }), false);
        assert.equal(leaveAsks({ title: '', body: '' }, { title: 'S', body: '', photos: 0 }), true);
        assert.equal(leaveAsks({ title: '', body: '' }, { title: '', body: 'T', photos: 0 }), true);
        assert.equal(leaveAsks({ title: '', body: '' }, { title: '', body: '', photos: 1 }), true);
        assert.equal(leaveAsks({ title: 'Stari', body: 'Tekst' }, { title: 'Stari', body: 'Tekst', photos: 0 }), false);
        assert.equal(leaveAsks({ title: 'Stari', body: 'Tekst' }, { title: 'Novi', body: 'Tekst', photos: 0 }), true);
    });
    it('Što je ovo?: "PDF-ove …" on the form (none on a correction), the audience\'s hint on Kome? (a coach\'s or the board\'s)', () => {
        assert.deepEqual(formWhatIs(false), ['app:ann.form.pdfInConsole']);
        assert.deepEqual(formWhatIs(true), []);
        assert.deepEqual(audienceWhatIs(opts({ Scopes: 'groups' })), ['app:ann.form.coachHint']);
        assert.deepEqual(audienceWhatIs(opts({ Scopes: 'club,sections,groups' })), ['app:ann.form.audienceHint']);
    });
    it('the new texts are in HR and EN', () => {
        for (const k of ['ann.forLabel', 'ann.youAsLabel', 'ann.seenValue', 'ann.seenMailed', 'ann.seenFailed', 'ann.clubCount', 'ann.fileOpening', 'ann.withdrawAsk',
            'ann.form.audienceAsk', 'ann.form.done', 'ann.form.people', 'ann.form.noneChosen', 'ann.form.groupMembers', 'ann.form.photosTitle', 'ann.form.photosCount',
            'ann.form.photosPick', 'ann.form.photosFull', 'ann.form.photoRemove', 'ann.form.photoRemoveSaid', 'ann.form.leaveNewTitle', 'ann.form.leaveNewBody',
            'ann.form.leaveEditTitle', 'ann.form.leaveEditBody', 'ann.form.leaveOk']) {
            assert.equal(typeof lookup(HR, k), 'string', `HR ${k}`);
            assert.equal(typeof lookup(EN, k), 'string', `EN ${k}`);
        }
    });
});

describe('the screens\' sources (task 56)', () => {
    const ann = code('screens/AnnouncementScreen/index.tsx');
    const list = code('screens/KlubAnnouncementsScreen/index.tsx');
    const form = code('screens/KlubAnnouncementFormScreen/index.tsx');
    it('Obavijest: "seen" ONCE per opening, a recipient\'s first open only (as before); the list of who read it only for CanSeeSeen', () => {
        assert.equal(ann.match(/svc\.seen\(/g)?.length, 1);
        assert.match(ann, /if \(!markedRef\.current && res\.data\.my\.IsRecipient === 1 && !res\.data\.my\.SeenAt\) \{\s*markedRef\.current = true;\s*const s = await svc\.seen\(announcementID\);/);
        assert.match(ann, /if \(res\.data\.my\.CanSeeSeen === 1\) await readSeenBy\(\);/);
        assert.match(ann, /useEffect\(\(\) => \{ void load\(\); \}, \[load, revision\]\);/);
    });
    it('Obavijest: the body follows Veličina (no inline size), Više by announcementMore, the withdraw a page asking (Odustani · Povuci obavijest)', () => {
        assert.doesNotMatch(ann, /fontSize|TouchableOpacity|\bSwitch\b/);
        assert.doesNotMatch(code('screens/AnnouncementScreen/styles.ts'), /fontSize: \d|height: \d|minHeight: \d/);
        assert.match(ann, /const more = data \? announcementMore\(data\) : \[\];/);
        assert.match(ann, /<BottomButton label=\{t\('ann\.withdraw'\)\} look="danger"[^\n]*testID="announcement-withdraw-ok"\s+beside=\{\{ label: t\('common\.cancel'\), look: 'secondary', onPress: back, testID: 'announcement-withdraw-no' \}\}/);
        // appAlert only reports (a file that cannot be shared or opened), it never asks.
        assert.deepEqual(ann.match(/appAlert\(.*\);/g), ["appAlert(t('ann.title'), t('ann.fileUnavailable'));", "appAlert(t('ann.title'), t('ann.fileFailed'));"]);
    });
    it('Obavijest keeps its testIDs; Tko je pročitao is the row that kept `announcement-seen-toggle`', () => {
        for (const id of ['"announcement-screen"', '"announcement-error"', '"announcement-title"', '"announcement-withdrawn"', '"announcement-corrected"', '"announcement-body"',
            '`announcement-file-${f.FileID}`', '"announcement-edits-toggle"', '`announcement-edit-${e.EditID}`', '"announcement-seen-card"', '"announcement-seen-counts"',
            '`announcement-seen-${p.RecipientID}`', '"announcement-correct"', '"announcement-withdraw"', '"announcement-withdraw-reason"', '"announcement-withdraw-ok"']) assert.ok(ann.includes(id), id);
        assert.match(ann, /<Row title=\{t\('ann\.seenTitle'\)\} value=\{seenValue\(data\.counts, t\)\}[^\n]*testID="announcement-seen-toggle"/);
    });
    it('Obavijesti kluba: the club bar, ＋ Nova obavijest the bottom button for CanWrite, the spinner only on the first load, a failure a retry row', () => {
        assert.match(list, /<KlubBar \/>/);
        assert.match(list, /bottom=\{answer\?\.canWrite \? <BottomButton label=\{`＋ \$\{t\('ann\.new'\)\}`\} onPress=\{onOpenAnnouncementForm\} testID="klub-announcements-new" \/> : undefined\}/);
        assert.match(list, /\{!data && !error \? <ActivityIndicator/);
        assert.match(list, /refreshing=\{refreshing\}/);
        assert.match(list, /svc\.clubList\(clubID, '', 100, 0\)/);
        assert.match(list, /testID="klub-announcements-error"/);
        assert.match(list, /testID=\{`klub-announcements-row-\$\{a\.AnnouncementID\}`\}/);
        assert.doesNotMatch(list, /ListRow|TouchableOpacity|dimmed/);
    });
    it('Nova obavijest: Naslov autofocused, Return to Tekst, Pošalji the bottom button; the same send (fields, uploadFiles, 120 s)', () => {
        assert.match(form, /autoFocus=\{!correcting\}/);
        assert.match(form, /useEffect\(\(\) => \{\s*if \(!correcting\) titleRef\.current\?\.focus\(\);/);
        assert.match(form, /onSubmitEditing=\{\(\) => bodyRef\.current\?\.focus\(\)\}/);
        assert.match(form, /const UPLOAD_TIMEOUT_MS = 120000;/);
        assert.match(form, /const fields = announcementFormFields\(title\.trim\(\), body, audienceOf\(aud\)\);/);
        assert.match(form, /api\.uploadFiles<AnnouncementSent>\(clubAnnouncementsSendPath\(clubID\), list as unknown as PickedFile\[\], 'files', fields, undefined, \{ timeoutMs: UPLOAD_TIMEOUT_MS \}\)/);
        assert.match(form, /svc\.correct\(announcementID \?\? 0, title\.trim\(\), body\)/);
        assert.match(form, /bottom=\{ready \? \(/);
        assert.match(form, /testID="klub-announcement-send"/);
        assert.doesNotMatch(form, /TouchableOpacity|\bSwitch\b|fontSize/);
        assert.doesNotMatch(code('screens/KlubAnnouncementFormScreen/styles.ts'), /fontSize: \d|height: \d|minHeight: \d/);
    });
    it('Nova obavijest: Kome a row → Kome? (Segment, chosen rows, switch rows, Uprava by MayBoard, the preview, Gotovo); Više › Slike, Važno; leaving asks', () => {
        assert.match(form, /<Row title=\{t\('ann\.form\.audience'\)\} value=\{komeValue\(opts, aud, preview, t\)\}[^\n]*testID="klub-announcement-audience"/);
        assert.match(form, /<Segment options=\{scopeOptions\}[^]*?testID="klub-announcement-scope"/);
        assert.match(form, /chosen=\{aud\.groupIDs\.includes\(g\.GroupID\)\}/);
        assert.match(form, /\{shownAudiences\(opts\)\.map\(\(k\) => \(/);
        assert.match(form, /toggle=\{\{ on: aud\.to\[k\]/);
        assert.match(form, /testID="klub-announcement-audience-done"/);
        assert.match(form, /testID="klub-announcement-photos-row"/);
        assert.match(form, /toggle=\{\{ on: aud\.important,[^\n]*testID="klub-announcement-important"/);
        assert.match(form, /if \(leaveAsks\(start, \{ title, body, photos: photos\.length \}\)\) setLeaving\(true\);/);
        assert.match(form, /<SwipeBackWrapper parent=\{null\} onBack=\{leave\}>/);
        assert.match(form, /testID="klub-announcement-leave-ask"/);
        for (const id of ['"klub-announcement-form"', '"klub-announcement-title"', '"klub-announcement-body"', '"klub-announcement-photos"', '`klub-announcement-section-${x.SectionID}`',
            '`klub-announcement-group-${g.GroupID}`', '`klub-announcement-${k}`', '"klub-announcement-preview"', '"klub-announcement-blocked"', '"klub-announcement-error"']) assert.ok(form.includes(id), id);
    });
    it('e2eTask19ui takes the Kome row before the coach\'s groups; App.tsx hands the form Što je ovo?', () => {
        const e2e = readFileSync(join(root, '..', '..', '..', 'api', 'bin', 'e2eTask19ui.sh'), 'utf8');
        assert.match(e2e, /\$\(w klub-announcement-audience 30000\),\$\(c klub-announcement-audience\),\$\(w "klub-announcement-group-\$G11" 30000\)/);
        assert.match(code('App.tsx'), /<KlubAnnouncementFormScreen[^/]*onOpenWhatIs=\{screenProps\.onOpenWhatIs\}\s+onOpenHelp=\{onOpenHelp\}/);
    });
});
