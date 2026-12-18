import { Validate, IsEmail, IsNotEmpty, IsOptional, IsString, MaxLength, Equals, IsIn } from 'class-validator';
import { CustomPassword, IsPhone } from '../../../../common/validation';

export class SignupDto {
    @IsEmail(undefined, { message: '40101' })
    Email!: string;

    @Validate(CustomPassword, { message: '40102' })
    Password!: string;

    // The name: the club's staff list and a child's other adults see it.
    @IsString({ message: '40113' })
    @IsNotEmpty({ message: '40113' })
    @MaxLength(50, { message: '40113' })
    Name!: string;

    @IsOptional()
    @IsString()
    @MaxLength(50)
    Surname?: string;

    // Optional. Typed any usual way ("091 234 5678"), stored in E.164 (+385912345678);
    // see common/validation/phone.ts. Not verified (no SMS), so never a login and never
    // matched against an invitation (invitations are by e-mail only, PLAN §3.2).
    @IsOptional()
    @IsPhone({ message: '40111' })
    Phone?: string;

    // Consent (DB 22): both boxes ticked, or no account. The VERSIONS are not here --
    // the API stamps the published ones (common/legal/legalVersions.ts).
    @Equals(true, { message: '115663' })
    AcceptPrivacy!: boolean;

    @Equals(true, { message: '115663' })
    AcceptTerms!: boolean;

    /** The language the form (and its links) were shown in. */
    @IsOptional()
    @IsString()
    @MaxLength(5)
    Locale?: string;

    @IsOptional()
    @IsString()
    @MaxLength(20)
    AppName?: string;
}

export class SaveConsentDto {
    @IsIn(['privacy', 'terms'], { message: '115661' })
    DocType!: 'privacy' | 'terms';

    @IsOptional()
    @IsString()
    @MaxLength(5)
    Locale?: string;

    @IsOptional()
    @IsString()
    @MaxLength(20)
    AppName?: string;
}
