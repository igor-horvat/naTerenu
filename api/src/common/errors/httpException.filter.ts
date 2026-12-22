/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { Response } from 'express';
import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Inject, Logger } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';

import { CodedException } from './codedException';
import { ErrorCodeService } from './errorCode.service';
import { redactLocationParams } from '../middlewares/startEnd.middleware';

/**
 * The text of an HttpException that is NOT one of our codes, as it may be logged and answered (task 32). Two of the
 * framework's own messages carry the request:
 *   * a body that is not JSON: body-parser's SyntaxError QUOTES THE BODY (Node's JSON.parse: `Unexpected token '}',
 *     "{"Email":"…","Password":"…"}" is not valid JSON`) -- a sign-in with a typo would write its password to the log;
 *   * a route that does not exist: Nest's `Cannot GET /api/v1/invites/<token>/x` names the URL as it came, token and all.
 * The first becomes a fixed sentence, the second keeps its URL through redactLocationParams. Our own codes ('100208'),
 * the maintenance message (the operator's text) and the rest pass as they are.
 */
export const redactErrorText = (message: string): string => {
    if (/\bJSON\b/.test(message) && /(is not valid JSON|in JSON at position|Unexpected (token|end|non-whitespace|number|string))/i.test(message)) {
        return 'The request body is not valid JSON.';
    }
    const route = /^Cannot ([A-Z]+) (\S+)$/.exec(message);
    if (route) return `Cannot ${route[1]} ${redactLocationParams(route[2])}`;
    return message;
};

// NOTHING FROM THE REQUEST OR THE RESPONSE IS WRITTEN TO DISK HERE (2026-10-06).
//
// This filter used to dump, for every error a procedure returned, the whole
// request body into logs/requestsApi/ and the response into logs/responsesApi/,
// one file per request, never deleted (`directorys.saveErrors`). A wrong password
// is such an error (100208), so every failed sign-in wrote the e-mail and the
// password as typed, in plain text, to the server's disk -- and sign-up, password
// change and profile saves did the same. The sibling project found it in its own
// copy of this filter; this one had it too. The dump is gone with its three config
// keys; what remains is the error code in the ordinary log, which is all anyone
// ever read it for. bin/cleanLogs.sh deletes the old folders.
@Catch()
export class AllExceptionFilter implements ExceptionFilter {

    constructor(
        private readonly httpAdapterHost: HttpAdapterHost,
        @Inject(ErrorCodeService) private errorCodeService: ErrorCodeService,
    ) { }
    private readonly logger = new Logger('AllExceptions');


    catch(exception: unknown, host: ArgumentsHost): void {

        const { httpAdapter } = this.httpAdapterHost;

        const ctx = host.switchToHttp();
        const res = ctx.getResponse<Response>();
        const requestID = String(res.locals.requestID);

        const httpStatus =
            exception instanceof HttpException
                ? exception.getStatus()
                : HttpStatus.INTERNAL_SERVER_ERROR;

        const message =
            exception instanceof HttpException
                ? redactErrorText(exception.message)
                : '';

        // The URL as every log has it (task 32, weAndMe's task 37 from tempoLab): a token in a path (/invites/<token>,
        // /verifyemail/<uuid>, /public/slips/<token>) or in a query string (?token=, ?PushToken=, ?email=) is cut, in the
        // UNHANDLED line below AND in the answer's `path` -- no client reads it, and an answer is logged by whatever
        // carries it (a proxy, a client's error report).
        const pathReq = redactLocationParams(String(httpAdapter.getRequestUrl(ctx.getRequest())));

        let responseBody = {
            requestID,
            statusCode: httpStatus,
            timestamp: new Date().toISOString(),
            path: pathReq
        }
        if (exception instanceof HttpException) {
            const additionToBody: { message: string; descMessage: string; params?: Record<string, string> } = {
                message: message,
                descMessage: this.errorCodeService.giveMeMessage(message)
            }
            // A refusal that names something (CodedException, task 71): its params fill the text's {{…}} in the clients.
            if (exception instanceof CodedException) additionToBody.params = exception.params;
            responseBody = Object.assign(responseBody, additionToBody);
            // The code and its description only -- never the request body.
            const kind = (Number(message) < 10000 || Number(message) > 100000) ? 'SystemError' : 'ValidError';
            this.logger.log({ requestID, message: `|${kind}=` + JSON.stringify(additionToBody) });
        } else {
            // Anything that is not an HttpException is a bug: a TypeError in a
            // service, a mysql2 error that escaped procedureExecute. It used to be
            // answered with a bare 500 and logged NOWHERE, so the only trace of a
            // crash was a user saying something did not work. The error and its
            // stack, never the request; the URL redacted above.
            const err = exception instanceof Error ? exception : new Error(String(exception));
            this.logger.error({ requestID, message: `|UNHANDLED ${pathReq}: ${err.message}`, stack: err.stack });
        }

        httpAdapter.reply(ctx.getResponse(), responseBody, httpStatus);
    }

}

// EXAMPLE catch only HTTPEXCEPTION!!!
// import { ExceptionFilter, Catch, ArgumentsHost, HttpException, Inject } from '@nestjs/common';
// import { Request, Response } from 'express';
// import { ErrorCodeService } from './errorCode.service';
// @Catch(HttpException)
// export class HttpExceptionFilter implements ExceptionFilter {
//     constructor(
//         @Inject(ErrorCodeService) private errorCodeService: ErrorCodeService
//     ) { }
//     catch(exception: HttpException, host: ArgumentsHost) {
//         const ctx = host.switchToHttp();
//         const response = ctx.getResponse<Response>();
//         const request = ctx.getRequest<Request>();
//         const status = exception.getStatus();
//         const message = exception.message;
//         response
//             .status(status)
//             .json({
//                 statusCode: status,
//                 timestamp: new Date().toISOString(),
//                 path: request.url,
//                 message: message,
//                 descMessage: this.errorCodeService.giveMeMessage(message)
//             });
//     }
// }

