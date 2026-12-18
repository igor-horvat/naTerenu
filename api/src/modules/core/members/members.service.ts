import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { GroupCoachDto, GroupDto, MemberDto, NewSeasonDto, SeasonDto } from './dto';

/** What ClubMemberSave gets for the OIB: 0 keep, 1 set (the ciphertext and the keyed hash), 2 clear. */
export interface OibWrite { mode: 0 | 1 | 2; enc: string | null; hash: string | null }

/**
 * The member and structure procs, one method each. NO AUTHORISATION HERE OR IN THE CONTROLLERS: every proc takes the
 * calling UserID (from the token) and decides itself (ClubAccessGet for a club role, MemberAccessCheck for the parents'
 * side, ClubWriteCheck for the status, ClubPlanCheck for an Uprava feature); procedureExecute turns its exit code into a
 * 406 (or a 403 for the access refusals). NO OIB REACHES A PROC: only the ciphertext and the keyed hash do.
 */
@Injectable()
export class MembersService {
    private readonly logger = new Logger(MembersService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    // ---- structure: seasons, groups, coaches, "Nova sezona"
    groups(r: string, userID: number, clubID: number, seasonID: number) { return this.call(r, 'ClubGroupsGet', [userID, clubID, seasonID]); }
    seasonSave(r: string, userID: number, clubID: number, seasonID: number, s: SeasonDto) {
        return this.call(r, 'ClubSeasonSave', [userID, clubID, seasonID, s.Name, s.StartDate, s.EndDate, s.IsCurrent ?? 0]);
    }
    seasonNew(r: string, userID: number, clubID: number, s: NewSeasonDto, apply: 0 | 1) {
        return this.call(r, 'ClubSeasonNew', [userID, clubID, s.Name, s.StartDate, s.EndDate, s.MoveByAge ?? 0, apply]);
    }
    groupSave(r: string, userID: number, clubID: number, groupID: number, g: GroupDto) {
        return this.call(r, 'ClubGroupSave', [
            userID, clubID, groupID, g.SeasonID ?? 0, g.SectionID, g.Name, g.BornFrom ?? null, g.BornTo ?? null, g.PlaceID ?? 0,
            g.TakesNewMembers ?? 0, g.Active ?? 1,
        ]);
    }
    groupCoachesSet(r: string, userID: number, groupID: number, coaches: GroupCoachDto[]) {
        return this.call(r, 'ClubGroupCoachesSet', [userID, groupID, JSON.stringify(coaches.map((c) => ({ ClubRoleID: c.ClubRoleID, Kind: c.Kind })))]);
    }

    // ---- members: the club's side
    list(r: string, userID: number, clubID: number, search: string, oibHash: string, groupID: number, category: string, status: string, missing: string, claim = '') {
        return this.call(r, 'ClubMembersList', [userID, clubID, search, oibHash, groupID, category, status, missing, claim]);
    }
    get(r: string, userID: number, memberID: number) { return this.call(r, 'ClubMemberGet', [userID, memberID]); }
    save(r: string, userID: number, clubID: number, memberID: number, m: MemberDto, oib: OibWrite) {
        const contacts = m.Contacts === undefined ? null : JSON.stringify(m.Contacts.map((c) => ({
            Name: c.Name, Relation: c.Relation, Email: c.Email ?? '', Phone: c.Phone ?? '', IsPayer: c.IsPayer ?? 0,
        })));
        return this.call(r, 'ClubMemberSave', [
            userID, clubID, memberID, m.Name, m.Surname ?? '', oib.mode, oib.enc, oib.hash, m.BirthDate ?? null, m.Sex ?? '', m.Address ?? '',
            m.PostalCode ?? '', m.City ?? '', m.JoinedDate ?? null, m.Category ?? 'active', m.Note ?? '',
            memberID === 0 ? m.MemberNo ?? 0 : 0, memberID === 0 ? [...new Set(m.GroupIDs ?? [])].join(',') : '', contacts,
        ]);
    }
    groupsSet(r: string, userID: number, memberID: number, groupIDs: number[]) {
        return this.call(r, 'ClubMemberGroupsSet', [userID, memberID, [...new Set(groupIDs)].join(',')]);
    }
    leftSet(r: string, userID: number, memberID: number, leftDate: string | null, reason: string) {
        return this.call(r, 'ClubMemberLeftSet', [userID, memberID, leftDate, reason]);
    }
    register(r: string, userID: number, clubID: number, onDate: string | null, withFormer: 0 | 1) {
        return this.call(r, 'ClubMembersRegisterGet', [userID, clubID, onDate, withFormer]);
    }

    // ---- the import from Excel and CSV (task 09): the batch's club comes from the batch's row
    importsList(r: string, userID: number, clubID: number) { return this.call(r, 'ClubImportsList', [userID, clubID]); }
    importStart(r: string, userID: number, clubID: number, fileName: string, key: string, format: string, encoding: string, rows: number) {
        return this.call(r, 'ClubImportStart', [userID, clubID, fileName, key, format, encoding, rows]);
    }
    importContext(r: string, userID: number, batchID: number, withMembers: 0 | 1) {
        return this.call(r, 'ClubImportContextGet', [userID, batchID, withMembers]);
    }
    importCheckSave(r: string, userID: number, batchID: number, mapping: string[], remember: Record<string, string>,
        c: { New: number; Changed: number; Duplicate: number; Wrong: number; Skipped: number; Warnings: number }, fingerprint: string) {
        return this.call(r, 'ClubImportCheckSave', [
            userID, batchID, JSON.stringify(mapping), JSON.stringify(remember), c.New, c.Changed, c.Duplicate, c.Wrong, c.Skipped, c.Warnings, fingerprint,
        ]);
    }
    /** `rows` carry ciphertext and keyed hashes only; they are never logged (procedureExecute logs no parameter). */
    importApply(r: string, userID: number, batchID: number, fingerprint: string, rows: unknown[], refused: unknown[]) {
        return this.call(r, 'ClubImportApply', [userID, batchID, fingerprint, JSON.stringify(rows), JSON.stringify(refused)]);
    }

    // ---- members: the parents' and the members' side (MemberAccessCheck)
    mine(r: string, userID: number) { return this.call(r, 'MembersMine', [userID]); }
    mineGet(r: string, userID: number, memberID: number) { return this.call(r, 'MemberMineGet', [userID, memberID]); }
    forMembers(r: string, userID: number, clubID: number) { return this.call(r, 'ClubMembersForMembers', [userID, clubID]); }

    // ---- guardians, invitations and claims (task 10): the club's side
    inviteBatch(r: string, userID: number, clubID: number, memberIDs: number[]) {
        return this.call(r, 'ClubMemberInviteBatch', [userID, clubID, [...new Set(memberIDs)].join(',')]);
    }
    inviteOne(r: string, userID: number, memberID: number, email: string, name: string, relation: string) {
        return this.call(r, 'ClubMemberInviteOne', [userID, memberID, email, name, relation]);
    }
    invitesList(r: string, userID: number, clubID: number) { return this.call(r, 'ClubMemberInvitesList', [userID, clubID]); }
    inviteRevoke(r: string, userID: number, inviteID: number) { return this.call(r, 'ClubMemberInviteRevoke', [userID, inviteID]); }
    invitePreview(r: string, userID: number, clubID: number, seen: 0 | 1) { return this.call(r, 'ClubInvitePreviewGet', [userID, clubID, seen]); }
    /** `codes` carry keyed hashes only: no proc ever sees a claim code. */
    claimCodesSet(r: string, userID: number, clubID: number, codes: Array<{ MemberID: number; Hash: string }>, days: number) {
        return this.call(r, 'ClubMemberClaimCodesSet', [userID, clubID, JSON.stringify(codes), days]);
    }
    guardianEnd(r: string, userID: number, memberID: number, guardianID: number, reason: string) {
        return this.call(r, 'ClubMemberGuardianEnd', [userID, memberID, guardianID, reason]);
    }
    requestsList(r: string, userID: number, clubID: number, status: string) { return this.call(r, 'ClubMemberRequestsList', [userID, clubID, status]); }
    requestDecide(r: string, userID: number, requestID: number, accept: number, reason: string, leftDate: string | null) {
        return this.call(r, 'ClubMemberRequestDecide', [userID, requestID, accept, reason, leftDate]);
    }
    // the worker's (no caller)
    invitesClaim(r: string, limit: number) { return this.call(r, 'MemberInvitesClaim', [limit]); }
    inviteMark(r: string, inviteID: number, tokenHash: string, days: number, ok: 0 | 1) { return this.call(r, 'MemberInviteMark', [inviteID, tokenHash, days, ok]); }
    age18Run(r: string, day: string) { return this.call(r, 'GuardiansAge18Run', [day]); }

    // ---- guardians, invitations and claims: the parents' and the members' side
    invitesMine(r: string, userID: number) { return this.call(r, 'MemberInvitesMine', [userID]); }
    inviteDecide(r: string, userID: number, inviteID: number, accept: number, relation: string, matchPersonID: number) {
        return this.call(r, 'MemberInviteDecide', [userID, inviteID, accept, relation, matchPersonID]);
    }
    claimCheck(r: string, userID: number, hash: string) { return this.call(r, 'MemberClaimCodeCheck', [userID, hash]); }
    claimByCode(r: string, userID: number, hash: string, as: string, relation: string, matchPersonID: number) {
        return this.call(r, 'MemberClaimByCode', [userID, hash, as, relation, matchPersonID]);
    }
    payerSet(r: string, userID: number, memberID: number, guardianID: number) { return this.call(r, 'MemberPayerSet', [userID, memberID, guardianID]); }
    contactMineSet(r: string, userID: number, memberID: number, c: { Phone?: string; Email?: string; Address?: string; PostalCode?: string; City?: string }) {
        return this.call(r, 'MemberContactMineSet', [userID, memberID, c.Phone ?? null, c.Email ?? null, c.Address ?? null, c.PostalCode ?? null, c.City ?? null]);
    }
    requestCreate(r: string, userID: number, memberID: number, kind: string, field: string, value: string | null, hash: string | null, note: string) {
        return this.call(r, 'MemberRequestCreate', [userID, memberID, kind, field, value, hash, note]);
    }
    keepGuardiansSet(r: string, userID: number, keep: number) { return this.call(r, 'PersonKeepGuardiansSet', [userID, keep]); }

    // ---- the sign-up form (task 11): the club's side
    signupFormGet(r: string, userID: number, clubID: number) { return this.call(r, 'ClubSignupFormGet', [userID, clubID]); }
    signupFormSave(r: string, userID: number, clubID: number, f: {
        Open: number; IntroText?: string; Purposes: string[]; RulesText?: string; PublicPage?: number; PageLogo?: number; PageSports?: number;
        PageGroups?: number; PageContact?: number; Questions?: Array<{ QuestionID?: number; Kind: string; Label: string; Options?: string[]; Required?: number }>;
        OpenGroupIDs?: number[];
    }) {
        const questions = f.Questions === undefined ? null : JSON.stringify(f.Questions.map((q) => ({
            QuestionID: q.QuestionID ?? 0, Kind: q.Kind, Label: q.Label, Options: q.Kind === 'choice' ? (q.Options ?? []).map((o) => o.trim()) : null, Required: q.Required ?? 0,
        })));
        return this.call(r, 'ClubSignupFormSave', [
            userID, clubID, f.Open, f.IntroText ?? '', [...new Set(f.Purposes)].join(','), f.RulesText ?? null, f.PublicPage ?? null, f.PageLogo ?? 1,
            f.PageSports ?? 1, f.PageGroups ?? 1, f.PageContact ?? 1, questions, f.OpenGroupIDs === undefined ? null : [...new Set(f.OpenGroupIDs)].join(','),
        ]);
    }
    signupRulesFileSet(r: string, userID: number, clubID: number, key: string, fileName: string) { return this.call(r, 'ClubSignupRulesFileSet', [userID, clubID, key, fileName]); }
    signupRulesFileGet(r: string, userID: number, clubID: number) { return this.call(r, 'ClubSignupRulesFileGet', [userID, clubID]); }
    signupRequestsList(r: string, userID: number, clubID: number, status: string) { return this.call(r, 'ClubSignupRequestsList', [userID, clubID, status]); }
    signupRequestGet(r: string, userID: number, requestID: number) { return this.call(r, 'ClubSignupRequestGet', [userID, requestID]); }
    signupRequestDecide(r: string, userID: number, requestID: number, action: string, groupID: number, text: string) {
        return this.call(r, 'ClubSignupRequestDecide', [userID, requestID, action, groupID, text]);
    }
    // ---- the sign-up form: no caller (public), and the sender's side
    clubPublicPage(r: string, slug: string) { return this.call(r, 'ClubPublicPageGet', [slug]); }
    signupFormPublic(r: string, slug: string) { return this.call(r, 'SignupFormPublicGet', [slug]); }
    signupPublicFile(r: string, slug: string, what: 'logo' | 'rules') { return this.call(r, 'SignupPublicFileGet', [slug, what]); }
    /** The OIB arrives as ciphertext and keyed hash; the lists as JSON the controller built. NOTHING OF IT IS LOGGED. */
    signupRequestCreate(r: string, userID: number, slug: string, q: {
        Who: string; PersonID: number; Relation: string; Name: string; Surname: string; BirthDate: string | null; Sex: string; OibEnc: string | null;
        OibHash: string | null; Address: string; PostalCode: string; City: string; GroupID: number; Phone: string; Contacts: unknown[]; Answers: unknown[];
        Consents: unknown[]; Note: string; DeviceID: string; AppName: string; Locale: string;
    }) {
        return this.call(r, 'SignupRequestCreate', [
            userID, slug, q.Who, q.PersonID, q.Relation, q.Name, q.Surname, q.BirthDate, q.Sex, q.OibEnc, q.OibHash, q.Address, q.PostalCode, q.City, q.GroupID,
            q.Phone, JSON.stringify(q.Contacts), JSON.stringify(q.Answers), JSON.stringify(q.Consents), q.Note, q.DeviceID, q.AppName, q.Locale,
        ]);
    }
    signupRequestsMine(r: string, userID: number) { return this.call(r, 'SignupRequestsMine', [userID]); }
    signupRequestWithdraw(r: string, userID: number, requestID: number) { return this.call(r, 'SignupRequestWithdraw', [userID, requestID]); }
    signupRequestAnswer(r: string, userID: number, requestID: number, answer: string) { return this.call(r, 'SignupRequestAnswer', [userID, requestID, answer]); }

    // ---- consents (task 11)
    consentsMine(r: string, userID: number, memberID: number) { return this.call(r, 'MemberConsentsMine', [userID, memberID]); }
    consentSet(r: string, userID: number, memberID: number, items: Array<{ Purpose: string; Given: number; Version: string }>, deviceID: string, appName: string, locale: string) {
        return this.call(r, 'MemberConsentSet', [userID, memberID, JSON.stringify(items), deviceID, appName, locale]);
    }
    memberRulesFile(r: string, userID: number, memberID: number) { return this.call(r, 'MemberRulesFileGet', [userID, memberID]); }
    consentsOverview(r: string, userID: number, clubID: number, groupID: number) { return this.call(r, 'ClubConsentsOverview', [userID, clubID, groupID]); }
    memberConsents(r: string, userID: number, memberID: number) { return this.call(r, 'ClubMemberConsentsGet', [userID, memberID]); }
}
