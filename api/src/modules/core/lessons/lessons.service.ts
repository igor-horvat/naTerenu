import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

/** The procs of private lessons (mysql/proc/Lessons/), one call each. NO AUTHORISATION HERE OR IN THE CONTROLLER: every proc asks ClubAccessGet / MemberAccessCheck with the token's user. */
export const LESSON_PROCS = [
    'LessonOptionsMine', 'LessonFreeGet', 'LessonBook', 'LessonGet', 'LessonCancel', 'LessonMark', 'LessonsMine', 'MedicalLessonStatus',
    'LessonsCoachGet', 'LessonSlotsOpen', 'LessonSlotRemove', 'LessonTypeSave',
    'ClubLessonsGet', 'ClubLessonCoachSet', 'ClubLessonSettingsSave', 'ClubLessonsList', 'ClubLessonHours', 'LessonPackCancel',
] as const;
export type LessonProc = typeof LESSON_PROCS[number];

@Injectable()
export class LessonsService {
    private readonly logger = new Logger(LessonsService.name);

    constructor(private readonly db: DatabaseService) { }

    call(requestID: string, proc: LessonProc, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }
}
