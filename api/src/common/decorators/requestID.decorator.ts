import { Response } from 'express';
import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const RequestID = createParamDecorator(
    (_data: string, ctx: ExecutionContext) => {
        const response: Response = ctx.switchToHttp().getResponse();
        const requestID = String(response.locals.requestID);
        return String(requestID);
    }
);
