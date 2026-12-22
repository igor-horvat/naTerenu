import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';
import {
    AdminContractDto, AdminCreateClubDto, AdminSportDto, BankAccountDto, ClubRequestDto, PlaceDto, SectionDto, UpdateClubDto, sportsJson,
} from './dto';
import { RnoRow } from './rnoCsv';

/**
 * The club procs, one method each. NO AUTHORISATION HERE OR IN THE CONTROLLERS: every proc takes the calling UserID
 * (from the token) and decides itself (ClubAccessGet for the role, ClubWriteCheck for the status, ClubSendCheck for
 * "may this club send?"; our admin's procs check Users.Role = 0); procedureExecute turns its exit code into a 406 (or
 * a 403 for the access refusals).
 */
@Injectable()
export class ClubsService {
    private readonly logger = new Logger(ClubsService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    // ---- clubs: mine, the active club, one club, its data, its plan
    mine(r: string, userID: number) { return this.call(r, 'ClubsMine', [userID]); }
    setActive(r: string, userID: number, clubID: number) { return this.call(r, 'ClubSetActive', [userID, clubID]); }
    get(r: string, userID: number, clubID: number) { return this.call(r, 'ClubGet', [userID, clubID]); }
    /** Only the keys that were sent reach the proc (ClubUpdate keeps every column whose key is absent). */
    update(r: string, userID: number, clubID: number, c: UpdateClubDto) {
        const changes: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(c)) if (v !== undefined) changes[k] = v;
        return this.call(r, 'ClubUpdate', [userID, clubID, JSON.stringify(changes)]);
    }
    plan(r: string, userID: number, clubID: number) { return this.call(r, 'ClubPlanGet', [userID, clubID]); }
    bankAccountSave(r: string, userID: number, clubID: number, bankAccountID: number, b: BankAccountDto) {
        return this.call(r, 'ClubBankAccountSave', [
            userID, clubID, bankAccountID, b.Iban, b.BankName ?? '', b.HolderName ?? '', b.OpeningBalance ?? 0, b.OpeningDate ?? null,
            b.IsDefault ?? 0, b.Active ?? 1,
        ]);
    }
    logoSet(r: string, userID: number, clubID: number, key: string) { return this.call(r, 'ClubLogoSet', [userID, clubID, key]); }
    logoGet(r: string, userID: number, clubID: number) { return this.call(r, 'ClubLogoGet', [userID, clubID]); }

    // ---- roles
    roles(r: string, userID: number, clubID: number) { return this.call(r, 'ClubRolesGet', [userID, clubID]); }
    roleInvite(
        r: string, actorID: number, clubID: number, email: string, name: string, role: string, groupIDs: number[],
        tokenHash: string, days: number, viaConsole: 0 | 1,
    ) {
        return this.call(r, 'ClubRoleInvite', [actorID, clubID, email, name, role, [...new Set(groupIDs)].join(','), tokenHash, days, viaConsole]);
    }
    /** `stepUp` 1 = the caller's password was checked for this request: ClubRoleRemove refuses a president's row without it (46901). */
    roleRemove(r: string, actorID: number, clubRoleID: number, viaConsole: 0 | 1, stepUp: 0 | 1) {
        return this.call(r, 'ClubRoleRemove', [actorID, clubRoleID, viaConsole, stepUp]);
    }
    roleGroupsSet(r: string, actorID: number, clubRoleID: number, groupIDs: number[]) {
        return this.call(r, 'ClubRoleGroupsSet', [actorID, clubRoleID, [...new Set(groupIDs)].join(',')]);
    }

    // ---- invitations (a club role, or a guardian's: one link shape)
    inviteGet(r: string, tokenHash: string) { return this.call(r, 'InviteGetByToken', [tokenHash]); }
    /** `relation` / `matchPersonID`: only a club's claim invitation (Kind member, task 10) reads them. */
    inviteAccept(r: string, userID: number, tokenHash: string, relation = '', matchPersonID = 0) {
        return this.call(r, 'InviteAccept', [userID, tokenHash, relation, matchPersonID]);
    }
    inviteSignUp(
        r: string, tokenHash: string, password: string, salt: string, name: string, surname: string, phone: string,
        consent: { privacy: string; terms: string; appName: string; locale: string }, langID: number, relation = '',
    ) {
        return this.call(r, 'InviteSignUp', [tokenHash, password, salt, name, surname, phone, consent.privacy, consent.terms, consent.appName, consent.locale, langID, relation]);
    }
    inviteRevoke(r: string, actorID: number, inviteID: number, viaConsole: 0 | 1) { return this.call(r, 'InviteRevoke', [actorID, inviteID, viaConsole]); }

    // ---- our admin
    adminList(r: string, adminID: number, search: string, status: string, sportID = 0) {
        return this.call(r, 'AdminClubsList', [adminID, search, status, sportID]);
    }
    adminDetail(r: string, adminID: number, clubID: number) { return this.call(r, 'AdminClubDetail', [adminID, clubID]); }
    adminCreate(r: string, adminID: number, c: AdminCreateClubDto, slug: string) {
        return this.call(r, 'AdminClubCreate', [
            adminID, c.Oib, c.LegalName, c.ShortName, slug, c.Address ?? '', c.PostalCode ?? '', c.City ?? '',
            c.LegalForm ?? 'udruga', c.InVat ?? 0, c.ProfitTaxPayer ?? 0, c.Bookkeeping ?? 'single', sportsJson(c.Sports),
        ]);
    }
    adminStatusSet(r: string, adminID: number, clubID: number, status: string) { return this.call(r, 'AdminClubStatusSet', [adminID, clubID, status]); }
    adminPlanSet(r: string, adminID: number, clubID: number, planID: number) { return this.call(r, 'AdminClubPlanSet', [adminID, clubID, planID]); }
    adminContractSave(r: string, adminID: number, clubID: number, contractID: number, c: AdminContractDto) {
        return this.call(r, 'AdminContractSave', [
            adminID, clubID, contractID, c.Kind, c.Status, c.SignedOn ?? null, c.EndedOn ?? null, c.SignedByName ?? '', c.PlanTerms ?? '', c.Notes ?? '',
        ]);
    }
    adminContractFileSet(r: string, adminID: number, contractID: number, key: string, fileName: string) {
        return this.call(r, 'AdminContractFileSet', [adminID, contractID, key, fileName]);
    }
    adminContractFileGet(r: string, adminID: number, contractID: number) { return this.call(r, 'AdminContractFileGet', [adminID, contractID]); }

    // ---- onboarding (task 07): the club's sports, places, safeguarding contact, checklist, "go active"
    sectionSave(r: string, userID: number, clubID: number, sectionID: number, s: SectionDto) {
        return this.call(r, 'ClubSectionSave', [userID, clubID, sectionID, s.SportID ?? 0, s.Sport ?? '', s.MedicalMonths ?? 0, s.Active ?? 1]);
    }
    placeSave(r: string, userID: number, clubID: number, placeID: number, p: PlaceDto) {
        return this.call(r, 'ClubPlaceSave', [userID, clubID, placeID, p.Name, p.Address ?? '', p.Kind, p.Active ?? 1]);
    }
    safeguardingSet(r: string, userID: number, clubID: number, targetUserID: number) {
        return this.call(r, 'ClubSafeguardingSet', [userID, clubID, targetUserID]);
    }
    // ---- sports and what they switch on (task 69)
    sports(r: string) { return this.call(r, 'SportsList', []); }
    adminSports(r: string, adminID: number) { return this.call(r, 'AdminSportsList', [adminID]); }
    adminSportSave(r: string, adminID: number, sportID: number, d: AdminSportDto) {
        return this.call(r, 'AdminSportSave', [adminID, sportID, d.Code, d.NameHr, d.NameEn, d.Kind, d.MedicalMonths, d.Aliases ?? '', d.SortOrder ?? null, d.Active ?? 1]);
    }
    featureSet(r: string, userID: number, clubID: number, feature: string, enabled: 0 | 1) {
        return this.call(r, 'ClubFeatureSet', [userID, clubID, feature, enabled]);
    }
    checklist(r: string, userID: number, clubID: number, viaConsole: 0 | 1) { return this.call(r, 'ClubChecklistGet', [userID, clubID, viaConsole]); }
    goActive(r: string, userID: number, clubID: number) { return this.call(r, 'ClubGoActive', [userID, clubID]); }

    // ---- onboarding: the lookup by OIB and the club request
    rnoLookup(r: string, userID: number, oib: string) { return this.call(r, 'RnoLookup', [userID, oib]); }
    requestCreate(r: string, userID: number, q: ClubRequestDto, shortName: string, slug: string) {
        return this.call(r, 'ClubRequestCreate', [
            userID, q.Oib, q.LegalName, shortName, slug, q.Address ?? '', q.PostalCode ?? '', q.City ?? '', q.RnoNumber ?? '',
            q.LegalForm, q.InVat, q.ProfitTaxPayer, q.Bookkeeping, q.FoundedYear, q.RoleClaimed,
            q.RoleClaimed === 'president' ? '' : q.PresidentEmail ?? '', q.RoleClaimed === 'president' ? '' : q.PresidentName ?? '', q.Note ?? '',
            sportsJson(q.Sports),
        ]);
    }
    requestsMine(r: string, userID: number) { return this.call(r, 'ClubRequestsMine', [userID]); }

    // ---- onboarding: our admin (requests, the RNO register)
    adminRequestsList(r: string, adminID: number, status: string) { return this.call(r, 'AdminClubRequestsList', [adminID, status]); }
    adminRequestGet(r: string, adminID: number, requestID: number) { return this.call(r, 'AdminClubRequestGet', [adminID, requestID]); }
    adminRequestApprove(r: string, adminID: number, requestID: number) { return this.call(r, 'AdminClubRequestApprove', [adminID, requestID]); }
    adminRequestRefuse(r: string, adminID: number, requestID: number, reason: string) {
        return this.call(r, 'AdminClubRequestRefuse', [adminID, requestID, reason]);
    }
    adminRnoStatus(r: string, adminID: number, search: string) { return this.call(r, 'AdminRnoStatusGet', [adminID, search]); }
    adminRnoLoadStart(r: string, adminID: number, token: string, fileName: string, rowsBad: number) {
        return this.call(r, 'AdminRnoLoadStart', [adminID, token, fileName, rowsBad]);
    }
    adminRnoStageAdd(r: string, adminID: number, token: string, rows: RnoRow[]) {
        return this.call(r, 'AdminRnoStageAdd', [adminID, token, JSON.stringify(rows)]);
    }
    adminRnoLoadDiff(r: string, adminID: number, token: string) { return this.call(r, 'AdminRnoLoadDiff', [adminID, token]); }
    adminRnoLoadApply(r: string, adminID: number, token: string) { return this.call(r, 'AdminRnoLoadApply', [adminID, token]); }
}
