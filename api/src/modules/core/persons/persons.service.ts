import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { AddChildDto, GuardianInviteDto, GuardianLevelDto, UpdatePersonDto } from './dto';

/**
 * The person and guardian procs, one method each. NO AUTHORISATION HERE OR IN THE CONTROLLERS: every proc takes the
 * calling UserID (from the token) and decides itself (PersonAccessCheck: own / full / helper; our admin's procs check
 * Users.Role = 0); procedureExecute turns its exit code into a 406 (or a 403 for the access refusals).
 */
@Injectable()
export class PersonsService {
    private readonly logger = new Logger(PersonsService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    // ---- persons: me and my children, one person
    mine(r: string, userID: number) { return this.call(r, 'PersonsMine', [userID]); }
    get(r: string, userID: number, personID: number) { return this.call(r, 'PersonGet', [userID, personID]); }
    childAdd(r: string, userID: number, c: AddChildDto) {
        return this.call(r, 'PersonChildAdd', [userID, c.Name, c.Surname ?? '', c.BirthDate, c.Sex ?? '', c.Relation]);
    }
    update(r: string, userID: number, personID: number, p: UpdatePersonDto) {
        return this.call(r, 'PersonUpdate', [userID, personID, p.Name ?? null, p.Surname ?? null, p.BirthDate ?? null, p.Sex ?? null]);
    }

    // ---- guardian links
    guardianRemove(r: string, userID: number, guardianID: number) { return this.call(r, 'GuardianRemove', [userID, guardianID]); }
    guardianLevelSet(r: string, userID: number, guardianID: number, b: GuardianLevelDto) {
        return this.call(r, 'GuardianLevelSet', [userID, guardianID, b.Level, b.Relation ?? '']);
    }

    // ---- guardian invitations
    inviteCreate(r: string, userID: number, b: GuardianInviteDto, tokenHash: string, days: number) {
        return this.call(r, 'GuardianInviteCreate', [
            userID, b.Kind ?? 'guardian', b.Email, b.Name ?? '', b.Relation ?? 'other', b.Level ?? '',
            [...new Set(b.ChildIDs)].join(','), tokenHash, days,
        ]);
    }
    invitesMine(r: string, userID: number) { return this.call(r, 'GuardianInvitesMine', [userID]); }
    inviteDecide(r: string, userID: number, inviteID: number, accept: number) { return this.call(r, 'GuardianInviteDecide', [userID, inviteID, accept]); }
    inviteRevoke(r: string, userID: number, inviteID: number) { return this.call(r, 'GuardianInviteRevoke', [userID, inviteID]); }

    // ---- our admin
    adminGuardiansOfUser(r: string, adminID: number, userID: number) { return this.call(r, 'AdminGuardiansOfUser', [adminID, userID]); }
    adminGuardianRemove(r: string, adminID: number, guardianID: number) { return this.call(r, 'AdminGuardianRemove', [adminID, guardianID]); }
}
