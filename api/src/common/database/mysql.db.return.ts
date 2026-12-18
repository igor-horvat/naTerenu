export class ReturnData {
    exitCode: number;
    // exit_message: string;
    exitDataBr: number;
    data: unknown[][];
    empty: boolean;
    constructor(empty?: boolean) {
        this.exitCode = 0;
        // this.exit_message = '';
        this.exitDataBr = 0;
        this.data = new Array<unknown[]>();
        if (empty !== undefined) {
            this.empty = empty;
        } else {
            this.empty = false;
        }
    }
}
