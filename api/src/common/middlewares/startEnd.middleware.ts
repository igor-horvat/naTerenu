/* eslint-disable @typescript-eslint/no-unsafe-argument */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { executionString } from '../misc/stuff';

/**
 * Query params redacted before anything is written to a log.
 *
 * Locating params: no endpoint here takes a coordinate today. The redaction is in
 * place anyway, because the pair (URL, IP) in an access log becomes a location
 * history for an identifiable device the moment one does.
 *
 * Identifying params (2026-10-06): an e-mail, a search box, a push token or any
 * other token in a URL is a person's address or a credential, and the request line
 * below is logged for every call. DELETE /notifications/register-token?PushToken=
 * is the one that exists today. Matched case-insensitively. `code` and `password`
 * (task 32, weAndMe's task 37): no route takes either in its query today (a claim code,
 * a reset, a step-up are bodies), but one that ever did would put a key in every line.
 *
 * What this logger writes, per request: the method, this redacted URL, the user agent
 * and the IP, then the status, the size and the time. NEVER a body, in or out. Every
 * other log line that names a URL goes through the same function: the exception
 * filter's UNHANDLED line (and its answer's `path`) and MaintenanceGuard's refusal.
 */
const REDACTED_PARAMS = ['lat', 'lng', 'latitude', 'longitude', 'email', 'query', 'q', 'pushtoken', 'token', 'code', 'password'];

/**
 * Path segments that ARE a credential: whoever holds the URL can use it. The e-mail
 * verification uuid activates an account; an invitation token (/invites/<token>, the
 * read, the accept and the sign-up) gives somebody a club role or a link to a child.
 * A slip's link (/public/slips/<token>, task 13) shows a member's debt with no account.
 * The segment after each of these is replaced with `***`; a new route with a token in
 * its path goes into this list.
 */
const REDACTED_PATH = /\/(verifyemail|invites|public\/slips)\/[^/?#]+/gi;

/** The uptime check (a monitor's checkers, every few seconds) -- logged only when it is not a 200 (the API is unwell). */
const QUIET_GET_PATHS = /^\/api\/v\d+\/check\/health(\?|$)/i;

/** Replace credential path segments and identifying/locating query params with `***`. */
export function redactLocationParams(url: string): string {
    const [rawPath, query] = url.split('?');
    const path = rawPath.replace(REDACTED_PATH, '/$1/***');
    if (!query) return path;
    const safe = query
        .split('&')
        .map((pair) => {
            const key = pair.split('=')[0];
            return REDACTED_PARAMS.includes(key.toLowerCase()) ? `${key}=***` : pair;
        })
        .join('&');
    return `${path}?${safe}`;
}

@Injectable()
export class StartEndMiddleware implements NestMiddleware {
    private readonly logger = new Logger('HTTP');

    use(request: Request, response: Response, next: NextFunction): void {
        const { ip, method, originalUrl } = request;
        const userAgent = request.get('user-agent') || '';
        const requestID = response.locals.requestID;
        const line = `${method} ${redactLocationParams(originalUrl)} - ${userAgent} ${ip}`;
        if (method === 'GET' && QUIET_GET_PATHS.test(originalUrl)) {
            response.on('finish', () => {
                if (response.statusCode === 200) return;
                this.logger.log({ requestID: response.locals.requestID, message: `${line} END [FINISH] ${response.statusCode} ${executionString(response.locals.hrstart)}` });
            });
            next();
            return;
        }
        this.logger.log({ requestID, message: line });

        response.on('finish', () => {
            const { statusCode } = response;
            const contentLength = String(response.get('content-length'));
            const requestID = response.locals.requestID;
            const execTime = executionString(response.locals.hrstart);
            this.logger.log({requestID, message: `END [FINISH] ${statusCode} ${contentLength} B ${execTime}` });
        });

        response.on('close', () => {
            const { statusCode } = response;
            const contentLength = String(response.get('content-length'));
            const requestID = response.locals.requestID;
            const execTime = executionString(response.locals.hrstart);
            this.logger.log({requestID, message: `END [CLOSE] ${statusCode} ${contentLength} B ${execTime}` });
        });

        next();
    }
}
