// kada je Entity full tablice onda neka polja mogu biti undefined jer se ne vracaju
export class UserEntity {
    UserID: number | undefined;
    Email: string | undefined;
    Name: string | undefined;
    Surname: string | undefined;
    Password: string | undefined;
    Salt: string | undefined;
    PassUuid: string | undefined;
    FirstDate: string | undefined;
    LastDate: string | undefined;
    Activity: number | undefined;
    RetryNr: number | undefined;
    Role: number | undefined;
    ExpireDate: string | undefined;
    ThemeID: number | undefined;
    LangID: number | undefined;
    LangISO: string | undefined;
    ManagedBy_UserID: number | undefined;
    Perm: string | undefined;

    // When using class-transformer in NestJS,
    // you don't necessarily need to use Object.assign
    // in the constructor of your entity class.
    // The purpose of Object.assign is to assign values from one or more
    // source objects to a target object.However,
    // class-transformer provides its own mechanism for
    // transforming data and populating class instances.

    // constructor(partial: Partial<UserEntity>) {
    //     Object.assign(this, partial);
    // }
}
