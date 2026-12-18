import { Logger, Module } from '@nestjs/common';

import { CoreAuditModule } from '../audit/audit.module';
import { PersonsAdminController } from './personsAdmin.controller';
import { PersonsController } from './persons.controller';
import { PersonsNotifyService } from './personsNotify.service';
import { PersonsService } from './persons.service';

/**
 * Persons and guardian links (PLAN §2.1, §3.2 steps 4-5, §5.1, §6; task 02): people ported from weAndMe, without its household
 * (docs/reference/). One person per human; one Guardians row per (child, adult) with a relation and a level; the
 * invitation by e-mail on the mechanics of the household invitation ported from weAndMe. MemberAccessCheck's base is
 * PersonAccessCheck (mysql/proc/Persons).
 */
@Module({
    imports: [CoreAuditModule],
    // Our admin's controller first: its '/persons/admin/...' must never be read as '/persons/:PersonID'.
    controllers: [PersonsAdminController, PersonsController],
    providers: [PersonsService, PersonsNotifyService, Logger],
    exports: [PersonsService, PersonsNotifyService],
})
export class CorePersonsModule { }
