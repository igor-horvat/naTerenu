/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import { Request, Response } from 'express';
import { CanActivate, ExecutionContext, HttpException, Injectable, Logger, SetMetadata, UseGuards, applyDecorators } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiHeader } from '@nestjs/swagger';

import { AuditService } from '../../../modules/core/audit/audit.service';
import { REAUTH_PROOF_HEADER } from './reauthProof';
import { ReauthRefusedException, ReauthService } from './reauth.service';

export const REQUIRE_REAUTH_KEY = 'requireReauth';

/**
 * What @RequireReauth() needs to know about the endpoint it sits on.
 *
 * `action` / `targetType` / `targetParam` name the AUDIT row a refusal is written as:
 * the same action and target the endpoint's own runAudited call uses, so a refused
 * attempt sits in the trail next to the successful ones, Result = 0.
 */
export interface RequireReauthOptions {
    action: string;
    targetType: string;
    /** The route param holding the target's id; omitted = TargetID 0. */
    targetParam?: string;
    /**
     * Only some requests to this endpoint are dangerous (a dry run is not a delete).
     * Receives the RAW JSON body -- guards run before the ValidationPipe -- and must
     * return true for EVERY request the handler could treat as the dangerous one. When
     * in doubt it says true: a false positive is a password prompt, a false negative is
     * the hole this exists to close. Omitted = always required.
     */
    when?: (body: Record<string, unknown>) => boolean;
}

/**
 * The server half of the console's password prompt (ported from busLineApi). Applied
 * by @RequireReauth(), never on its own.
 *
 * Runs AFTER the global AuthGuard and RolesGuard (global guards first, then method
 * guards), so the caller is already an authenticated admin and res.locals.decoded is
 * theirs. Runs BEFORE the ValidationPipe, which is why it can take `Password` out of
 * the body: the field is consumed here and never reaches the DTO (forbidNonWhitelisted
 * would refuse it, 4041), the handler, or anything the handler might log or audit.
 *
 * A refusal is written to the audit trail under the endpoint's own action and target
 * with Result = 0 -- the shape runAudited gives every other refusal -- plus which way
 * it was refused. Never the proof, never the password.
 */
@Injectable()
export class ReauthGuard implements CanActivate {
    private readonly logger = new Logger('ReauthGuard');

    constructor(
        private readonly reflector: Reflector,
        private readonly reauthService: ReauthService,
        private readonly audit: AuditService,
    ) { }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const options = this.reflector.get<RequireReauthOptions | undefined>(REQUIRE_REAUTH_KEY, context.getHandler());
        // A bare @UseGuards(ReauthGuard) without options protects nothing it can name,
        // so it fails CLOSED rather than guessing.
        if (!options) throw new ReauthRefusedException('missing', '46901');

        const req = context.switchToHttp().getRequest<Request>();
        const res = context.switchToHttp().getResponse<Response>();
        const requestID = String(res.locals.requestID);
        const decoded = (res.locals.decoded ?? {}) as Record<string, unknown>;
        const actorUserID = Number(decoded.userID);
        const params = (req.params ?? {}) as Record<string, string>;

        // Take the password out FIRST, whatever happens next -- including when this
        // particular request turns out not to need it (a dry run).
        const body: Record<string, unknown> =
            req.body !== null && typeof req.body === 'object' && !Array.isArray(req.body)
                ? req.body as Record<string, unknown> : {};
        const password = body.Password;
        if (Object.prototype.hasOwnProperty.call(body, 'Password')) delete body.Password;

        if (options.when && !options.when(body)) return true;

        try {
            const method = await this.reauthService.stepUp(requestID, {
                actorUserID,
                sessionJti: decoded.jti,
                proof: req.headers[REAUTH_PROOF_HEADER],
                password,
            });
            this.logger.log({ requestID, message: `|Reauth OK => ${options.action} by ${method}` });
            return true;
        } catch (error) {
            const code = error instanceof HttpException ? error.message : 'error';
            const reason = error instanceof ReauthRefusedException ? error.reason : 'error';
            this.logger.log({ requestID, message: `|Reauth REFUSED => ${options.action}: ${code} (${reason})` });
            const rawTarget = options.targetParam ? Number(params[options.targetParam]) : 0;
            await this.audit.logRefusal(requestID, {
                actorUserID: Number.isFinite(actorUserID) ? actorUserID : 0,
                action: options.action,
                targetType: options.targetType,
                targetID: Number.isSafeInteger(rawTarget) && rawTarget > 0 ? rawTarget : 0,
            }, code, { reauth: reason });
            throw error;
        }
    }
}

/**
 * This admin endpoint needs the operator's password confirmed, SERVER-side.
 *
 * Either header `X-Reauth-Proof: <proof from POST /admin/reauth>` (five minutes, this
 * admin, this session), or `Password` in the JSON body, checked on the spot. Without
 * one: 406 with 46901; a proof that is not good: 46902; out of date: 46903; the
 * password's own codes from OwnPasswordService (115658 wrong, 115659 throttled).
 *
 * The proof travels in a HEADER, not the body: the DTOs are forbidNonWhitelisted, so a
 * body field would have to be declared on every one of them. A header touches none of
 * that, and works on GET. CORS: `X-Reauth-Proof` is in enableCORS's allowedHeaders.
 */
export const RequireReauth = (options: RequireReauthOptions): MethodDecorator & ClassDecorator =>
    applyDecorators(
        SetMetadata(REQUIRE_REAUTH_KEY, options),
        UseGuards(ReauthGuard),
        ApiHeader({
            name: 'X-Reauth-Proof',
            required: false,
            description: 'Step-up proof from POST /admin/reauth (or send `Password` in the body instead). 46901 missing, 46902 invalid, 46903 expired.',
        }),
    );
