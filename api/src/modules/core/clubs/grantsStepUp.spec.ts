import 'reflect-metadata';
import { describe, expect, it, jest } from '@jest/globals';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';

// The real S3Service pulls in the AWS SDK (ESM-only uuid), which jest cannot load; the controllers are imported only for
// their decorators.
jest.mock('../../../common/s3/s3.service', () => ({ S3Service: class { } }));
// ... and expo-server-sdk is ESM too (the notify services' PushService).
jest.mock('../../../common/push/push.service', () => ({ PushService: class { } }));

import { REQUIRE_REAUTH_KEY, type RequireReauthOptions } from '../../../common/auth/reauth/reauth.guard';
import { ClubsController } from './clubs.controller';
import { ClubsAdminController } from './clubsAdmin.controller';
import { ClubsOnboardingAdminController } from './clubsOnboardingAdmin.controller';
import { ROLE_GRANT_ACTION, STEP_UP_ROLES, givesStepUpRole, namesSafeguardingContact } from './presidentStepUp';

/**
 * THE PASSWORD BEFORE GRANTS OF MONEY OR SENSITIVE DATA (task 32; the owner, 2026-11-19: "same thing ask for pass").
 *
 * Every write of OUR ADMIN's club console (clubsAdmin, clubsOnboardingAdmin) is in one of two lists below: behind the
 * step-up, or left without it and why. A new write there fails this spec until it is put in one. The board's role routes
 * (clubs.controller) are held the same way. What the step-up is: common/auth/reauth (POST /user/reauth -> X-Reauth-Proof,
 * or `Password` in the body; 46901 / 46902 / 46903).
 */

type Ctl = { prototype: object; name: string };
const reauthOf = (ctl: Ctl, method: string): RequireReauthOptions | undefined => {
    const handler = Object.getOwnPropertyDescriptor(ctl.prototype, method)?.value as object | undefined;
    if (!handler) throw new Error(`${ctl.name}.${method} does not exist`);
    return Reflect.getMetadata(REQUIRE_REAUTH_KEY, handler) as RequireReauthOptions | undefined;
};
/** Every handler of a controller that writes (POST / PUT / PATCH / DELETE), by method name. */
const writesOf = (ctl: Ctl): string[] => Object.getOwnPropertyNames(ctl.prototype).filter((m) => {
    if (m === 'constructor') return false;
    const handler = Object.getOwnPropertyDescriptor(ctl.prototype, m)?.value as object | undefined;
    if (typeof handler !== 'function' || Reflect.getMetadata(PATH_METADATA, handler) === undefined) return false;
    const verb = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod;
    return verb !== RequestMethod.GET && verb !== RequestMethod.HEAD && verb !== RequestMethod.OPTIONS;
});

/** Behind the step-up ALWAYS: `when` omitted. */
const ALWAYS: Array<{ ctl: Ctl; method: string; action: string; why: string }> = [
    { ctl: ClubsAdminController, method: 'create', action: 'club.create', why: 'a club and its first president, without a request: an approval' },
    { ctl: ClubsAdminController, method: 'status', action: 'club.status', why: 'active = the club sends to parents; paused / closed freeze or end it' },
    { ctl: ClubsAdminController, method: 'plan', action: 'club.plan', why: 'what the club pays for (weAndMe\'s plan grant)' },
    { ctl: ClubsOnboardingAdminController, method: 'approve', action: 'club-request.approve', why: 'lets the club in and gives the asker a board role' },
];

/** Behind the step-up for SOME bodies (`when`): the role, or a contact named. */
const SOMETIMES: Array<{ ctl: Ctl; method: string; action: string; yes: Array<Record<string, unknown>>; no: Array<Record<string, unknown>> }> = [
    {
        ctl: ClubsAdminController, method: 'roleInvite', action: ROLE_GRANT_ACTION,
        yes: [{ Role: 'president' }, { Role: 'treasurer' }, { Role: ' Secretary ' }, {}, { Role: ['coach'] }],
        no: [{ Role: 'coach', GroupIDs: [1] }, { Role: 'team_manager', GroupIDs: [1] }],
    },
    {
        ctl: ClubsController, method: 'roleInvite', action: ROLE_GRANT_ACTION,
        yes: [{ Role: 'president' }, { Role: 'treasurer' }, { Role: 'secretary' }, { Role: 'TREASURER' }, {}, { Role: 3 }],
        no: [{ Role: 'coach', GroupIDs: [1] }, { Role: 'team_manager', GroupIDs: [1] }],
    },
    {
        ctl: ClubsController, method: 'safeguarding', action: 'club.safeguarding',
        yes: [{ UserID: 12 }, { UserID: '12' }, {}, { UserID: null }],
        no: [{ UserID: 0 }, { UserID: '0' }],
    },
    {
        ctl: ClubsController, method: 'update', action: 'club.background-switch',
        yes: [{ SecretarySeesBackground: 1 }, { SecretarySeesBackground: 0 }],
        no: [{ ShortName: 'NK Proba' }, { MembersSeeList: 1 }, { ManagersTakeAttendance: 1 }],
    },
];

/**
 * LEFT WITHOUT IT, on purpose -- each one gives nothing, or is not a grant of money or sensitive data. (`bankAccountAdd` /
 * `bankAccountUpdate` / `roleRemove` are behind it already: the first two always, a president's removal through the proc's
 * 46901, `stepUpIfSent`.)
 */
const LEFT: Array<{ ctl: Ctl; method: string; why: string }> = [
    { ctl: ClubsAdminController, method: 'roleRemove', why: 'takes a role away; a president\'s asks through the proc (46901, stepUpIfSent)' },
    { ctl: ClubsAdminController, method: 'inviteRevoke', why: 'takes an invitation back: gives nothing' },
    { ctl: ClubsAdminController, method: 'contractCreate', why: 'records the paper DPA; the approval and the status switch that rely on it ask' },
    { ctl: ClubsAdminController, method: 'contractUpdate', why: 'the same record' },
    { ctl: ClubsAdminController, method: 'contractFileSet', why: 'the DPA\'s scan, a private file' },
    { ctl: ClubsOnboardingAdminController, method: 'rnoDryRun', why: 'the public RNO register, counted, nothing written' },
    { ctl: ClubsOnboardingAdminController, method: 'rnoApply', why: 'the public RNO register: reference data, nobody gets anything' },
    { ctl: ClubsOnboardingAdminController, method: 'refuse', why: 'says no: gives nothing' },
    // task 69
    { ctl: ClubsOnboardingAdminController, method: 'sportAdd', why: 'a sport of the reference list: nobody gets money or data' },
    { ctl: ClubsOnboardingAdminController, method: 'sportUpdate', why: 'the same list: names, kind, the default interval (audited)' },
    { ctl: ClubsController, method: 'featureSet', why: 'the president switches a module the club\'s sports offer: no money, no data (audited)' },
    { ctl: ClubsController, method: 'roleGroups', why: 'a coach\'s / team manager\'s groups: the roles that do not ask (STEP_UP_ROLES)' },
    { ctl: ClubsController, method: 'roleRemove', why: 'takes a role away; a president\'s asks through the proc (46901)' },
    { ctl: ClubsController, method: 'goActive', why: 'the club\'s OWN president, from setup, only with the checklist green: our admin\'s switch is the one that asks' },
];

describe('the password before grants of money or sensitive data (task 32)', () => {
    it('THE LIST: our admin\'s approvals and switches always ask', () => {
        for (const r of ALWAYS) {
            const o = reauthOf(r.ctl, r.method);
            expect({ route: `${r.ctl.name}.${r.method}`, action: o?.action, conditional: typeof o?.when })
                .toEqual({ route: `${r.ctl.name}.${r.method}`, action: r.action, conditional: 'undefined' });
        }
    });

    it('THE LIST: a role that opens money or sensitive data, and the safeguarding contact, ask -- a coach\'s does not', () => {
        expect([...STEP_UP_ROLES]).toEqual(['president', 'treasurer', 'secretary']);
        for (const r of SOMETIMES) {
            const o = reauthOf(r.ctl, r.method);
            const route = `${r.ctl.name}.${r.method}`;
            expect({ route, action: o?.action }).toEqual({ route, action: r.action });
            for (const b of r.yes) expect({ route, body: b, asks: o?.when?.(b) }).toEqual({ route, body: b, asks: true });
            for (const b of r.no) expect({ route, body: b, asks: o?.when?.(b) }).toEqual({ route, body: b, asks: false });
        }
        // The two invite routes share one rule, and so do the console and the board.
        expect(reauthOf(ClubsController, 'roleInvite')?.when).toBe(givesStepUpRole);
        expect(reauthOf(ClubsAdminController, 'roleInvite')?.when).toBe(givesStepUpRole);
        expect(reauthOf(ClubsController, 'safeguarding')?.when).toBe(namesSafeguardingContact);
    });

    it('the bank accounts stay behind it (PLAN §2.5)', () => {
        for (const m of ['bankAccountAdd', 'bankAccountUpdate']) {
            const o = reauthOf(ClubsController, m);
            expect({ m, action: o?.action, conditional: typeof o?.when }).toEqual({ m, action: 'club.bank-account', conditional: 'undefined' });
        }
    });

    it('what is LEFT carries no @RequireReauth, and says why', () => {
        for (const r of LEFT) {
            expect({ route: `${r.ctl.name}.${r.method}`, reauth: reauthOf(r.ctl, r.method) ?? null }).toEqual({ route: `${r.ctl.name}.${r.method}`, reauth: null });
            expect(r.why.length).toBeGreaterThan(10);
        }
    });

    it('EVERY WRITE of our admin\'s club console is in one of the lists (a new one must be put in one)', () => {
        for (const ctl of [ClubsAdminController, ClubsOnboardingAdminController] as Ctl[]) {
            const listed = new Set([...ALWAYS, ...SOMETIMES, ...LEFT].filter((r) => r.ctl === ctl).map((r) => r.method));
            const writes = writesOf(ctl);
            expect(writes.length).toBeGreaterThan(3);
            expect({ ctl: ctl.name, unlisted: writes.filter((m) => !listed.has(m)) }).toEqual({ ctl: ctl.name, unlisted: [] });
        }
        // ... and every board route that touches a role or a club switch.
        const board = writesOf(ClubsController);
        for (const m of ['roleInvite', 'roleGroups', 'roleRemove', 'update', 'safeguarding', 'goActive', 'bankAccountAdd', 'bankAccountUpdate']) {
            expect({ m, isWrite: board.includes(m) }).toEqual({ m, isWrite: true });
        }
    });
});
