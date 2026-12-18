import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../database/mysql2.db.service';
import { kriptiraj } from '../misc/stuff';

/** Wrong current passwords tolerated per account before checks pause: 10 in 15 minutes. */
export const OWN_PASSWORD_MAX_WRONG = 10;
export const OWN_PASSWORD_WINDOW_MS = 15 * 60 * 1000;

/**
 * "Is this the password of the account this token belongs to?" — asked before a
 * password change (2026-10-12; ported from busLine's ReauthService.verifyOwnPassword).
 * `PUT /user/password` used to take a new password on the strength of a token alone,
 * so anybody holding an unlocked phone could change the password and keep the account.
 *
 * Same hash as login (the row's salt), compared IN THE DATABASE — the query answers
 * whether a row matched, never the hash. Throttled per account, in memory: ten wrong
 * in fifteen minutes and nothing more is checked until the oldest ages out (115659).
 * Not a lockout — the account stays signed in. The attempt is reserved BEFORE the
 * first await, so a burst of parallel guesses cannot all pass a counter that only
 * moves after the database has answered. Nothing about the password is logged.
 *
 * Throws 115660 missing, 115659 throttled, 106701 no active account, 115658 wrong.
 */
@Injectable()
export class OwnPasswordService {
    private readonly logger = new Logger(OwnPasswordService.name);
    private readonly wrong = new Map<number, number[]>();
    private readonly inFlight = new Map<number, number>();
    /** Overridable clock, for the tests. */
    public now: () => number = () => Date.now();

    constructor(private readonly dbService: DatabaseService) { }

    public async verify(requestID: string, userID: number, password: unknown): Promise<void> {
        if (typeof password !== 'string' || password === '' || password.length > 100) {
            throw new HttpException('115660', HttpStatus.NOT_ACCEPTABLE);
        }
        const settle = this.reserveAttempt(requestID, userID);
        try {
            const saltRows = await this.dbService.queryExecute(
                requestID, 'SELECT `Salt` AS s FROM `Users` WHERE `UserID` = ? AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1', [userID],
            ) as Array<{ s: string }>;
            if (!saltRows?.[0]) throw new HttpException('106701', HttpStatus.NOT_ACCEPTABLE);
            const match = await this.dbService.queryExecute(
                requestID, 'SELECT 1 AS ok FROM `Users` WHERE `UserID` = ? AND `Activity` = 1 AND `Password` = ? LIMIT 1',
                [userID, kriptiraj(password + String(saltRows[0].s))],
            ) as Array<{ ok: number }>;
            if (!match?.[0]) {
                settle('wrong');
                throw new HttpException('115658', HttpStatus.NOT_ACCEPTABLE);
            }
            settle('right');
        } catch (error) {
            settle('other');
            throw error;
        }
    }

    private recentWrong(userID: number): number[] {
        const now = this.now();
        const recent = (this.wrong.get(userID) ?? []).filter((at) => now - at < OWN_PASSWORD_WINDOW_MS);
        if (recent.length > 0) this.wrong.set(userID, recent);
        else this.wrong.delete(userID);
        return recent;
    }

    /** Takes one attempt synchronously and returns how to settle it (twice = no-op). */
    private reserveAttempt(requestID: string, userID: number): (outcome: 'right' | 'wrong' | 'other') => void {
        const inFlight = this.inFlight.get(userID) ?? 0;
        if (this.recentWrong(userID).length + inFlight >= OWN_PASSWORD_MAX_WRONG) {
            this.logger.warn({ requestID, message: `|OwnPassword THROTTLED => user ${String(userID)}` });
            throw new HttpException('115659', HttpStatus.NOT_ACCEPTABLE);
        }
        this.inFlight.set(userID, inFlight + 1);
        let settled = false;
        return (outcome) => {
            if (settled) return;
            settled = true;
            const left = (this.inFlight.get(userID) ?? 1) - 1;
            if (left > 0) this.inFlight.set(userID, left);
            else this.inFlight.delete(userID);
            if (outcome === 'right') this.wrong.delete(userID);
            if (outcome === 'wrong') {
                const recent = this.recentWrong(userID);
                recent.push(this.now());
                this.wrong.set(userID, recent);
            }
        };
    }
}
