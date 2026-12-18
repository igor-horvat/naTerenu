import { NextFunction, Request, Response } from 'express';

import { RequestCounter } from '../misc/counter';
import { zeroPad } from '../misc/stuff';

const reqCount = new RequestCounter();

// ako zelimo koristiti Functional middleware
// ali tako mora biti i napisani middleware ( bez Injectable)
export function counterMiddleware(_req: Request, res: Response, next: NextFunction): void {
    // const timeOfRequest = moment().utc().format('YYYYMMDDHHmmssSSS');
    const timeOfRequest = new Date().toISOString()

    res.locals = {
        requestID: zeroPad(Number(reqCount.counter()), 7),
        hrstart: process.hrtime(),
        timeOfReq: timeOfRequest
    };

    next();
}
