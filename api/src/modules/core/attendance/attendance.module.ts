import { Logger, Module } from '@nestjs/common';

import { CoreClubsModule } from '../clubs/clubs.module';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';

/**
 * Attendance (PLAN §4.8, §5.6; task 17): the sheet of an occurrence in two taps ("Svi prisutni", then who is missing),
 * pre-filled from RSVP, guests, the coaches present, saved per tap and sent again by a phone that was offline (changing
 * nothing the second time), corrections logged and never deleted; the numbers per player, group, event kind and coach;
 * the Excel per group and period.
 */
@Module({
    imports: [CoreClubsModule],
    controllers: [AttendanceController],
    providers: [AttendanceService, Logger],
    exports: [AttendanceService],
})
export class CoreAttendanceModule { }
