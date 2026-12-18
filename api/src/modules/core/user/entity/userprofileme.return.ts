import { Expose, Exclude } from "class-transformer";
// kada se vracaju podaci korisniku u ret.entity
// onda sva polja moraju biti definirana!;
//
// Odvojeno od UserGetReturn namjerno. GET /user/:UserID smije pozvati bilo koji
// prijavljeni korisnik, pa tamo Phone i ProfilePicture nemaju sto traziti; ovo
// je vlastiti profil (/user/profile/me) i vraca tocno ona polja koja
// PUT /user/profile/me prima, da ekran moze procitati ono sto je upravo spremio.
@Exclude()
export class UserProfileMeReturn {
    @Expose() UserID!: number;
    @Expose() Email!: string;
    @Expose() Phone!: string | null;
    @Expose() Name!: string;
    @Expose() Surname!: string;
    @Expose() ProfilePicture!: string | null;
    /** Account created — the profile's "member since". */
    @Expose() FirstDate!: string | null;
    @Expose() Activity!: number;
    @Expose() Role!: number;
    @Expose() ThemeID!: number;
    @Expose() LangID!: number;
    @Expose() LangISO!: string;
}
