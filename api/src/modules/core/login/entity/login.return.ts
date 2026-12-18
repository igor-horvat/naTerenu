import { Expose, Exclude } from 'class-transformer';

@Exclude()
export class LoginReturn {
    @Expose() Token!: string;
    @Expose() UserID!: number;
    @Expose() Email!: string;
    @Expose() Name!: string;
    @Expose() Surname!: string;
    @Expose() ThemeID!: number;
    @Expose() LangID!: number;
    @Expose() LangISO!: number;
    @Expose() Role!: number;
    @Expose() Message!: string;
}
