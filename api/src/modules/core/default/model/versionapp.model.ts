import { Logger, HttpException, HttpStatus } from "@nestjs/common";
import { VersionAppEntity } from "../entity";

export class VersionAppModel {

    public static checkThisVersion(requestID: string, logger: Logger, inputData: VersionAppEntity[], checkVersion: string): void {
        logger.log({requestID, message: '|checkThisVersion ' + checkVersion });

        let minVersion = '';
        let maxVersion = '';

        for (const oneVersion of inputData) {
            if (oneVersion.Version) {
                if (minVersion === '' || this.compareVersions(oneVersion.Version, minVersion) < 0) {
                    minVersion = oneVersion.Version;
                }
                if (maxVersion === '' || this.compareVersions(oneVersion.Version, maxVersion) > 0) {
                    maxVersion = oneVersion.Version;
                }
            }
        }
        let versionAppStatus: number = 0;
        if (this.compareVersions(checkVersion, minVersion) < 0) {
            logger.log({ requestID, message: `|Version ${checkVersion} is below min allowed ${minVersion}` });
            throw new HttpException('4035', HttpStatus.PRECONDITION_REQUIRED);
        }
        else if (this.compareVersions(checkVersion, maxVersion) > 0) {
            // above every listed version: OK
            logger.log({ requestID, message: `|Version ${checkVersion} is OK maxVersion ${maxVersion}` });
        } else {

            const currentDate = new Date();

            let iFindedMyVersion = false;
            for (const oneVersion of inputData) {
                if (oneVersion.Version === checkVersion) {
                    iFindedMyVersion = true;
                    // AKO JE null onda ta verzija vazi neograniceno!
                    if (oneVersion.ExpireDate !== null) {
                        const expireDate = new Date(oneVersion.ExpireDate!);
                        if (currentDate > expireDate) {
                            versionAppStatus = 1;
                        }
                    }
                    break;
                }
            }
            if (iFindedMyVersion === false) {
                versionAppStatus = 2;
            }

            if (versionAppStatus > 0) {
                throw new HttpException('4035', HttpStatus.PRECONDITION_REQUIRED);
            } else {
                logger.log({ requestID, message: '|check OK current version' });
            }
        }
    }

    private static compareVersions(v1: string, v2: string): number {
        const a = v1.split('.').map(Number);
        const b = v2.split('.').map(Number);
        for (let i = 0; i < Math.max(a.length, b.length); i++) {
            const num1 = a[i] || 0;
            const num2 = b[i] || 0;
            if (num1 > num2) return 1;
            if (num1 < num2) return -1;
        }
        return 0;
    }

}
