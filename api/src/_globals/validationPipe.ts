import { HttpException, HttpStatus, ValidationError, ValidationPipe } from '@nestjs/common';

/**
 * THE GLOBAL VALIDATION PIPE (main.ts -> GlobalController.setGlobalPipes), in its own
 * file so a spec can run a body through exactly what the server runs
 * (validationPipe.spec.ts). Moved out of globals.controller.ts on 2026-11-20 (task 30,
 * weAndMe's file from its tasks 30 and 34): an unknown property is 4041 at any depth,
 * and any other failure is the DTO's own code at any depth, the first one depth first.
 * Na Terenu's inline pipe already walked every level; the behaviour is the same.
 */
export function globalValidationPipe(): ValidationPipe {
    return new ValidationPipe({
        // whitelist strips properties no DTO declares; forbidNonWhitelisted
        // makes their PRESENCE an error instead. Without the second one a client
        // can send a field for months while nothing stores it, and nothing
        // anywhere says so -- the request succeeds and the data evaporates.
        //
        // The pipe reads class-validator metadata, which only a DTO *class* has:
        // an inline `@Body() b: { x: number }` carries none, so the pipe sees an
        // object with no known properties and rejects every request to it. Every
        // write endpoint therefore needs a real DTO class (checked in weAndMe across
        // all controllers on 2026-09-21, before the port).
        whitelist: true,
        forbidNonWhitelisted: true,
        // validationError.target: true,
        // validationError.value: true,
        // disableErrorMessages: true,
        stopAtFirstError: true,
        transform: true,
        exceptionFactory: (errors: ValidationError[]) => {
            let customMess = '4000';

            // forbidNonWhitelisted reports an unknown property through
            // `whitelistValidation`, whose constraint text is a raw English
            // sentence ("property MapType should not exist"). Every other error
            // in this API is a NUMBER -- the clients look the message up in
            // their errorcode.* i18n bundle and only accept /^\d+$/ -- so
            // letting that sentence through would reach a user untranslated,
            // in English, naming an internal field. 4041 instead.
            //
            // At EVERY depth, not just the top: a stray key inside `items[0]`
            // arrives as errors[0].children[0].children[0].constraints, and
            // checking only the top level let the raw sentence through for any
            // nested payload (the sibling project found this the hard way).
            const hasUnknownProp = (list: ValidationError[] | undefined): boolean =>
                (list ?? []).some((e) =>
                    (e.constraints !== undefined
                        && Object.prototype.hasOwnProperty.call(e.constraints, 'whitelistValidation'))
                    || hasUnknownProp(e.children));
            if (hasUnknownProp(errors)) {
                throw new HttpException('4041', HttpStatus.NOT_ACCEPTABLE);
            }

            // The DTO's own code: the first constraint at ANY depth, depth first, in the
            // DTO's order of fields and the array's order (an item of a list in the body
            // is two levels down; a list inside that item, four).
            const firstMessage = (list: ValidationError[] | undefined): string | undefined => {
                for (const e of list ?? []) {
                    if (e.constraints !== undefined) {
                        const first = Object.values(e.constraints)[0];
                        if (first !== undefined) return String(first);
                    }
                    const deeper = firstMessage(e.children);
                    if (deeper !== undefined) return deeper;
                }
                return undefined;
            };
            customMess = firstMessage(errors) ?? customMess;
            throw new HttpException(customMess, HttpStatus.NOT_ACCEPTABLE);
        }
    });
}
