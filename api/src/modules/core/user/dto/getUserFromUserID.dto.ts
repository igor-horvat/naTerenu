import { Type } from "class-transformer";
import { IsDefined, IsInt, Min } from "class-validator";

export class GetUserFromUserIDDto {

    // A path parameter arrives as a string: without the conversion every call was refused with 40303 (task 19).
    @Type(() => Number)
    @IsDefined({ message: '40301' })
    @IsInt({ message: '40302' })
    @Min(1, { message: '40303' })
    UserID!: number;
}
