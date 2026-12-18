import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

/** An event's fields in the procs' order (ClubEventCreate, EventUpdate). Wall-clock times as 'YYYY-MM-DD HH:MM:SS'. */
export interface EventFields {
    Kind: string;
    Title: string;
    GroupIDs: number[];
    PlaceID: number | null;
    PlaceText: string;
    StartLocal: string;
    EndLocal: string;
    MeetMinutes: number | null;
    RepeatDays: number;
    RepeatUntil: string | null;
    RsvpOn: number;
    RsvpDeadlineHours: number;
    RsvpReasonNeeded: number;
    Note: string;
    Opponent: string;
}

const fieldParams = (f: EventFields): unknown[] => [
    f.Kind, f.Title, JSON.stringify(f.GroupIDs), f.PlaceID, f.PlaceText, f.StartLocal, f.EndLocal, f.MeetMinutes, f.RepeatDays, f.RepeatUntil,
    f.RsvpOn, f.RsvpDeadlineHours, f.RsvpReasonNeeded, f.Note, f.Opponent,
];

/**
 * The calendar's procs (mysql/proc/Events/), one method each. NO AUTHORISATION HERE OR IN THE CONTROLLER: the writers ask
 * EventWriteCheck (the board; a coach / team manager for own groups), the club's readers ClubAccessGet, the parents'
 * side the MemberAccessCheck rule (EventReplySet; EventMyMembersFill for a list). The hourly feeder has no caller.
 */
@Injectable()
export class CalendarService {
    private readonly logger = new Logger(CalendarService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    // ---- the club's side
    list(r: string, userID: number, clubID: number, from: string, to: string, mine: number, groupID: number, placeID: number) {
        return this.call(r, 'ClubEventsList', [userID, clubID, from, to, mine, groupID, placeID]);
    }
    create(r: string, userID: number, clubID: number, f: EventFields) { return this.call(r, 'ClubEventCreate', [userID, clubID, ...fieldParams(f)]); }
    update(r: string, userID: number, eventID: number, scope: string, day: string | null, f: EventFields) {
        return this.call(r, 'EventUpdate', [userID, eventID, scope, day, ...fieldParams(f)]);
    }
    cancel(r: string, userID: number, eventID: number, scope: string, day: string | null, reason: string) {
        return this.call(r, 'EventCancel', [userID, eventID, scope, day, reason]);
    }
    restore(r: string, userID: number, eventID: number, scope: string, day: string | null) { return this.call(r, 'EventRestore', [userID, eventID, scope, day]); }
    remove(r: string, userID: number, eventID: number) { return this.call(r, 'EventDelete', [userID, eventID]); }
    groupNext(r: string, userID: number, groupID: number) { return this.call(r, 'ClubGroupNextEventGet', [userID, groupID]); }

    // ---- both sides
    get(r: string, userID: number, eventID: number, day: string | null) { return this.call(r, 'EventGet', [userID, eventID, day]); }
    reply(r: string, userID: number, eventID: number, day: string, memberID: number, answer: string, reason: string) {
        return this.call(r, 'EventReplySet', [userID, eventID, day, memberID, answer, reason]);
    }

    // ---- the parents' side
    mine(r: string, userID: number, from: string, to: string) { return this.call(r, 'EventsMine', [userID, from, to]); }

    // ---- the hourly step
    /** UTC 'YYYY-MM-DD HH:MM:SS', or null = the database's now. */
    feed(r: string, nowUtc: string | null) { return this.call(r, 'EventRsvpRemindersFeed', [nowUtc]); }
}
