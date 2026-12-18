import * as winston from 'winston';
import 'winston-daily-rotate-file';

import configEnv from './configEnv';

export const configWinstonTransports = {
    console: new winston.transports.Console({
        level: 'silly',
        format: winston.format.combine(
            winston.format.timestamp({
                format: 'YYYY-MM-DD HH:mm:ss.SSS'
            }),
            // winston.format.colorize({
            //     colors: {
            //         info: 'blue',
            //         debug: 'yellow',
            //         error: 'red'
            //     }
            // }),
            winston.format.printf((info) => {
                return `${String(info.timestamp)} [${info.level}] [${Number(info.requestID) > 0 ? String(info.requestID) : '0000000'}] [${String(info.context).length > 0 ? fixContext(String(info.context)) : String(info.stack)}] ${String(info.message)}`;
            })
            // winston.format.align(),
        )
    }),
    combinedFile: new winston.transports.DailyRotateFile({
        dirname: configEnv().directorys.logsDir + getYearAndMonth(),
        filename: '%DATE%',
        extension: '.log',
        datePattern: 'YYYY-MM-DD',
        level: 'info',
    }),
    errorFile: new winston.transports.DailyRotateFile({
        dirname: configEnv().directorys.logsDir + getYearAndMonth(),
        filename: '%DATE%',
        extension: '.error.log',
        datePattern: 'YYYY-MM-DD',
        level: 'error',
    })
};




export const configWinston = {
    format: winston.format.combine(
        winston.format.timestamp({
            format: 'YYYY-MM-DD HH:mm:ss.SSS'
        }),
        winston.format.errors({ stack: true }),
        // winston.format.splat(),
        winston.format.printf((info) => {
            return '{' +
                '"timestamp": "' + String(info.timestamp) + '",' +
                '"level": "' + info.level + '",' +
                '"request": "' + (Number(info.requestID) > 0 ? String(info.requestID) : '0000000') + '",' +
                '"context": "' + (String(info.context).length > 0 ? String(info.context) : String(info.stack)) + '",' +
                '"message": "' + String(info.message) + '"}';
        }),
        // winston.format.json()
    ),
    transports: [
        configWinstonTransports.console,
        configWinstonTransports.combinedFile,
        configWinstonTransports.errorFile
    ],
    exitOnError: false
    // other options
};

function getYearAndMonth(): string {
    const dateNow = new Date();
    let returnData = dateNow.getFullYear().toString()
    const month = dateNow.getMonth() + 1;
    if (month < 10) {
        returnData += '0';
    }
    returnData += month;
    return returnData;
}

function fixContext(context: string): string {
    let returnData = context.substring(0, 15);
    if (returnData.length < 15) {
        returnData = returnData.concat('_'.repeat(15 - returnData.length));
    }
    return returnData;

}
