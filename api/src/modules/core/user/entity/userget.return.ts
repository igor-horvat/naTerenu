import { Expose, Exclude } from "class-transformer";
// kada se vracaju podaci korisniku u ret.entity
// onda sva polja moraju biti definirana!;
@Exclude()
export class UserGetReturn  {
    @Expose() UserID!: number;
    @Expose() Email!: string;
    @Expose() Name!: string;
    @Expose() Surname!: string;
    @Expose() Activity!: number;
    @Expose() Role!: number;
    @Expose() ThemeID!: number;
    @Expose() LangID!: number;
    @Expose() LangISO!: string;
    @Expose() Perm!: string;
}
