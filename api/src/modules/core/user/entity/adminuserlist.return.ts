import { Expose, Exclude } from 'class-transformer';

// One row of the platform-wide user list served to the naTerenuSrv admin console
// (GET /user/admin/list). Mirrors AdminUsersList.sql data[0].
//
// @Exclude() at class level is what keeps Password / Salt / PassUuid out of the
// response even if the proc is ever widened — only @Expose()d fields ship.
@Exclude()
export class AdminUserListReturn {
    @Expose() UserID!: number;
    @Expose() Email!: string;
    @Expose() Name!: string;
    @Expose() Surname!: string;
    @Expose() Activity!: number;
    @Expose() Role!: number;
    @Expose() LangID!: number;
    @Expose() ThemeID!: number;
    @Expose() FirstDate!: Date | null;
    @Expose() LastDate!: Date | null;
    // Set = an erased account (a tombstone).
    @Expose() DeletedAt!: Date | null;
    // When the account was created (Users.CreatedAt; the dashboard counts sign-ups by it).
    @Expose() CreatedAt!: Date | null;
    // In how many clubs the account has a club role, and to how many children it is tied.
    @Expose() ClubCount!: number;
    @Expose() ChildCount!: number;
}
