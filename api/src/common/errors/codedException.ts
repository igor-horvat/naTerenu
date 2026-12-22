import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * A REFUSAL THAT NAMES SOMETHING (task 71): the code as every refusal (`message`, the clients translate it) and the `params` that
 * fill the `{{…}}` of its text -- the library's errorParams() reads them from the body (apiErrors.ts), translateErrorCode() puts
 * them in. First use: 118078 "the price rule meets {{rule}}". Only strings, never a person's contact: the body is shown and logged.
 */
export class CodedException extends HttpException {
    constructor(code: number | string, readonly params: Record<string, string>, status: HttpStatus = HttpStatus.NOT_ACCEPTABLE) {
        super(String(code), status);
    }
}
