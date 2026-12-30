import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { ProfileEntity } from '../../services/profileService';
import type { SessionRow } from '../../services/sessionsService';
import { ROLE_KEY } from '../labels';
import {
    PROFILE_WHAT_IS, accountNumber, afterSave, afterSignOut, avatarOf, badNotice, clubFacts, deviceLine, deviceName, devicesRow, devicesSplit,
    editsOff, goodNotice, languageWord, nameBody, oldFormBody, passwordProblem, phoneBody, phoneKeptShown, phoneValue, photoOff, photoRows,
    photoValue, profileAnswer, profileBack, profileFacts, profileInitial, profileName, saveProblem, signOutOthersShown,
} from '../profileView';

/**
 * Task 64 (docs/LAYOUT-ONE-HAND.md §2 "Profil, Obavijesti, Pomoć", §7.1 found 2, 3, 5, 6, 8, Appendix A.36 items 322–329): Profil as
 * utils/profileView.ts works it out, held against THE OLD SCREEN (screens/ProfileScreen before task 64, its rules copied below):
 * WHAT SPREMI SENDS = THE OLD FORM'S BODY (3 000 random answers on each page), the old checks in their order, the photo's choices
 * as the old sheet's, the devices as the old card, Jezik in words, the notice in its tone; THE PHONE STILL CANNOT BE REMOVED (the
 * API's own procedure, read below) and the page says so; and the sources: the blocks only, every question on the page, the testIDs.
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
const en = trOf(EN);
const LANGS = { 5: { nativeLabel: 'Hrvatski' }, 1: { nativeLabel: 'English' } };

const profile = (over: Partial<ProfileEntity> = {}): ProfileEntity => ({
    UserID: 12, Email: 'ana@example.com', Phone: '+385911234567', Name: 'Ana', Surname: 'Horvat', ProfilePicture: null, FirstDate: '2026-11-01',
    ThemeID: 0, LangID: 5, LangISO: 'hr', Activity: 1, Role: 2, ...over,
});
const session = (SessionID: number, IsCurrent = 0, over: Partial<SessionRow> = {}): SessionRow => ({
    SessionID, IssuedAt: '2026-12-03T10:00:00Z', ExpiresAt: '2027-01-02T10:00:00Z', AppName: 'naterenu', AppVersion: '0.0.1', DeviceInfo: '', IsCurrent, ...over,
});

/** A small deterministic random (the same answers every run). */
function rng(seed: number) {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}
const WORDS = ['', ' ', 'Ana', ' Ana ', 'Marko-Ivan', 'Horvat', '  ', 'Đurđa', '+385911234567', ' 091 123 4567 ', '0', 'x'];

/** The old screen's handleSave(name, surname, phone), word for word: the check, then the body it sent. */
function oldSave(name: string, surname: string, phone: string): { error: string } | { body: Record<string, unknown> } {
    if (!name.trim()) return { error: 'app:profile.nameRequired' };
    return { body: { Name: name.trim(), Surname: surname.trim(), Phone: phone.trim() || undefined } };
}
const newSave = (body: ReturnType<typeof nameBody>): { error: string } | { body: Record<string, unknown> } => {
    const p = saveProblem(body);
    return p ? { error: p } : { body: { ...body } };
};

describe('Profil: what Spremi sends (A 328)', () => {
    it('Ime i prezime: THE OLD FORM\'S BODY for the same answers, the phone as it was prefilled (3 000 random)', () => {
        const r = rng(64);
        const pick = () => WORDS[Math.floor(r() * WORDS.length)];
        for (let i = 0; i < 3000; i++) {
            const p = r() < 0.1 ? null : profile({ Phone: r() < 0.3 ? null : pick() });
            const name = pick(); const surname = pick();
            assert.deepEqual(newSave(nameBody(p, name, surname)), oldSave(name, surname, p?.Phone ?? ''), `${name}|${surname}|${String(p?.Phone)}`);
        }
    });

    it('Telefon: THE OLD FORM\'S BODY for the same answer, the name and surname as they were prefilled (3 000 random)', () => {
        const r = rng(65);
        const pick = () => WORDS[Math.floor(r() * WORDS.length)];
        for (let i = 0; i < 3000; i++) {
            const p = r() < 0.1 ? null : profile({ Name: pick(), Surname: pick() });
            const phone = pick();
            assert.deepEqual(newSave(phoneBody(p, phone)), oldSave(p?.Name ?? '', p?.Surname ?? '', phone), `${phone}|${String(p?.Name)}`);
        }
    });

    it('an empty phone is still "unchanged": the API\'s procedure keeps the stored number for NULL and \'\' (so it cannot be removed)', () => {
        assert.equal(oldFormBody('Ana', 'Horvat', '   ').Phone, undefined);
        const proc = readFileSync(join(root, '..', '..', '..', 'api', 'mysql', 'proc', 'Users', 'UserUpdateProfile.sql'), 'utf8');
        assert.match(proc, /`Phone`\s*= IF\(_Phone IS NOT NULL AND _Phone != '', _Phone, `Phone`\)/,
            'the day the API can clear a phone, send what it takes for an empty one, and change this test and ORDERTODO.md');
        // The page says so while the field is empty and there is a number.
        assert.equal(phoneKeptShown(profile(), ''), true);
        assert.equal(phoneKeptShown(profile(), '  '), true);
        assert.equal(phoneKeptShown(profile(), '+38591'), false);
        assert.equal(phoneKeptShown(profile({ Phone: null }), ''), false);
        assert.equal(tr('app:profile.phoneKept', { phone: '+385911234567' }), 'Prazno polje ne briše broj: +385911234567 ostaje upisan.');
    });

    it('Promijeni lozinku: the old checks in the old order (the strength is the API\'s)', () => {
        const old = (c: string, n: string, a: string) => (!c || !n ? 'app:profile.passwordEmpty' : n !== a ? 'app:profile.passwordMismatch' : null);
        for (const c of ['', 'stara']) for (const n of ['', 'nova1', 'nova2']) for (const a of ['', 'nova1', 'nova2']) assert.equal(passwordProblem(c, n, a), old(c, n, a));
        assert.equal(tr('app:profile.passwordEmpty'), 'Ispunite obje lozinke.');
        assert.equal(tr('app:profile.passwordMismatch'), 'Nove lozinke se ne podudaraju.');
    });
});

describe('Profil: the page (A 322–327)', () => {
    it('the answer: the name and the children, as the old hero; the initial; the photo', () => {
        assert.equal(profileName(profile(), null), 'Ana Horvat');
        assert.equal(profileName(null, { name: 'Ana H.' }), 'Ana H.');
        assert.equal(profileInitial('', 'zed@example.com'), 'Z');
        assert.equal(profileInitial('', null), '?');
        assert.deepEqual(profileAnswer('Ana Horvat', 2, tr), { value: 'Ana Horvat', line: 'Djeca: 2' });
        assert.deepEqual(profileAnswer('', 0, tr), { value: '—', line: 'Još niste povezani ni s jednim djetetom' });
        assert.equal(avatarOf(profile({ ProfilePicture: '/api/v1/x' }), { avatar: 'y' }), '/api/v1/x');
        assert.equal(avatarOf(profile(), { avatar: 'y' }), 'y');
    });

    it('FIXED: Jezik in words, as Postavke › Jezik names it (it said "hr")', () => {
        assert.equal(languageWord(profile(), LANGS), 'Hrvatski');
        assert.equal(languageWord(profile({ LangID: 1, LangISO: 'en' }), LANGS), 'English');
        assert.equal(languageWord(profile({ LangID: 9, LangISO: 'de' }), LANGS), 'de');
        assert.equal(languageWord(null, LANGS), '—');
        // The names are Postavke's own (stores/useUserSettingsStore.ts LANG_MAP).
        const store = code('stores/useUserSettingsStore.ts');
        assert.match(store, /5: \{ code: 'HR', label: 'Croatian',\s+nativeLabel: 'Hrvatski'\s+\}/);
        assert.match(store, /1: \{ code: 'EN', label: 'English',\s+nativeLabel: 'English'\s+\}/);
    });

    it('the facts in the old cards\' order: E-pošta, Član od, Broj računa, Jezik (Telefon is its row\'s value)', () => {
        const f = profileFacts(profile(), null, '1. studenoga 2026.', 'Hrvatski', tr);
        assert.deepEqual(f.map((x) => [x[0], x[1]]), [['E-pošta', 'ana@example.com'], ['Član od', '1. studenoga 2026.'], ['Broj računa', '#12'], ['Jezik', 'Hrvatski']]);
        assert.deepEqual(f.map((x) => x[3]), ['profile-fact-email', 'profile-fact-since', 'profile-fact-account', 'profile-fact-language']);
        assert.equal(profileFacts(null, { email: 's@e.hr', id: 4 }, '—', '—', tr)[0][1], 's@e.hr', 'offline: the session\'s e-mail');
        assert.equal(accountNumber(null, { id: 4 }), '#4');
        assert.equal(accountNumber(null, null), '—');
        assert.equal(phoneValue(profile(), tr), '+385911234567');
        assert.equal(phoneValue(profile({ Phone: null }), tr), 'Nije upisan');
    });

    it('Moje uloge u klubovima: a fact per club with my roles in the API\'s order, as the old rows', () => {
        const f = clubFacts([{ ClubID: 3, ShortName: 'NK Primjer', roles: ['coach', 'treasurer'] }], ROLE_KEY, tr);
        assert.deepEqual(f, [['NK Primjer', 'Trener · Blagajnik', null, 'profile-club-3']]);
    });

    it('who may change what, as before: the edits and the photo off offline and before the profile is read; the password off offline', () => {
        assert.equal(editsOff(false, profile()), false);
        assert.equal(editsOff(true, profile()), true);
        assert.equal(editsOff(false, null), true);
        assert.equal(photoOff(false, profile(), false), false);
        assert.equal(photoOff(true, profile(), false), true);
        assert.equal(photoOff(false, null, false), true);
        assert.equal(photoOff(false, profile(), true), true);
        const src = code('screens/ProfileScreen/index.tsx');
        assert.match(src, /<Row title=\{t\('profile\.changePassword'\)\} disabled=\{isOffline\}/);
        assert.match(src, /\{isOffline \? <Text style=\{styles\.line\} testID="profile-offline">\{t\('profile\.offlineHint'\)\}<\/Text> : null\}/);
    });

    it('FIXED (§7.1 found 8): the photo\'s choices are a page of rows, Ukloni only with a photo, and Odustani is always there', () => {
        assert.deepEqual(photoRows(false), ['take', 'choose']);
        assert.deepEqual(photoRows(true), ['take', 'choose', 'remove']);
        assert.equal(photoValue(true, tr), 'Promijenite fotografiju');
        assert.equal(photoValue(false, tr), 'Dodajte fotografiju');
    });

    it('FIXED: the notice in its tone (every message was green)', () => {
        assert.deepEqual(goodNotice('Profil je spremljen.'), { text: 'Profil je spremljen.', tone: 'good' });
        assert.deepEqual(badNotice('Profil nije moguće spremiti.'), { text: 'Profil nije moguće spremiti.', tone: 'bad' });
    });
});

describe('Profil: Prijavljeni uređaji (A 326)', () => {
    it('a device\'s name and line as the old card', () => {
        assert.equal(deviceName(session(1, 0, { DeviceInfo: 'iPhone 15' }), tr), 'iPhone 15');
        // Either console (task 75: admin and klub are two builds, both AppName 'srv'): "Konzola", not "Administratorska konzola".
        assert.equal(deviceName(session(1, 0, { AppName: 'srv' }), tr), 'Konzola');
        assert.equal(deviceName(session(1, 0, { AppName: 'web' }), tr), 'Web stranica');
        assert.equal(deviceName(session(1, 0), tr), 'Mobitel');
        assert.equal(deviceLine(session(1, 1), () => 'x', tr), 'Ovaj uređaj');
        assert.equal(deviceLine(session(1, 0), () => '3. prosinca 2026.', tr), 'Prijavljen 3. prosinca 2026.');
    });

    it('this device a fact (no ✕ before either), the others rows; Odjavi sve ostale uređaje with two or more, as before', () => {
        const s = [session(1, 0), session(2, 1), session(3, 0)];
        assert.deepEqual(devicesSplit(s).mine.map((x) => x.SessionID), [2]);
        assert.deepEqual(devicesSplit(s).others.map((x) => x.SessionID), [1, 3]);
        assert.equal(signOutOthersShown([session(2, 1)]), false);
        assert.equal(signOutOthersShown(s), true);
    });

    it('the Više row: none offline (as before), the count when read, FIXED a retry after a failed read (the section hid)', () => {
        assert.deepEqual(devicesRow(true, [session(1, 1)], false), { kind: 'none' });
        assert.deepEqual(devicesRow(false, [session(1, 1), session(2)], false), { kind: 'list', n: 2 });
        assert.deepEqual(devicesRow(false, null, true), { kind: 'failed' });
        assert.deepEqual(devicesRow(false, null, false), { kind: 'loading' });
        assert.equal(tr('app:profile.devicesRow', { n: 2 }), 'Prijavljeni uređaji (2)');
    });

    it('the levels: Back one at a time; a save back to Profil; a sign-out back to the devices\' page', () => {
        assert.equal(profileBack([]), 'close');
        assert.deepEqual(profileBack([{ kind: 'photo' }, { kind: 'photoRemove' }]), [{ kind: 'photo' }]);
        assert.deepEqual(afterSave(), []);
        assert.deepEqual(afterSignOut([{ kind: 'devices' }, { kind: 'device', id: 3 }]), [{ kind: 'devices' }]);
        assert.deepEqual(afterSignOut([{ kind: 'devices' }, { kind: 'others' }]), [{ kind: 'devices' }]);
    });

    it('the new words in HR and EN; Što je ovo? holds the e-mail\'s hint', () => {
        for (const k of ['title', 'nameRow', 'phoneNone', 'phoneKept', 'photoRemoveAsk', 'photoRemoveAskBody', 'devicesRow', 'devicesFailed', 'emailFixed']) {
            assert.equal(typeof lookup(HR, `profile.${k}`), 'string', `HR profile.${k}`);
            assert.equal(typeof lookup(EN, `profile.${k}`), 'string', `EN profile.${k}`);
        }
        assert.deepEqual([...PROFILE_WHAT_IS], ['app:profile.emailFixed']);
        assert.equal(en('app:profile.title'), 'Profile');
        for (const gone of ['edit', 'titleEdit', 'editSectionPersonal', 'sectionContact', 'sectionAccount', 'titleChangePassword']) {
            assert.equal(lookup(HR, `profile.${gone}`), undefined, gone);
        }
    });
});

describe('Profil: the screen\'s source', () => {
    const src = code('screens/ProfileScreen/index.tsx');
    const styles = code('screens/ProfileScreen/styles.ts');

    it('the blocks only: no ListRow, TouchableOpacity, system sheet (appAlert), Uredi pill, literal size', () => {
        for (const gone of ['ListRow', 'ListIconButton', 'TouchableOpacity', 'appAlert', "id: 'edit'", "kind: 'save'", 'okText', 'KeyboardAvoidingView', 'RefreshControl']) {
            assert.ok(!src.includes(gone), gone);
        }
        assert.doesNotMatch(styles, /height: \d|minHeight: \d|width: \d|fontSize: \d/);
        for (const b of ['<Page', '<PageAnswer', '<Tile', '<Facts', '<Row', '<MoreGroup', '<BottomButton', '<Ask', '<WhatIsRow']) assert.ok(src.includes(b), b);
    });

    it('every question on the page: Ukloni fotografiju, Odjavi, Odjavi sve ostale uređaje (each with Odustani)', () => {
        for (const id of ['profile-photo-remove-ask', 'profile-device-ask', 'profile-others-ask']) assert.match(src, new RegExp(`testID="${id}"`));
        // Each call made once, from its question's own button.
        for (const call of ['removeAvatar(', 'revokeSession(', 'revokeOthers(', 'updatePassword(currentPassword, newPassword)', 'updateProfile(body)']) {
            assert.equal(src.split(call).length - 1, 1, call);
        }
        assert.match(src, /onPress: \(\) => \{ void dropAvatar\(\); \}, testID: 'profile-photo-remove-ok'/);
        assert.match(src, /onPress: \(\) => \{ void signOut\(id\); \}, testID: 'profile-device-ok'/);
        assert.match(src, /onPress: \(\) => \{ void signOut\('others'\); \}, testID: 'profile-others-ok'/);
    });

    it('the pages send the bodies above; the notice and a failure in their tone', () => {
        assert.match(src, /void save\(nameBody\(profile, name, surname\)\);/);
        assert.match(src, /void save\(phoneBody\(profile, phone\)\);/);
        assert.match(src, /toneColors\(colors, n\.tone\)\.text/);
        for (const id of ['profile-screen', 'profile-answer', 'profile-photo', 'profile-notice', 'profile-facts', 'profile-name-row', 'profile-phone-row',
            'profile-password-row', 'profile-devices-row', 'profile-what-is', 'profile-name-save', 'profile-phone-save', 'profile-password-save',
            'profile-devices-others', 'profile-photo-cancel', 'profile-phone-kept']) {
            assert.ok(src.includes(`"${id}"`) || src.includes(`'${id}'`), id);
        }
    });

    it('App.tsx hands it Što je ovo?', () => {
        assert.match(code('App.tsx'), /<ProfileScreen onClose=\{popScreen\} onOpenWhatIs=\{screenProps\.onOpenWhatIs\} onOpenHelp=\{onOpenHelp\} \/>/);
    });
});
