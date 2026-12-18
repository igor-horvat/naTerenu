import { Response } from 'express';
import { Controller, Delete, Get, Logger, Param, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { RequireReauth } from '../../../common/auth/reauth/reauth.guard';
import { RequestID, Roles } from '../../../common/decorators';
import { cellText, pickSet } from '../../../common/database/resultSets';
import { AuditService } from '../audit/audit.service';
import { AdminUserIdParam, GuardianIdParam } from './dto';
import { PersonsNotifyService } from './personsNotify.service';
import { PersonsService } from './persons.service';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);

/**
 * OUR ADMIN and guardian links (PLAN §3.2 step 4: "a guardian cannot remove another guardian: our admin can, audited";
 * the secretary's route, on a written request, is task 10). @Roles('admin') here, and Users.Role = 0 again in the
 * procs (115203). Both routes run inside AuditService.runAudited -- the whole action, so a refusal leaves its row
 * too -- and removing a link asks for the password step-up. Never a name or an address in a summary.
 *
 * Under /persons/admin, which the maintenance guard keeps open.
 */
@ApiTags('persons-admin')
@Controller('persons/admin')
export class PersonsAdminController {
    private readonly logger = new Logger(PersonsAdminController.name);

    constructor(
        private readonly persons: PersonsService,
        private readonly notify: PersonsNotifyService,
        private readonly audit: AuditService,
    ) { }

    /** The children one account is tied to, each with all its adults: what a written request is checked against. */
    @Get('/users/:UserID/guardians')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ links: [{ GuardianID, PersonID, ChildName, BirthDate, AdultUserID, AdultName, Relation, Level, CreatedAt }] }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203).' })
    async guardiansOfUser(@RequestID() requestID: string, @Param() param: AdminUserIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET persons/admin/users/:id/guardians => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'guardian.view', targetType: 'user', targetID: param.UserID },
            () => this.persons.adminGuardiansOfUser(requestID, actor, param.UserID),
            () => ({ summary: `Opened the guardian links of account #${String(param.UserID)}` }));
        res.json({ links: pickSet(ret['data'], 'links') });
    }

    /** Remove a link, a GUARDIAN'S included. Step-up, audited. */
    @Delete('/guardians/:GuardianID')
    @Roles('admin')
    @RequireReauth({ action: 'guardian.remove', targetType: 'guardian', targetParam: 'GuardianID' })
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ GuardianID, PersonID, UserID, Level, PersonErased }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), no such active link (117305), the step-up (46901-46903).' })
    async guardianRemove(@RequestID() requestID: string, @Param() param: GuardianIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE persons/admin/guardians/:id => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'guardian.remove', targetType: 'guardian', targetID: param.GuardianID },
            async () => this.notify.afterRemove(requestID, await this.persons.adminGuardianRemove(requestID, actor, param.GuardianID), actor),
            (r) => ({
                summary: `Removed guardian link #${String(param.GuardianID)} (${cellText(r['Level'])}) of person #${cellText(r['PersonID'])}`
                    + (Number(r['PersonErased'] ?? 0) === 1 ? '; the child had no other guardian and was erased' : ''),
                details: { personID: r['PersonID'] ?? null, userID: r['UserID'] ?? null, level: r['Level'] ?? null, personErased: r['PersonErased'] ?? 0 },
            }));
        res.json({ GuardianID: row['GuardianID'], PersonID: row['PersonID'], UserID: row['UserID'], Level: row['Level'], PersonErased: row['PersonErased'] });
    }
}
