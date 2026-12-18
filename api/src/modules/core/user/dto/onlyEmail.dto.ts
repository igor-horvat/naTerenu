import { IsEmail } from 'class-validator';

export class OnlyEmailDto {
    @IsEmail(undefined, { message: '40201' })
    Email!: string;
}
