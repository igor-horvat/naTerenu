import { IsUUID } from 'class-validator';

export class OnlyUuidDto {
    @IsUUID(4, { message: '40401' })
    Uuid!: string;
}
