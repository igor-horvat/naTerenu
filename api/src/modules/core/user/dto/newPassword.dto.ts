import { Validate, IsUUID } from 'class-validator';
import { CustomPassword } from '../../../../common/validation';

export class NewpasswordDto {
    @IsUUID(4, { message: '40401' })
    Uuid!: string;

    @Validate(CustomPassword, { message: '40402' })
    Password!: string;
}
