import { Logger, Module } from '@nestjs/common';

import { CoreClubsModule } from '../clubs/clubs.module';
import { CorePersonsModule } from '../persons/persons.module';
import { ClaimsController } from './claims.controller';
import { ConsentsController } from './consents.controller';
import { GuardiansAge18Worker } from './guardiansAge18.worker';
import { MemberInviteWorker } from './memberInvite.worker';
import { ImportFilesPruneWorker } from './importFilesPrune.worker';
import { MembersController } from './members.controller';
import { MembersService } from './members.service';
import { MembersImportController } from './membersImport.controller';
import { SignupController, SignupPublicController } from './signup.controller';
import { StructureController } from './structure.controller';

/**
 * Seasons, groups, members and the statutory members list (PLAN §4.1, §4.2, §5.4; task 08): the club's structure with
 * "Nova sezona" (ported from weAndMe's school year, docs/reference/), the member record with its number, groups with
 * history, contacts and the log of the statutory fields, the OIB encrypted with its keyed hash, who sees which field,
 * the list as PDF and Excel for a day, and the members' own view of it. Task 09: the import from Excel and CSV
 * (membersImport.controller.ts, import/), with the daily step that drops the kept files. Task 10: guardians, invitations
 * and claims (claims.controller.ts, claimRules.ts, claimLetters.ts), the invitations' minute job and the rule at 18.
 * Task 11: the sign-up form, its requests and consents (signup.controller.ts, consents.controller.ts, signupRules.ts,
 * consentsExport.ts; the consent texts are common/legal/consentTexts.ts).
 */
@Module({
    imports: [CoreClubsModule, CorePersonsModule],
    // ClaimsController and ConsentsController first: their '/members/invites/...', '/members/claim', '/members/requests/...' and
    // '/members/consents' must never be read as '/members/:MemberID'.
    controllers: [ClaimsController, ConsentsController, SignupPublicController, SignupController, StructureController, MembersImportController, MembersController],
    providers: [MembersService, ImportFilesPruneWorker, MemberInviteWorker, GuardiansAge18Worker, Logger],
    exports: [MembersService],
})
export class CoreMembersModule { }
