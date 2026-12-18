/**
 * Postavke in weAndMe's order (task 39, utils/settingsView.ts; weAndMe's utils/__tests__/settingsView.test.ts, its task 38):
 * the account card on top, the sections from Profil to O aplikaciji, every row the old screen had in exactly one place
 * (Postavke or the About page) for a guardian, a player, a coach and a board member, online, offline and without push;
 * the rows each state hides; the card's name, e-mail, club and roles, clubs played for and children; the About and
 * Novosti rows; the new texts in HR and EN. Also the screens' sources: they draw this order, the Version row and the
 * updates block are on the About page, and NOVOSTI and the About page have their own addresses.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import i18next from 'i18next';

import type { ClubStatus, MyClub } from '@library/services/clubsService';
import type { MyMembership } from '@library/services/membersService';
import type { MyChild } from '@library/services/personsService';
import type { Release } from '@library/utils/changelogView';

import EN from '../../../assets/i18n/app/EN.json';
import HR from '../../../assets/i18n/app/HR.json';
import { parsePath, pathFor } from '../../navigation/webRoutes';
import {
    ABOUT_SECTIONS, aboutRowView, accountCardView, afterDeletionRequest, afterSwitchSave, afterWithdraw, CONTACT_EMAIL, clearDataBody,
    DELETE_STEPS, DELETE_WHAT_IS, DELETE_WHAT_KEYS, deletePage, deleteWordOk, inSentence, LEGAL_PATHS, languageChoices, offlineLine, openRequestOf,
    permissionLines, SETTINGS_SECTIONS, SETTINGS_WHAT_IS_ARTICLE, settingsBack, settingsPush, settingsSections, SIZE_WORD_KEYS, sizeChoices,
    sizeValue, THEME_PARTS, themeOptions, toThemeStep, unsentTaps, versionValue, whatsNewHint, YOUR_DATA_KEYS,
    type AboutRow, type SettingsContext, type SettingsLevel, type SettingsRow,
} from '../settingsView';
import { pendingCount, type OutboxSheet, type OutboxSheets } from '../attendanceOutbox';

// As the app's i18n/i18n.ts: no escaping, v4 JSON; the app's own namespace.
const i18n = i18next.createInstance();
i18n.init({
    lng: 'en', fallbackLng: false, ns: ['app'], defaultNS: 'app',
    resources: { en: { app: EN }, hr: { app: HR } },
    interpolation: { escapeValue: false }, compatibilityJSON: 'v4', initAsync: false,
});
const tOf = (lng: string) => {
    const fixed = i18n.getFixedT(lng, 'app');
    return (key: string, vars?: Record<string, unknown>) => String(fixed(key, vars));
};
const t = tOf('en');

const APP = join(__dirname, '..', '..');
const read = (...p: string[]) => readFileSync(join(APP, ...p), 'utf8');

// ── the people ────────────────────────────────────────────────────────────────

const club = (ClubID: number, ShortName: string, Roles: string, Status: ClubStatus = 'active'): MyClub => ({
    ClubID, ShortName, LegalName: `${ShortName} (udruga)`, Slug: `klub-${ClubID}`, City: 'Zagreb', Status, HasLogo: 0, Roles, IsActive: 0,
});
const child = (Name: string, Level: MyChild['Level']): Pick<MyChild, 'Name' | 'Level'> => ({ Name, Level });
const membership = (ClubName: string, Level: MyMembership['Level'], HasLeft = 0): Pick<MyMembership, 'ClubName' | 'Level' | 'HasLeft'> =>
    ({ ClubName, Level, HasLeft });

interface Persona {
    user: { name: string; email: string };
    clubs: { clubs: MyClub[]; activeClubID: number | null };
    children: Pick<MyChild, 'Name' | 'Level'>[];
    memberships: Pick<MyMembership, 'ClubName' | 'Level' | 'HasLeft'>[];
}

/** The demo seed's people, as the stores hold them (GET /clubs, GET /persons/mine, GET /members/mine). */
const PEOPLE: Record<'guardian' | 'player' | 'coach' | 'board', Persona> = {
    // A mother: two children she is the parent of, their memberships (Level full), no club role.
    guardian: {
        user: { name: 'Ana Horvat', email: 'mama.horvat@naterenu.test' },
        clubs: { clubs: [], activeClubID: null },
        children: [child('Luka', 'full'), child('Ema', 'full')],
        memberships: [membership('NK Primjer', 'full'), membership('NK Primjer', 'full')],
    },
    // An adult player: his own member record, no club role (a player is not a role).
    player: {
        user: { name: 'Marko Kovač', email: 'marko@naterenu.test' },
        clubs: { clubs: [], activeClubID: null },
        children: [],
        memberships: [membership('NK Primjer', 'own'), membership('KK Mladost', 'own', 1)],
    },
    // A coach: one club, the server's active club not chosen yet.
    coach: {
        user: { name: 'Ivan Trener', email: 'trener@naterenu.test' },
        clubs: { clubs: [club(1, 'NK Primjer', 'coach')], activeClubID: null },
        children: [],
        memberships: [],
    },
    // A board member: the president and the treasurer of the active club, the secretary of another one, a closed old one.
    board: {
        user: { name: 'Petra Predsjednica', email: 'predsjednica@naterenu.test' },
        clubs: { clubs: [club(1, 'NK Primjer', 'president,treasurer'), club(2, 'KK Mladost', 'secretary', 'setup'), club(3, 'Stari klub', 'president', 'closed')], activeClubID: 1 },
        children: [child('Nina', 'full'), child('Toni', 'helper')],
        memberships: [],
    },
};
const card = (p: Persona) => accountCardView(p.user, p.clubs, p.children, p.memberships);

// ── the old screen ────────────────────────────────────────────────────────────

/**
 * What Postavke had before task 39, top to bottom (screens/SettingsScreen/index.tsx as task 37 left it): How to; Prikaz
 * (theme, text size); Obavijesti (push, sounds: only where the build does push); Obavijesti klubova (only when a club's
 * announcements reach me: the component decides); Dopuštenja; Jezik; Izvanmrežni način; Privatnost (privacy policy, terms,
 * Vaši podaci -- with "Pošalji mi moje podatke" inside it, greyed offline); Račun (clear data, delete account: not offline,
 * Version → NOVOSTI, the updates block); Odjava. `version` stands for the Version row and the NOVOSTI sheet it opened.
 */
const BEFORE = [
    'howTo', 'theme', 'textSize', 'pushNotifications', 'alertSounds', 'clubAnnouncements', 'permissions', 'language',
    'offlineMode', 'privacyPolicy', 'terms', 'yourData', 'exportData', 'clearData', 'deleteAccount', 'version', 'updates',
    'logout',
] as const;

/** What the old screen showed (or offered: the export was greyed) in a state. */
const shownBefore = (c: SettingsContext): string[] => BEFORE.filter((r) => {
    if (r === 'pushNotifications' || r === 'alertSounds') return c.push;
    if (r === 'deleteAccount' || r === 'exportData') return !c.offline;
    return true;
});

const STATES: Record<string, SettingsContext> = {
    'a phone with push, online': { offline: false, push: true },
    'the web app (no push)': { offline: false, push: false },
    'offline mode': { offline: true, push: true },
};

const settingsRows = (c: SettingsContext): string[] => settingsSections(c).flatMap((s) => s.rows);
const aboutRows: string[] = ABOUT_SECTIONS.flatMap((s) => s.rows);
const ALL: SettingsContext = { offline: false, push: true };

describe('the order', () => {
    it('Profil first (right under the account card), O aplikaciji last', () => {
        assert.deepEqual(settingsSections(ALL).map((s) => s.section), [
            'profile', 'help', 'language', 'display', 'alerts', 'clubAlerts', 'permissions', 'offline', 'privacy', 'account', 'logout', 'about',
        ]);
        assert.equal(settingsRows(ALL)[0], 'profile');
        assert.deepEqual(SETTINGS_SECTIONS.at(-1)?.rows, ['about', 'whatsNew']);
        assert.equal(settingsRows(ALL).at(-1), 'whatsNew');
    });

    it('PLAN §2.3\'s list: the profile, language, theme, text size, alerts, privacy and consents, export, delete account, in that order', () => {
        const rows = settingsRows(ALL);
        const at = (r: SettingsRow) => rows.indexOf(r);
        const plan: SettingsRow[] = ['profile', 'language', 'theme', 'textSize', 'pushNotifications', 'clubAnnouncements', 'yourData', 'consents', 'exportData', 'deleteAccount', 'logout'];
        for (let i = 1; i < plan.length; i++) assert.ok(at(plan[i - 1]) < at(plan[i]), `${plan[i - 1]} before ${plan[i]}`);
    });

    it('the old section titles, so the help articles\' paths still lead there; each title in both languages', () => {
        const title = (s: string) => SETTINGS_SECTIONS.find((x) => x.section === s)?.title;
        assert.equal(title('offline'), 'settings.offlineSection');      // "Postavke › Izvanmrežni način"
        assert.equal(title('privacy'), 'settings.sectionPrivacy');      // "Postavke › Privatnost › Pošalji mi moje podatke"
        assert.equal(title('account'), 'settings.account');             // "Postavke › Račun › Obriši račun"
        assert.equal(title('alerts'), 'settings.notifications');
        assert.equal(title('about'), 'settings.sectionAbout');
        for (const s of [...SETTINGS_SECTIONS, ...ABOUT_SECTIONS]) {
            if (!s.title) continue;
            for (const lng of ['hr', 'en']) assert.ok(i18n.exists(s.title, { lng, ns: 'app' }), `${lng} ${s.title}`);
        }
        // The help article names the new place of the export.
        const help = readFileSync(join(APP, '..', 'assets', 'i18n', 'help', 'HR.json'), 'utf8');
        assert.match(help, /Postavke › Privatnost › Pošalji mi moje podatke/);
        assert.doesNotMatch(help, /Vaši podaci › Pošalji mi moje podatke/);
    });

    it('since task 65 every row is a Row (a card of its own): no section draws a card; Obavijesti klubova draws its own title', () => {
        for (const s of SETTINGS_SECTIONS) assert.ok(!('bare' in s), s.section);
        assert.deepEqual(SETTINGS_SECTIONS.filter((s) => s.title === null).map((s) => s.section), ['profile', 'help', 'clubAlerts', 'logout']);
    });

    it('the About page: the version and the updates block, then privacy, terms and the DPA, then contact', () => {
        assert.deepEqual(ABOUT_SECTIONS.map((s) => s.rows), [['version', 'updates'], ['privacyPolicy', 'terms', 'dpa'], ['contact']]);
    });
});

describe('every setting stays: each old row in exactly one place, for a guardian, a player, a coach and a board member', () => {
    const everywhere = [...SETTINGS_SECTIONS.flatMap((s) => s.rows), ...aboutRows] as string[];

    it('no row is in two places, and the new ones are only Profil, Privole, About, Novosti, the DPA and contact', () => {
        assert.equal(new Set(everywhere).size, everywhere.length);
        assert.deepEqual(everywhere.filter((r) => !(BEFORE as readonly string[]).includes(r)).sort(),
            ['about', 'consents', 'contact', 'dpa', 'profile', 'whatsNew']);
    });

    for (const [who, person] of Object.entries(PEOPLE)) {
        for (const [state, c] of Object.entries(STATES)) {
            it(`${who}, ${state}`, () => {
                // The rows do not depend on who it is (the card does, below): what the API allows is the API's.
                const here = [...settingsRows(c), ...aboutRows];
                for (const key of shownBefore(c)) {
                    const n = here.filter((r) => r === key).length;
                    assert.equal(n, 1, `${who}: ${key} is in ${n} places`);
                }
                assert.equal(new Set(here).size, here.length, 'nothing doubled');
                assert.ok(card(person).title.length > 0);
            });
        }
    }

    it('the version, the updates block, the privacy policy and the terms moved to About; the rest stayed in Postavke', () => {
        assert.deepEqual(aboutRows.filter((r) => (BEFORE as readonly string[]).includes(r)), ['version', 'updates', 'privacyPolicy', 'terms']);
        assert.deepEqual(SETTINGS_SECTIONS.find((s) => s.section === 'privacy')?.rows, ['yourData', 'consents', 'exportData']);
    });
});

describe('which rows show', () => {
    it('everything, online with push', () => {
        assert.deepEqual(settingsRows(ALL).sort(), SETTINGS_SECTIONS.flatMap((s) => s.rows).sort());
    });

    it('offline: no Delete account and no export (each files a request with the server); Clear data stays', () => {
        const rows = settingsRows({ offline: true, push: true });
        assert.ok(!rows.includes('deleteAccount'));
        assert.ok(!rows.includes('exportData'));
        assert.deepEqual(settingsSections({ offline: true, push: true }).find((s) => s.section === 'account')?.rows, ['clearData']);
        assert.deepEqual(settingsSections({ offline: true, push: true }).find((s) => s.section === 'privacy')?.rows, ['yourData', 'consents']);
    });

    it('no push in this build (the web app, the coding build): no Obavijesti card; Obavijesti klubova stays (its e-mail switch)', () => {
        const sections = settingsSections({ offline: false, push: false }).map((s) => s.section);
        assert.ok(!sections.includes('alerts'));
        assert.ok(sections.includes('clubAlerts'));
    });
});

describe('the account card', () => {
    it('the name, the e-mail under it, the initial', () => {
        const v = accountCardView({ name: 'Ana Horvat', email: 'ana@example.com' }, { clubs: [], activeClubID: null }, [], []);
        assert.equal(v.title, 'Ana Horvat');
        assert.equal(v.subtitle, 'ana@example.com');
        assert.equal(v.initial, 'A');
    });

    it('no name: the e-mail is the title, once; not loaded yet: a dash and a question mark; a capital initial', () => {
        const none = { clubs: [], activeClubID: null };
        assert.deepEqual([accountCardView({ name: '  ', email: 'ivo@example.com' }, none, [], []).title, accountCardView({ name: '', email: 'ivo@example.com' }, none, [], []).subtitle],
            ['ivo@example.com', null]);
        const empty = accountCardView(null, none, [], []);
        assert.deepEqual([empty.title, empty.subtitle, empty.initial], ['—', null, '?']);
        assert.equal(accountCardView({ name: 'šime', email: '' }, none, [], []).initial, 'Š');
    });

    it('a guardian: the children, no club line', () => {
        const v = card(PEOPLE.guardian);
        assert.deepEqual(v.children, ['Luka', 'Ema']);
        assert.deepEqual(v.helping, []);
        assert.equal(v.club, null);
        assert.equal(v.otherClubs, 0);
        assert.deepEqual(v.memberOf, [], 'a child\'s membership is not my own');
    });

    it('a player: the club played for (not one left), no role, no children', () => {
        const v = card(PEOPLE.player);
        assert.deepEqual(v.memberOf, ['NK Primjer']);
        assert.equal(v.club, null);
        assert.deepEqual(v.children, []);
    });

    it('a coach with one club and no active club chosen: that club, with the role', () => {
        const v = card(PEOPLE.coach);
        assert.deepEqual(v.club, { name: 'NK Primjer', roles: ['coach'], status: 'active' });
        assert.equal(v.otherClubs, 0);
    });

    it('a board member: the server\'s active club with both roles, one more club with a role (not the closed one), and her children', () => {
        const v = card(PEOPLE.board);
        assert.deepEqual(v.club, { name: 'NK Primjer', roles: ['president', 'treasurer'], status: 'active' });
        assert.equal(v.otherClubs, 1);
        assert.deepEqual(v.children, ['Nina']);
        assert.deepEqual(v.helping, ['Toni']);
    });

    it('several clubs with a role and none active on the server: no club named, the count of the others', () => {
        const v = accountCardView(PEOPLE.board.user, { clubs: PEOPLE.board.clubs.clubs, activeClubID: null }, [], []);
        assert.equal(v.club, null);
        assert.equal(v.otherClubs, 2);
    });

    it('a club not active yet says so (its status comes along); a club played for twice is named once', () => {
        const v = accountCardView(PEOPLE.board.user, { clubs: PEOPLE.board.clubs.clubs, activeClubID: 2 }, [], [membership('NK Primjer', 'own'), membership('NK Primjer', 'own')]);
        assert.deepEqual(v.club, { name: 'KK Mladost', roles: ['secretary'], status: 'setup' });
        assert.deepEqual(v.memberOf, ['NK Primjer']);
    });

    it('the card reads the stores the app keeps (no request) and opens Profil', () => {
        const src = read('screens', 'SettingsScreen', 'AccountCard.tsx');
        assert.match(src, /accountCardView\(user, \{ clubs, activeClubID \}, children, memberships\)/);
        assert.match(src, /onPress=\{onOpenProfile\}/);
        assert.doesNotMatch(src, /Service\(/, 'nothing is asked for to draw it');
        // A zustand selector must not build a new array or object (app/CLAUDE.md, Gotchas).
        for (const m of src.matchAll(/use\w+Store\(\(s\) => ([^)]*)\)/g)) assert.match(m[1], /^s\.\w+$/, m[0]);
    });
});

describe('About and Novosti', () => {
    it('the version, " · 1a2b3c4d" while an update runs, a dash before it is known', () => {
        assert.equal(versionValue('0.0.1', ''), '0.0.1');
        assert.equal(versionValue('0.0.1', ' · 1a2b3c4d'), '0.0.1 · 1a2b3c4d');
        assert.equal(versionValue(null, ' · 1a2b3c4d'), '—');
    });

    it('Postavke\' About row: the version, and "Ispravak je spreman." while a fix waits for a restart', () => {
        assert.deepEqual(aboutRowView(t, '0.0.1', '', false), { value: '0.0.1', hint: null });
        assert.deepEqual(aboutRowView(tOf('hr'), '0.0.1', ' · 1a2b3c4d', true), { value: '0.0.1 · 1a2b3c4d', hint: 'Ispravak je spreman.' });
    });

    it('Novosti: the newest entry, an update titled as in NOVOSTI', () => {
        const list: Release<unknown>[] = [
            { version: '0.0.1', update: 1, date: '2026-11-20', changes: { hr: ['x'], en: ['x'] } },
            { version: '0.0.1', date: '2026-11-13', changes: { hr: ['y'], en: ['y'] } },
        ];
        assert.equal(whatsNewHint(tOf('hr'), list), 'v0.0.1, ažuriranje 1 · 2026-11-20');
        assert.equal(whatsNewHint(t, list), 'v0.0.1 update 1 · 2026-11-20');
        assert.equal(whatsNewHint(t, list.slice(1)), 'v0.0.1 · 2026-11-13');
        assert.equal(whatsNewHint(t, [{ version: '0.0.2', date: '', changes: [] }]), 'v0.0.2');
        assert.equal(whatsNewHint(t, []), null);
    });

    it('the contact is the address the site\'s legal pages give; the legal rows are the site\'s pages', () => {
        assert.match(read('..', 'naTerenuWeb', 'src', 'site.ts'), new RegExp(`CONTACT_EMAIL = '${CONTACT_EMAIL.replace('.', '\\.')}'`));
        const router = read('..', 'naTerenuWeb', 'src', 'router.tsx');
        for (const path of Object.values(LEGAL_PATHS)) assert.match(router, new RegExp(`path: '${path}'`), path);
    });
});

describe('the screens draw this order', () => {
    const settings = read('screens', 'SettingsScreen', 'index.tsx');
    const about = read('screens', 'AboutScreen', 'index.tsx');
    const app = read('App.tsx');

    it('Postavke: the account card first, then settingsSections, a case per row, and no Version row, updates or legal links of its own', () => {
        assert.ok(settings.indexOf('<AccountCard') > 0);
        assert.ok(settings.indexOf('<AccountCard') < settings.indexOf('sections.map('));
        assert.match(settings, /settingsSections\(\{ offline: isOffline, push: hasPush \}\)/);
        for (const r of SETTINGS_SECTIONS.flatMap((s) => s.rows)) assert.match(settings, new RegExp(`case '${r}':`), r);
        assert.doesNotMatch(settings, /<UpdatesRow/);
        assert.doesNotMatch(settings, /settings\.versionLabel/);
        assert.doesNotMatch(settings, /settings\.privacyPolicy|settings\.termsOfService/);
        assert.doesNotMatch(settings, /'changelog'/, 'NOVOSTI is its own screen');
        assert.doesNotMatch(settings, /pushAvailable\(\) \?/, 'which rows show is settingsView\'s');
    });

    it('the export: its own row, asked first (on the page since task 65); Vaši podaci keeps its texts and Pišite nam; the delete page still offers it', () => {
        assert.match(settings, /case 'exportData':[\s\S]*?onPress=\{\(\) => push\(\{ kind: 'exportAsk' \}\)\}/);
        assert.match(settings, /question=\{t\('settings\.exportTitle'\)\} body=\{t\('settings\.exportBody'\)\}/);
        const yourData = settings.slice(settings.indexOf('const yourDataLevel'), settings.indexOf('const offlineAskLevel'));
        assert.doesNotMatch(yourData, /settings\.exportButton/);
        assert.match(yourData, /settings\.yourDataWrite/);
        assert.match(settings.slice(settings.indexOf('const deleteLevel')), /settings\.deleteExportFirst/);
    });

    it('About: ABOUT_SECTIONS, a case per row, the Version row (→ NOVOSTI) and the updates block, the foot note', () => {
        assert.match(about, /ABOUT_SECTIONS\.map\(/);
        for (const r of ABOUT_SECTIONS.flatMap((s) => s.rows) as AboutRow[]) assert.match(about, new RegExp(`case '${r}':`), r);
        assert.match(about, /settings\.versionLabel[\s\S]*onPress=\{onOpenWhatsNew\}|onPress=\{onOpenWhatsNew\}[\s\S]*settings\.versionLabel/);
        assert.match(about, /<UpdatesRow \/>/);
        assert.match(about, /settings\.privacyPolicy/);
        assert.match(about, /settings\.termsOfService/);
        assert.match(about, /settings\.dpa/);
        assert.match(about, /t\('settings\.version', \{ version: appVersion \}\)/);
    });

    it('App.tsx pushes About and NOVOSTI from Postavke, and Profil and Privole from its rows', () => {
        assert.match(app, /onOpenAbout=\{\(\) => pushScreen\(\{ screen: 'about' \}\)\}/);
        assert.match(app, /onOpenWhatsNew=\{\(\) => pushScreen\(\{ screen: 'whatsnew' \}\)\}/);
        assert.match(app, /onOpenProfile=\{\(\) => pushScreen\(\{ screen: 'profile' \}\)\}/);
        assert.match(app, /onOpenConsents=\{\(\) => pushScreen\(\{ screen: 'consents' \}\)\}/);
        assert.match(app, /case 'about':\s*return <AboutScreen/);
        assert.match(app, /case 'whatsnew':\s*return <WhatsNewScreen/);
    });

    it('the web app: About and NOVOSTI have their own addresses under /postavke', () => {
        assert.deepEqual(parsePath('/postavke/o-aplikaciji')?.stack, [{ screen: 'about' }]);
        assert.deepEqual(parsePath('/postavke/novosti')?.stack, [{ screen: 'whatsnew' }]);
        assert.equal(pathFor({ tab: 'you', stack: [{ screen: 'settings' }, { screen: 'about' }] }), '/postavke/o-aplikaciji');
        assert.equal(pathFor({ tab: 'you', stack: [{ screen: 'settings' }, { screen: 'about' }, { screen: 'whatsnew' }] }), '/postavke/novosti');
        assert.equal(pathFor({ tab: 'you', stack: [{ screen: 'settings' }] }), '/postavke');
    });
});

describe('the texts, in HR and EN', () => {
    const NEW = [
        'sectionAbout', 'aboutRow', 'aboutTitle', 'whatsNewRow', 'sectionLegal', 'sectionContact', 'dpa',
        'cardOpensProfile', 'cardClub', 'cardOtherClubs', 'cardMemberOf', 'cardChildren', 'cardHelping', 'exportConfirm', 'exportRowHint',
    ] as const;
    const hr = HR.settings as Record<string, unknown>;
    const en = EN.settings as Record<string, unknown>;

    it('each new text is in both, not empty, and Croatian where it is a sentence', () => {
        for (const k of NEW) {
            for (const [lng, file] of [['hr', hr], ['en', en]] as const) {
                assert.equal(typeof file[k], 'string', `${lng} settings.${k}`);
                assert.ok(String(file[k]).trim() !== '', `${lng} settings.${k} empty`);
            }
        }
        for (const k of ['aboutRow', 'whatsNewRow', 'dpa', 'cardOpensProfile', 'cardOtherClubs', 'exportRowHint'] as const) {
            assert.notEqual(hr[k], en[k], `settings.${k} is the English text in HR`);
        }
    });

    it('the app\'s name as it is; a screen title as the rebuilt pages write theirs (task 65: Postavke, O aplikaciji, Novosti, Dopuštenja, as task 64\'s Profil and Obavijesti); the DPA named as the site names it', () => {
        assert.match(String(hr.aboutRow), /Na Terenu/);
        assert.match(String(en.aboutRow), /Na Terenu/);
        assert.deepEqual([hr.title, hr.aboutTitle, hr.changelogTitle, hr.permissionsTitle], ['Postavke', 'O aplikaciji', 'Novosti', 'Dopuštenja']);
        assert.deepEqual([en.title, en.aboutTitle, en.changelogTitle, en.permissionsTitle], ['Settings', 'About', 'What\'s new', 'Permissions']);
        for (const file of [hr, en]) assert.notEqual(file.aboutTitle, String(file.aboutTitle).toLocaleUpperCase());
        const site = (lng: string) => JSON.parse(read('..', 'naTerenuWeb', 'src', 'locales', `${lng}.json`)).web.footer.dpa;
        assert.equal(hr.dpa, site('hr'));
        assert.equal(en.dpa, site('en'));
    });
});

describe('Prikaz: Tema a Segment, Veličina a Row → Koliko veliko? (task 46 = weAndMe\'s 51; docs/LAYOUT-ONE-HAND.md §7.2)', () => {
    const settings = read('screens', 'SettingsScreen', 'index.tsx');
    const size = read('screens', 'SizeScreen', 'index.tsx');
    const app = read('App.tsx');
    const ALL = settingsSections({ offline: false, push: true });

    it('the row stays where it was (the display section, after Tema), in exactly one place, online and offline, with push or not', () => {
        const display = SETTINGS_SECTIONS.find((x) => x.section === 'display');
        assert.equal(display?.title, 'settings.sectionDisplay');
        assert.deepEqual(display?.rows, ['theme', 'textSize']);
        for (const c of [ALL, settingsSections({ offline: true, push: true }), settingsSections({ offline: false, push: false })]) {
            assert.equal(c.flatMap((x) => x.rows).filter((r) => r === 'textSize').length, 1);
            assert.equal(c.flatMap((x) => x.rows).filter((r) => r === 'theme').length, 1);
        }
    });

    it('the steps\' words: Manja · Srednja · Veća (Small · Medium · Large); anything but 0, 1, 2 is Srednja', () => {
        assert.deepEqual(SIZE_WORD_KEYS, { 0: 'settings.textSmall', 1: 'settings.textNormal', 2: 'settings.textLarge' });
        assert.deepEqual([0, 1, 2, undefined, 3, '2'].map((v) => sizeValue(t, v)), ['Small', 'Medium', 'Large', 'Medium', 'Medium', 'Medium']);
        const hr = tOf('hr');
        assert.deepEqual([0, 1, 2].map((v) => sizeValue(hr, v)), ['Manja', 'Srednja', 'Veća']);
        assert.deepEqual(sizeChoices(t, 2), [
            { step: 0, label: 'Small', chosen: false }, { step: 1, label: 'Medium', chosen: false }, { step: 2, label: 'Large', chosen: true },
        ]);
        assert.deepEqual(sizeChoices(t, undefined).map((c) => c.chosen), [false, true, false], 'nothing stored: Srednja');
        assert.equal(HR.settings.textSize, 'Veličina');
        assert.equal(EN.settings.textSize, 'Size');
        assert.equal(HR.settings.sizeQuestion, 'Koliko veliko?');
        assert.equal(EN.settings.sizeQuestion, 'How big?');
        for (const f of [HR, EN]) assert.ok(f.settings.sizeNote.trim().length > 40);
    });

    it('Tema: three parts in today\'s order, Sustav · Svijetlo · Tamno, the stored ThemeID chosen (anything else is Sustav)', () => {
        assert.deepEqual(THEME_PARTS, [[0, 'settings.themeSystem'], [2, 'settings.themeLight'], [1, 'settings.themeDark']]);
        assert.deepEqual(themeOptions(tOf('hr')).map(([id, w]) => `${id} ${w}`), [`0 ${HR.settings.themeSystem}`, `2 ${HR.settings.themeLight}`, `1 ${HR.settings.themeDark}`]);
        assert.deepEqual([0, 1, 2, undefined, 7].map(toThemeStep), [0, 1, 2, 0, 0]);
    });

    it('the screen: Tema a Segment that saves as before, Veličina a Row opening Koliko veliko?; no three buttons left', () => {
        assert.match(settings, /case 'theme':[^]*?<Segment\s+options=\{themeOptions\(t\)\}\s+value=\{toThemeStep\(settings\.ThemeID\)\}\s+onChange=\{\(id\) => update\('ThemeID', id\)\}/);
        assert.match(settings, /case 'textSize':[^]*?<Row title=\{t\('settings\.textSize'\)\} value=\{sizeValue\(t, settings\.FontSizeID\)\} onPress=\{onOpenSize\} testID="settings-size" \/>/);
        assert.doesNotMatch(settings, /saveFontSize|segmentButton|settings\.textSmall/);
        assert.match(app, /onOpenSize=\{\(\) => pushScreen\(\{ screen: 'size' \}\)\}/);
        assert.match(app, /case 'size':\s+return <SizeScreen onClose=\{popScreen\} \/>;/);
    });

    it('Koliko veliko?: three Choices; a tap does what the buttons did (the step at once, then saved on the account)', () => {
        assert.match(size, /sizeChoices\(t, fontSizeID\)\.map\(/);
        assert.match(size, /<Choice key=\{c\.step\} label=\{c\.label\} chosen=\{c\.chosen\} onPress=\{\(\) => choose\(c\.step\)\}/);
        assert.match(size, /const choose = \(step: SizeStep\) => \{\s+setSingleSetting\('FontSizeID', step\);\s+void saveFontSize\(step\);\s+\};/);
        assert.match(size, /t\('settings\.sizeQuestion'\)/);
        assert.match(size, /t\('settings\.sizeNote'\)/);
        // A sign-out puts Srednja back (§6, 27): the store's reset is the defaults, FontSizeID 1.
        const store = read('stores', 'useUserSettingsStore.ts');
        assert.match(store, /FontSizeID: 1,/);
        assert.match(store, /clearSettings/);
    });
});

// ── Task 65: Postavke, O aplikaciji, Novosti, Obriši račun for one hand ───────────────────────────────────────────────────

/** The source without its comments (a comment may name what went). */
const code = (...p: string[]) => read(...p).replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const hrT = tOf('hr');

const sheetOf = (marks: number, allPresent: boolean, failed: string | null = null): OutboxSheet => ({
    key: `k${marks}${allPresent ? 'a' : ''}${failed ? 'f' : ''}`, eventID: 1, date: '2026-12-09', title: 'Trening', startLocal: '17:00',
    allPresentAt: allPresent ? '2026-12-09 17:05:00' : null,
    marks: Array.from({ length: marks }, (_, i) => ({ MemberID: i + 1, Status: 1, at: 0 }) as unknown as OutboxSheet['marks'][number]),
    failed, lastTryAt: 0,
});

describe('task 65: the levels over Postavke, and what Back does', () => {
    it('a page or a question goes on top; Back goes one level down, and from Postavke itself it closes', () => {
        const l1 = settingsPush([], { kind: 'delete' });
        const l2 = settingsPush(l1, { kind: 'deleteReason' });
        assert.deepEqual(l2, [{ kind: 'delete' }, { kind: 'deleteReason' }]);
        assert.deepEqual(settingsBack(l2), [{ kind: 'delete' }]);
        assert.deepEqual(settingsBack([{ kind: 'language' }]), []);
        assert.equal(settingsBack([]), 'close');
    });

    it('Obriši račun: three steps, then its question; after the request its first page (the open request), after withdrawing Postavke', () => {
        assert.deepEqual([...DELETE_STEPS], ['delete', 'deleteReason', 'deleteWord']);
        assert.deepEqual(afterDeletionRequest(), [{ kind: 'delete' }]);
        assert.deepEqual(afterWithdraw(), []);
    });

    it('which page Obriši račun opens on: the open request, our admin\'s text, else the steps (also before the state is read)', () => {
        assert.equal(deletePage({ RequestID: 1 }, 0), 'pending');
        assert.equal(deletePage({ RequestID: 1 }, 115613), 'pending', 'an open request first, as the sheet');
        assert.equal(deletePage(null, 115613), 'blocked');
        assert.equal(deletePage(null, 0), 'steps');
        const reqs = [{ RequestID: 3, Status: 3 }, { RequestID: 4, Status: '0' }, { RequestID: 5, Status: 0 }];
        assert.equal(openRequestOf(reqs)?.RequestID, 4, 'the first with Status 0, a string too');
        assert.equal(openRequestOf([{ Status: 1 }, { Status: 2 }]), null);
    });

    it('the open request\'s dates inside its sentence: "2026." loses its dot to the sentence\'s ("2026.." until task 65)', () => {
        assert.equal(inSentence('9. prosinca 2026.'), '9. prosinca 2026');
        assert.equal(inSentence('December 9, 2026'), 'December 9, 2026');
        assert.equal(inSentence('—'), '—');
        const body = hrT('settings.deletePendingBody', { requested: inSentence('9. prosinca 2026.'), due: inSentence('8. siječnja 2027.') });
        assert.equal(body, 'Zatražili ste 9. prosinca 2026. Račun će biti obrisan do 8. siječnja 2027. Predomislili ste se? Povucite zahtjev ispod.');
        assert.match(code('screens', 'SettingsScreen', 'index.tsx'), /requested: inSentence\(formatDate\(openRequest\?\.RequestedAt\)\), due: inSentence\(formatDate\(openRequest\?\.DueAt\)\)/);
    });

    it('OBRIŠI typed: any case, spaces around it; DELETE in English; never without its letters', () => {
        for (const ok of ['OBRIŠI', 'obriši', '  Obriši ']) assert.ok(deleteWordOk(ok, HR.settings.deleteWord), ok);
        for (const no of ['OBRISI', 'OBRIŠ', '', 'DELETE']) assert.ok(!deleteWordOk(no, HR.settings.deleteWord), no);
        assert.ok(deleteWordOk('delete', EN.settings.deleteWord));
    });
});

describe('task 65: Obriši podatke aplikacije says the unsent attendance, as the sign-out question counts it', () => {
    const sheets: OutboxSheets = { a: sheetOf(2, true), b: sheetOf(0, false), c: sheetOf(1, false, 'Odbijeno.') };

    it('the count is App.tsx\'s unsentAttendance: pendingCount of every sheet, a refused one too', () => {
        const appCount = Object.values(sheets).reduce((n, x) => n + pendingCount(x), 0);
        assert.equal(unsentTaps(sheets), appCount);
        assert.equal(unsentTaps(sheets), 4);
        assert.equal(unsentTaps({}), 0);
        const app = read('App.tsx');
        assert.match(app, /const unsentAttendance = useAttendanceOutboxStore\(\(s\) => Object\.values\(s\.sheets\)\.reduce\(\(n, x\) => n \+ pendingCount\(x\), 0\)\);/);
        assert.match(code('screens', 'SettingsScreen', 'index.tsx'), /const unsent = useAttendanceOutboxStore\(\(s\) => unsentTaps\(s\.sheets\)\);/);
    });

    it('the question: today\'s words, and with taps waiting the line the sign-out question has, in the clearing\'s words', () => {
        assert.equal(clearDataBody(hrT, 0), HR.settings.clearDataMsg);
        assert.equal(clearDataBody(hrT, 3), `${HR.settings.clearDataMsg}\n\nNa ovom uređaju čeka neposlana evidencija dolazaka (3): brisanjem se gubi.`);
        assert.match(clearDataBody(t, 1), /Attendance not yet sent is waiting on this device \(1\): clearing the data loses it\.$/);
        // The sign-out's line and this one say the same thing.
        assert.equal(HR.attendance.logoutUnsent.replace('odjavom', 'brisanjem'), HR.settings.clearDataUnsent);
        // Clearing does clear the outbox, as a sign-out does.
        assert.match(read('utils', 'clearAllAppData.ts'), /useAttendanceOutboxStore\.getState\(\)\.clear\(\)/);
    });
});

describe('task 65: the switches, offline mode, Dopuštenja, Jezik, Vaši podaci', () => {
    it('a switch that did not save goes back to what the account keeps', () => {
        assert.equal(afterSwitchSave(true, 0, 1), 0);
        assert.equal(afterSwitchSave(false, 0, 1), 1);
    });

    it('Izvanmrežni način\'s second line: off what it does; on since when and its warning (the red notice until task 65)', () => {
        assert.equal(offlineLine(hrT, false, null), HR.settings.offlineHint);
        assert.equal(offlineLine(hrT, true, '9. pro 14:05'), `Uključeno od 9. pro 14:05\n${HR.settings.offlineWarning}`);
        assert.equal(offlineLine(hrT, true, null), HR.settings.offlineWarning);
    });

    it('Dopuštenja: each state in words; the web says "Ne koristi se" for both and has no button (it did nothing there)', () => {
        const words = (c: Parameters<typeof permissionLines>[0]) => permissionLines(c).lines.map((l) => hrT(l.state));
        assert.deepEqual(words({ web: true, push: false, notifications: null }), ['Ne koristi se', 'Ne koristi se']);
        assert.equal(permissionLines({ web: true, push: false, notifications: null }).phoneSettings, false);
        assert.deepEqual(words({ web: false, push: false, notifications: null }), ['Ne koristi se', 'Pita se pri korištenju']);
        assert.deepEqual(words({ web: false, push: true, notifications: 'granted' }), ['Dopušteno', 'Pita se pri korištenju']);
        assert.deepEqual(words({ web: false, push: true, notifications: 'denied' }), ['Isključeno', 'Pita se pri korištenju']);
        assert.deepEqual(words({ web: false, push: true, notifications: 'undetermined' }), ['Još nije pitano', 'Pita se pri korištenju']);
        assert.deepEqual(words({ web: false, push: true, notifications: null }), ['Još nije pitano', 'Pita se pri korištenju']);
        assert.equal(permissionLines({ web: false, push: false, notifications: null }).phoneSettings, true);
        assert.deepEqual(permissionLines({ web: false, push: true, notifications: null }).lines.map((l) => [hrT(l.label), hrT(l.hint)]),
            [[HR.settings.permNotifications, HR.settings.permNotificationsHint], [HR.settings.permCamera, HR.settings.permCameraHint]]);
    });

    it('Jezik: Hrvatski · English in the store\'s order, the chosen one marked, the code as the second line', () => {
        const store = read('stores', 'useUserSettingsStore.ts');
        assert.match(store, /export const LANG_ORDER: number\[\] = \[5, 1\];/);
        const names = { 5: { code: 'HR', nativeLabel: 'Hrvatski' }, 1: { code: 'EN', nativeLabel: 'English' } };
        assert.deepEqual(languageChoices([5, 1], names, 1), [
            { langID: 5, label: 'Hrvatski', line: 'HR', chosen: false }, { langID: 1, label: 'English', line: 'EN', chosen: true },
        ]);
    });

    it('Vaši podaci: the five texts in order, each in both languages; the correction names Profil\'s rows since task 64', () => {
        for (const k of YOUR_DATA_KEYS) for (const f of [HR, EN]) {
            assert.ok(String((f.settings as Record<string, unknown>)[`${k}Title`]).trim(), `${k}Title`);
            assert.ok(String((f.settings as Record<string, unknown>)[`${k}Body`]).trim(), `${k}Body`);
        }
        assert.match(HR.settings.yourDataCorrectBody, /Profil › Ime i prezime i Profil › Telefon/);
        assert.doesNotMatch(HR.settings.yourDataCorrectBody + EN.settings.yourDataCorrectBody, /Uredi|Edit/);
        assert.match(EN.settings.yourDataCorrectBody, new RegExp(`Profile › ${EN.profile.nameRow} and Profile › ${EN.profile.phone}`));
    });
});

describe('task 65: the screens\' sources', () => {
    const src = code('screens', 'SettingsScreen', 'index.tsx');
    const styles = code('screens', 'SettingsScreen', 'styles.ts');
    const card = code('screens', 'SettingsScreen', 'AccountCard.tsx');
    const prefs = code('components', 'ClubAnnouncementPrefs', 'index.tsx');
    const about = code('screens', 'AboutScreen', 'index.tsx');
    const updates = code('screens', 'AboutScreen', 'UpdatesRow.tsx');
    const whatsNew = code('screens', 'AboutScreen', 'WhatsNewScreen.tsx');
    const app = code('App.tsx');

    it('the blocks only: no TouchableOpacity, system Switch, HelpLink or literal size; the account card a Tile', () => {
        for (const f of [src, card, prefs, about, updates, whatsNew]) {
            for (const gone of ['TouchableOpacity', '<Switch', '<HelpLink', '<ScrollView', 'fontSize: 1']) assert.ok(!f.includes(gone), gone);
        }
        assert.doesNotMatch(styles, /height: \d|minHeight: \d|width: \d|fontSize: \d/);
        for (const b of ['<Page', '<Row', '<Ask', '<BottomButton', '<Choice', '<Facts', '<PageAnswer', '<Segment', '<WhatIsRow']) assert.ok(src.includes(b), b);
        assert.match(card, /<Tile\s+label=\{t\('menu\.profile'\)\}\s+value=\{view\.title\}\s+context=\{view\.subtitle\}\s+picture=\{picture\}\s+onPress=\{onOpenProfile\}/);
        assert.match(card, /testID="settings-account-card"/);
        assert.match(card, /testID=\{`settings-account-\$\{f\.key\}`\}/);
    });

    it('every question on the page, with Odustani: offline on, the export (twice: Privatnost and Obriši račun), clear data, the request, the withdrawal', () => {
        for (const id of ['settings-offline-ask', 'settings-export-ask', 'settings-clear-ask', 'settings-delete-ask', 'settings-withdraw-ask']) {
            assert.match(src, new RegExp(`testID="${id}"`), id);
            assert.match(src, new RegExp(`testID: '${id.replace(/-ask$/, '-no')}'`), `${id}: Odustani`);
        }
        assert.match(src, /case 'exportData':[^]*?push\(\{ kind: 'exportAsk' \}\)/);
        assert.match(src, /testID="settings-delete-export"/);
        assert.match(src, /<Row title=\{t\('settings\.exportButton'\)\} line=\{t\('settings\.deleteExportFirst'\)\} wrap onPress=\{\(\) => push\(\{ kind: 'exportAsk' \}\)\}/);
        // Each call made once, from its question's own button; appAlert only reports (Šaljemo, Zahtjev povučen).
        for (const call of ['emailMyData()', 'requestDeletion(deleteReason)', 'withdrawDeletion()', 'clearAllAppData({ keepAuth: true })']) {
            assert.equal(src.split(call).length - 1, 1, call);
        }
        assert.match(src, /onPress: \(\) => \{ void sendMyData\(\); \}, testID: 'settings-export-ok'/);
        assert.match(src, /onPress: \(\) => \{ void submitDeletion\(\); \}, testID: 'settings-delete-ok'/);
        assert.match(src, /onPress: \(\) => \{ void submitWithdraw\(\); \}, testID: 'settings-withdraw-ok'/);
        assert.match(src, /onPress: \(\) => \{ void clearAllAppData\(\{ keepAuth: true \}\); \}, testID: 'settings-clear-ok'/);
        assert.match(src, /onPress: \(\) => \{ setOffline\(true\); back\(\); \}, testID: 'settings-offline-ok'/);
        assert.deepEqual([...src.matchAll(/appAlert\(t\('([\w.]+)'\)/g)].map((m) => m[1]), ['settings.exportSentTitle', 'settings.deleteWithdrawnTitle']);
        // Off at once.
        assert.match(src, /const toggleOffline = \(on: boolean\) => \{\s+if \(!on\) \{\s+setOffline\(false\);\s+return;\s+\}\s+push\(\{ kind: 'offlineAsk' \}\);/);
    });

    it('Obriši račun: one question per screen, the word gate on the third, the question in today\'s words; what is sent is today\'s request', () => {
        assert.match(src, /testID="settings-delete-next"/);
        assert.match(src, /push\(\{ kind: 'deleteWord' \}\)\} testID="settings-delete-reason-next"/);
        assert.match(src, /disabled=\{!wordOk\} onPress=\{\(\) => push\(\{ kind: 'deleteAsk' \}\)\}/);
        assert.match(src, /question=\{t\('settings\.deleteConfirmTitle'\)\} body=\{t\('settings\.deleteConfirmMsg'\)\}/);
        assert.match(src, /maxLength=\{500\}/);
        assert.match(read('services', 'accountService.ts'), /post<DeletionRequest>\('\/api\/v1\/user\/deletion-request', reason\.trim\(\) \? \{ Reason: reason\.trim\(\) \} : \{\}\)/);
        assert.match(src, /page === 'pending'[^]*?testID="settings-delete-withdraw"/);
        assert.match(src, /testID="settings-delete-blocked">\{t\('settings\.deleteBlockedStaff'\)\}/);
        for (const k of DELETE_WHAT_KEYS) assert.ok(src.includes('DELETE_WHAT_KEYS.map') && typeof k === 'string');
        assert.deepEqual([...DELETE_WHAT_IS], ['app:settings.deleteStaySignedIn']);
    });

    it('Odjava a danger row, its question still App.tsx\'s DialogScreen with the unsent attendance', () => {
        assert.match(src, /case 'logout':\s+return <Row title=\{t\('settings\.logout'\)\} danger onPress=\{onLogout\} testID="settings-logout" \/>;/);
        assert.match(app, /onLogout=\{\(\) => setShowLogoutQuestion\(true\)\}/);
        assert.match(app, /<DialogScreen\s+title=\{t\('logout\.title'\)\}[^]*?attendance\.logoutUnsent/);
    });

    it('the switch rows: push and sounds saved with today\'s four fields, put back and said when the save fails; the club switches too', () => {
        assert.match(src, /toggle=\{\{ on: settings\.PushNotifications === 1, busy: switchBusy === 'PushNotifications'/);
        assert.match(src, /toggle=\{\{ on: settings\.AlertSounds === 1, busy: switchBusy === 'AlertSounds'/);
        assert.match(src, /setSingleSetting\(key, afterSwitchSave\(res\.success, wanted, before\)\);\s+if \(!res\.success\) setSwitchError\(res\.error \?\? t\('settings\.saveFailed'\)\);/);
        assert.match(src, /testID="settings-alerts-error"/);
        assert.match(src, /toggle=\{\{ on: isOffline, onChange: toggleOffline \}\}/);
        assert.match(prefs, /toggle=\{\{ on: p\.PushOn === 1,/);
        assert.match(prefs, /toggle=\{\{ on: p\.EmailOn === 1,/);
        assert.match(prefs, /disabled=\{p\.HasEmail !== 1\}/);
        assert.match(prefs, /else \{ setPrefs\(before\); setError\(r\.error \?\? t\('ann\.saveFailed'\)\); \}/);
        assert.match(prefs, /testID="settings-announcements-failed"/, 'a failed load says so');
        assert.match(prefs, /if \(!prefs \|\| prefs\.length === 0\) return null;/, 'still nothing when no club reaches me');
        assert.match(prefs, /<Text style=\{styles\.line\}>\{t\('ann\.prefs\.note'\)\}<\/Text>/);
    });

    it('the testIDs: kept, and the missing ones added', () => {
        for (const id of [
            'settings-profile', 'settings-help', 'settings-language', 'settings-theme', 'settings-size', 'settings-push',
            'settings-sounds', 'settings-permissions', 'settings-offline', 'settings-your-data', 'settings-consents', 'settings-export',
            'settings-clear-data', 'settings-delete-account', 'settings-logout', 'settings-about', 'settings-whatsnew', 'settings-what-is',
        ]) assert.ok(src.includes(`"${id}"`), id);
        assert.match(src, /testID=\{`settings-section-\$\{section\}`\}/);
        for (const id of ['settings-version', 'settings-update-running', 'about-contact', 'about-screen']) assert.ok(about.includes(`"${id}"`), id);
        assert.match(about, /testID=\{`about-\$\{key\}`\}/);
        for (const id of ['settings-update-check', 'settings-update-restart']) assert.ok(updates.includes(`"${id}"`), id);
        assert.match(whatsNew, /testID=\{`changelog-\$\{releaseKey\(entry\)\}`\}/);
        for (const id of ['settings-ann-push-', 'settings-ann-email-', 'settings-announcements']) assert.ok(prefs.includes(id), id);
    });

    it('the asking pages\' bars name their section (a long row title was cut there); Vaši podaci\' five texts as cards to read', () => {
        assert.match(src, /<Ask header=\{\{ title: t\('settings\.sectionPrivacy'\), back:[^]*?testID="settings-export-ask"/);
        assert.match(src, /<Ask header=\{\{ title: t\('settings\.account'\), back:[^]*?testID="settings-clear-ask"/);
        assert.match(src, /YOUR_DATA_KEYS\.map\(\(k\) => \(\s+<View key=\{k\} style=\{styles\.entry\} testID=\{`settings-your-data-\$\{k\}`\}>/);
    });

    it('Postavke\' Što je ovo? holds the offline card\'s Kako; App.tsx hands it AppContent\'s onOpenWhatIs', () => {
        assert.equal(SETTINGS_WHAT_IS_ARTICLE, 'offline');
        assert.match(app, /<SettingsScreen[^]*?onOpenWhatIs=\{screenProps\.onOpenWhatIs\}/);
    });

    it('O aplikaciji: rows, Ponovno pokreni za ažuriranje the bottom button while a fix waits, greyed with today\'s words while held', () => {
        assert.match(about, /bottom=\{restartWaiting \? <UpdatesRestart \/> : null\}/);
        assert.match(updates, /<BottomButton\s+label=\{t\('settings\.updates\.restart'\)\}\s+onPress=\{\(\) => \{ void restart\(\); \}\}\s+disabled=\{waits\}\s+reason=\{holdText\(t, hold\)\}/);
        assert.match(updates, /return ready && shown !== 'checking' && shown !== 'downloading';/);
        assert.match(updates, /if \(!updatesOn\) return false;/, 'nothing where updates are off (the web, Metro)');
        for (const k of ['privacyPolicy', 'terms', 'dpa']) assert.match(about, new RegExp(`case '${k}':\\s+return link\\('${k}'`), k);
        assert.match(about, /<Row title=\{label\} external/);
        assert.match(about, /title=\{t\('settings\.yourDataWrite'\)\} line=\{CONTACT_EMAIL\} external/);
    });

    it('Novosti: a list to read, "Ova verzija" in words (no pill)', () => {
        assert.match(whatsNew, /\{isCurrent \? <Text style=\{styles\.entryCurrentWord\}>\{t\('settings\.changelogCurrent'\)\}<\/Text> : null\}/);
        assert.doesNotMatch(whatsNew, /pill|<Pressable|<Row|TouchableOpacity/);
    });
});

describe('task 65: the help article and the new texts', () => {
    const help = (l: 'HR' | 'EN') => JSON.parse(read('..', 'assets', 'i18n', 'help', `${l}.json`)).articles.deleteAccount as { steps: string[] };

    it('"Obrišite svoj račun": the path stays, the one old step became the steps as built, with the app\'s labels', () => {
        const hr = help('HR').steps;
        assert.ok(hr.includes('Otvorite Postavke › Račun › Obriši račun.'));
        assert.ok(!hr.includes('Po želji navedite razlog, upišite OBRIŠI i dodirnite Zatraži brisanje računa.'));
        const all = hr.join(' ');
        for (const label of [HR.settings.deleteRequest, HR.settings.deleteConfirm, HR.settings.deleteConfirmTitle, HR.settings.deleteWithdraw, HR.settings.deleteWord]) {
            assert.ok(all.includes(label), label);
        }
        assert.match(all, /Dalje/);
        const en = help('EN').steps;
        assert.equal(en.length, hr.length);
        assert.ok(en.includes('Open Settings › Account › Delete account.'));
        for (const label of [EN.settings.deleteRequest, EN.settings.deleteConfirm, EN.settings.deleteConfirmTitle, EN.settings.deleteWithdraw, EN.settings.deleteWord]) {
            assert.ok(en.join(' ').includes(label), label);
        }
    });

    it('each new text in both languages, not empty, Croatian in HR', () => {
        for (const k of ['clearDataUnsent', 'saveFailed', 'deleteWhatQuestion', 'deleteWithdrawAsk', 'deleteWithdrawAskBody'] as const) {
            assert.ok(HR.settings[k].trim() && EN.settings[k].trim(), k);
            assert.notEqual(HR.settings[k], EN.settings[k], k);
        }
        assert.ok(HR.ann.prefs.failed.trim() && EN.ann.prefs.failed.trim());
        const levels: SettingsLevel['kind'][] = ['language', 'permissions', 'yourData', 'offlineAsk', 'exportAsk', 'clearAsk', 'delete', 'deleteReason', 'deleteWord', 'deleteAsk', 'withdrawAsk'];
        const src = read('screens', 'SettingsScreen', 'index.tsx');
        for (const k of levels) assert.match(src, new RegExp(`case '${k}': return \\w+Level;`), k);
    });
});
