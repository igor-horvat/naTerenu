import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { IEnvConfigToken } from '../../../configs/configEnv.interface';
import { OwnPasswordService } from '../ownPassword.service';
import {
    IssuedReauthProof, ReauthProofCheck, checkReauthProof, deriveReauthProofKey, reauthProofAudience, signReauthProof,
} from './reauthProof';

/**
 * Why a step-up was refused, in words for the audit row. The error CODE is what the
 * client sees; this says which of the several ways to get that code it was.
 */
export type ReauthRefusalReason =
    | 'missing' | 'malformed' | 'expired' | 'invalid' | 'other_admin' | 'other_session' | 'password';

/**
 * A refused step-up: an ordinary 406 with the numeric code as its message, like every
 * other refusal here, plus the reason for the audit row. Neither carries the proof or
 * the password.
 */
export class ReauthRefusedException extends HttpException {
    constructor(public readonly reason: ReauthRefusalReason, code: string) {
        super(code, HttpStatus.NOT_ACCEPTABLE);
    }
}

export interface StepUpInput {
    actorUserID: number;
    /** The access token's `jti` (res.locals.decoded.jti). */
    sessionJti: unknown;
    /** The X-Reauth-Proof header as received (string, string[] or undefined). */
    proof: unknown;
    /** The body's `Password` field as received, or undefined when there was none. */
    password: unknown;
}

// The codes (46901-46903, this feature's block):
//   46901  neither a proof nor a password came with a request that needs one
//   46902  a proof that is not ours, was altered, or belongs to another admin/session
//   46903  a genuine proof whose five minutes are up
// The password itself is checked by OwnPasswordService, with its own codes and its own
// throttle: 115660 missing, 115659 ten wrong in 15 minutes, 106701 no active account,
// 115658 wrong. The same counter as the app's password change, so the two cannot be
// played against each other for twenty guesses.

/**
 * The server half of the console's password prompt (busLineApi's ReauthService,
 * minus the parts this platform already has in OwnPasswordService).
 */
@Injectable()
export class ReauthService {
    private key: Buffer | null = null;
    private readonly audience: string;
    /** Overridable clock, for the tests. */
    public now: () => number = () => Date.now();

    constructor(
        @Inject(ConfigService) private readonly configService: ConfigService,
        private readonly ownPassword: OwnPasswordService,
    ) {
        this.audience = reauthProofAudience(String(this.configService.get<string>('config') ?? ''));
    }

    /** Derived on first use, so a missing secret refuses step-ups instead of failing boot. */
    private signingKey(): Buffer {
        if (this.key === null) {
            this.key = deriveReauthProofKey(String(this.configService.get<IEnvConfigToken>('tokens')?.secret ?? ''));
        }
        return this.key;
    }

    /** Checks the password and mints a proof for this admin and this session. */
    public async issue(requestID: string, actorUserID: number, sessionJti: unknown, password: unknown): Promise<IssuedReauthProof> {
        await this.ownPassword.verify(requestID, actorUserID, password);
        return signReauthProof(this.signingKey(), this.audience, actorUserID, sessionJti, this.now());
    }

    public checkProof(presented: unknown, actorUserID: number, sessionJti: unknown): ReauthProofCheck {
        return checkReauthProof(this.signingKey(), this.audience, presented, actorUserID, sessionJti);
    }

    /**
     * The check every @RequireReauth() endpoint runs: a PASSWORD in the body, verified
     * on the spot, or else a PROOF in the header for this same admin and session, still
     * in date. A password wins when both are sent -- it is the fresher evidence.
     */
    public async stepUp(requestID: string, input: StepUpInput): Promise<'proof' | 'password'> {
        const { actorUserID, sessionJti, proof, password } = input;

        if (password !== undefined && password !== null && password !== '') {
            try {
                await this.ownPassword.verify(requestID, actorUserID, password);
            } catch (error) {
                if (error instanceof HttpException) throw new ReauthRefusedException('password', error.message);
                throw error;
            }
            return 'password';
        }

        const check = this.checkProof(proof, actorUserID, sessionJti);
        if (check.ok) return 'proof';
        switch (check.reason) {
            case 'missing': throw new ReauthRefusedException('missing', '46901');
            case 'expired': throw new ReauthRefusedException('expired', '46903');
            default: throw new ReauthRefusedException(check.reason, '46902');
        }
    }
}
