/**
 * THE CONSENT TEXTS OF A CLUB'S MEMBERS (privole; PLAN §3.3 step 3, §5.4, §10 step 3(b); task 11): what a guardian
 * reads and signs for a child on the club's sign-up form and in ☰ -> Privole -- one text per purpose, with its version.
 *
 * THESE ARE DRAFTS ("Nacrt"): written by us, not by a lawyer. `CONSENT_TEXTS_DRAFT` stays true until the lawyer's
 * texts replace them (outside step 3(b)); every screen that shows a text shows the mark.
 *
 * THIS FILE IS THE AUTHORITY, as legalVersions.ts is for the account's documents: the API serves the texts (the form,
 * Privole) and STAMPS THE VERSION into every consent row (MemberConsents.TextVersion) -- a client never sends one, so
 * an old build cannot claim consent to a text it did not show. The library carries only the list of purposes
 * (app/src/library/legal/consentPurposes.ts); `app/bin/CheckLegalVersions.sh` fails when the two lists differ.
 *
 * A NEW VERSION of a text: change the text AND its version (the date it is published). The current state of a purpose
 * stays what its newest row says; a row signed under an older version is reported as `Outdated`, and Privole asks the
 * guardian to confirm again. Never bump for a typo.
 *
 * The club is the controller of this data and the texts are in its name ({{club}} is its name); we are its processor.
 * 'rules' has no text here: the club's rules are the club's own (SignupForms.RulesText / the PDF) and their version is
 * the form's RulesVersion.
 */

/** The optional purposes, ONE SWITCH EACH, in the order the screens show them (PLAN §3.3 step 3). */
export const CONSENT_PURPOSES = ['photos_internal', 'public_web', 'social_media', 'live_stream', 'recording_archive', 'results_names'] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];
/** Required to join, and only ever confirmed: the legal-basis notice (not a consent) and the club's rules. */
export const REQUIRED_PURPOSES = ['notice', 'rules'] as const;
export type RequiredPurpose = (typeof REQUIRED_PURPOSES)[number];
/** Every value of MemberConsents.Purpose a club's form and ☰ -> Privole sign (the vote's consent is signed on its own screen). */
export const ALL_PURPOSES = [...REQUIRED_PURPOSES, ...CONSENT_PURPOSES] as const;
export type AnyPurpose = (typeof ALL_PURPOSES)[number];
/**
 * THE VOTE'S CONSENT (task 80; PLAN §4.25 step 6): A PARENT'S WRITTEN CONSENT THAT A MEMBER AGED 14-17 VOTES in the club's bodies
 * (Zakon o udrugama čl. 17(4): "pisana izjava o suglasnosti"). Not on the sign-up form and not in Privole's switches: a full
 * guardian signs it in Moje › Glasanja, only for a club whose confirmed statute lets minors vote, only for a member aged 14-17
 * (MemberConsentSet: 118241). Stored as the other consents are (MemberConsents, append-only, the version stamped here); the roll
 * reads it through MemberConsentCheck when a vote is called.
 */
export const VOTE_PURPOSES = ['minor_vote'] as const;
export type VotePurpose = (typeof VOTE_PURPOSES)[number];
/**
 * VOLUNTEERING'S CONSENT (task 83; PLAN §4.28 step 3, §9 question 35): THE LEGAL REPRESENTATIVE'S WRITTEN CONSENT TO A MINOR'S
 * VOLUNTEERING (Zakon o volonterstvu NN 58/07, 22/13, 84/21: čl. 12(1) from 15 to 18, čl. 13(2) under 15). Signed by a full guardian
 * in Moje › Volontiranje, only for a member under 18 (MemberConsentSet: 118309); the board may note a signed paper instead
 * (Volunteers.PaperConsentOn). VolunteerAgeCheck reads it through MemberConsentCheck. A DRAFT until the lawyer's text.
 */
export const VOLUNTEER_PURPOSES = ['volunteering'] as const;
export type VolunteerPurpose = (typeof VOLUNTEER_PURPOSES)[number];

export const isConsentPurpose = (v: unknown): v is ConsentPurpose => typeof v === 'string' && (CONSENT_PURPOSES as readonly string[]).includes(v);
export const isAnyPurpose = (v: unknown): v is AnyPurpose => typeof v === 'string' && (ALL_PURPOSES as readonly string[]).includes(v);

/** true until the lawyer's texts are in (PLAN §10 step 3(b)): the screens show "Nacrt" / "Draft". */
export const CONSENT_TEXTS_DRAFT = true;

/**
 * The published version of each text we write: its date. 'rules' is not here (the club's own version).
 * 2026-11-12 (task 11): the first DRAFTS. 2026-12-27 (task 80): minor_vote, a DRAFT too; (task 83) volunteering, a DRAFT.
 */
export const CONSENT_VERSIONS: Record<'notice' | ConsentPurpose | VotePurpose | VolunteerPurpose, string> = {
    notice: '2026-11-12',
    photos_internal: '2026-11-12',
    public_web: '2026-11-12',
    social_media: '2026-11-12',
    live_stream: '2026-11-12',
    recording_archive: '2026-11-12',
    results_names: '2026-11-12',
    minor_vote: '2026-12-27',
    volunteering: '2026-12-27',
};

export type ConsentLang = 'hr' | 'en';
export interface ConsentText {
    /** The line next to the switch. */
    title: string;
    /** The text that is read before signing, as paragraphs. */
    body: string[];
}

/** What every optional text ends with: revoking, and that saying no costs nothing. */
const REVOKE: Record<ConsentLang, string> = {
    hr: 'Privolu možete povući u bilo kojem trenutku u aplikaciji (Izbornik › Privole). Povlačenje vrijedi od tog trenutka i ne utječe na ono što je do tada zakonito učinjeno. Ako privolu ne date ili je povučete, dijete zbog toga ne gubi članstvo niti pravo na treninge i natjecanja.',
    en: 'You can withdraw this consent at any time in the app (Menu › Consents). The withdrawal applies from that moment and does not affect what was lawfully done before it. If you do not consent, or withdraw, the child does not lose the membership or the right to train and compete because of it.',
};

const TEXTS: Record<'notice' | ConsentPurpose | VotePurpose | VolunteerPurpose, Record<ConsentLang, ConsentText>> = {
    notice: {
        hr: {
            title: 'Obavijest o obradi osobnih podataka člana',
            body: [
                'Voditelj obrade je klub {{club}}. Aplikaciju Na Terenu klub koristi kao alat; njezin pružatelj obrađuje podatke samo po nalogu kluba (izvršitelj obrade).',
                'Podaci o članu koje upisujete u pristupnicu (ime i prezime, OIB, datum rođenja, datum pristupanja, kategorija članstva) upisuju se u popis članova koji je klub kao udruga dužan voditi prema članku 12. Zakona o udrugama. Pravna osnova te obrade je zakonska obveza kluba (članak 6. stavak 1. točka (c) Opće uredbe o zaštiti podataka), a ne privola: zato je ne možete povući, ali možete tražiti ispravak netočnih podataka.',
                'Adresa, spol, željena grupa, kontakt podaci roditelja ili skrbnika i odgovori na pitanja kluba obrađuju se radi članstva: organizacije treninga i natjecanja, obavještavanja i naplate članarine (članak 6. stavak 1. točka (b) Opće uredbe).',
                'Podatke vide samo osobe u klubu kojima su potrebni za njihovu ulogu (predsjednik, tajnik; blagajnik i treneri samo dio podataka). Klub ih ne objavljuje i ne prosljeđuje trećima, osim kada ga na to obvezuje propis (primjerice sportskom savezu radi registracije ili nadležnom tijelu).',
                'Podaci se čuvaju dok traje članstvo i nakon toga onoliko koliko klub obvezuju propisi. Imate pravo na pristup podacima, ispravak, ograničenje obrade i prigovor te pravo na pritužbu Agenciji za zaštitu osobnih podataka (azop.hr). Za ostvarivanje prava obratite se klubu.',
                'Za fotografije, objave i snimke klub traži zasebne privole, svaku za svoju svrhu. One nisu uvjet članstva.',
            ],
        },
        en: {
            title: 'Notice on the processing of the member\'s personal data',
            body: [
                'The controller is the club {{club}}. The club uses the Na Terenu app as a tool; its provider processes the data only on the club\'s instructions (a processor).',
                'The member\'s data you enter in the application (name and surname, OIB, date of birth, joining date, membership category) go into the list of members that the club, as an association, must keep under Article 12 of the Croatian Associations Act. The legal basis is the club\'s legal obligation (Article 6(1)(c) GDPR), not consent: you cannot withdraw it, but you can ask for wrong data to be corrected.',
                'The address, sex, the group wanted, the contact details of the parents or guardians and the answers to the club\'s questions are processed for the membership: organising training and competitions, informing you and collecting the fees (Article 6(1)(b) GDPR).',
                'The data are seen only by the people in the club who need them for their role (the president, the secretary; the treasurer and the coaches only a part). The club does not publish them or pass them on, except where a regulation obliges it (for example to a sports federation for registration, or to an authority).',
                'The data are kept while the membership lasts and afterwards for as long as regulations oblige the club. You have the right of access, rectification, restriction and objection, and the right to complain to the Croatian Personal Data Protection Agency (azop.hr). To use your rights, contact the club.',
                'For photographs, publications and recordings the club asks for separate consents, each for its own purpose. They are not a condition of membership.',
            ],
        },
    },
    photos_internal: {
        hr: {
            title: 'Fotografije unutar kluba (poruke i obavijesti grupe)',
            body: [
                'Pristajem da klub {{club}} fotografije na kojima je dijete (s treninga, utakmica i događanja kluba) dijeli unutar aplikacije Na Terenu: u porukama i obavijestima grupe u kojoj dijete trenira.',
                'Te fotografije vide samo treneri i voditelji te grupe, uprava kluba i roditelji ili skrbnici djece iz iste grupe. Ne objavljuju se javno.',
                REVOKE.hr,
            ],
        },
        en: {
            title: 'Photos inside the club (the group\'s messages and announcements)',
            body: [
                'I agree that the club {{club}} shares photographs showing the child (from training, matches and club events) inside the Na Terenu app: in the messages and announcements of the group the child trains in.',
                'These photographs are seen only by that group\'s coaches and team managers, the club\'s board, and the parents or guardians of the children in the same group. They are not published.',
                REVOKE.en,
            ],
        },
    },
    public_web: {
        hr: {
            title: 'Javna mrežna stranica kluba',
            body: [
                'Pristajem da klub {{club}} fotografije i videozapise na kojima je dijete objavljuje na svojoj javnoj mrežnoj stranici, uz ime i prezime djeteta kada je to uobičajeno (primjerice u izvješću s utakmice ili popisu ekipe).',
                'Ono što je objavljeno na internetu dostupno je svima. Nakon povlačenja privole klub će ukloniti objave sa svoje stranice, ali ne može ukloniti kopije koje su u međuvremenu nastale drugdje.',
                REVOKE.hr,
            ],
        },
        en: {
            title: 'The club\'s public website',
            body: [
                'I agree that the club {{club}} publishes photographs and videos showing the child on its public website, with the child\'s name and surname where that is usual (for example in a match report or a squad list).',
                'What is published on the internet is available to everybody. After a withdrawal the club removes the publications from its site, but cannot remove copies that were made elsewhere in the meantime.',
                REVOKE.en,
            ],
        },
    },
    social_media: {
        hr: {
            title: 'Društvene mreže kluba',
            body: [
                'Pristajem da klub {{club}} fotografije i videozapise na kojima je dijete objavljuje na službenim profilima kluba na društvenim mrežama (primjerice Facebook, Instagram, TikTok, YouTube).',
                'Društvene mreže vode druge tvrtke, po vlastitim pravilima, i neke od njih podatke obrađuju izvan Europske unije. Objave drugi korisnici mogu dijeliti i spremati. Nakon povlačenja privole klub će ukloniti objave sa svojih profila, ali ne može ukloniti ono što su drugi u međuvremenu podijelili ili spremili.',
                REVOKE.hr,
            ],
        },
        en: {
            title: 'The club\'s social media',
            body: [
                'I agree that the club {{club}} publishes photographs and videos showing the child on the club\'s official social media profiles (for example Facebook, Instagram, TikTok, YouTube).',
                'Social networks are run by other companies under their own rules, and some of them process data outside the European Union. Other users can share and save what is published. After a withdrawal the club removes the publications from its profiles, but cannot remove what others shared or saved in the meantime.',
                REVOKE.en,
            ],
        },
    },
    live_stream: {
        hr: {
            title: 'Prijenos utakmica uživo',
            body: [
                'Pristajem da se utakmice i natjecanja na kojima dijete nastupa prenose uživo putem interneta te da se dijete u prijenosu može vidjeti i prepoznati, uz ime, prezime i broj dresa u najavi sastava ili na semaforu.',
                'Prijenos mogu pratiti svi koji imaju poveznicu ili, ako klub tako odluči, šira javnost. Privola se odnosi na prijenose koje organizira klub {{club}}.',
                REVOKE.hr,
            ],
        },
        en: {
            title: 'Live stream of matches',
            body: [
                'I agree that the matches and competitions the child plays in are streamed live over the internet, and that the child can be seen and recognised in the stream, with the name, surname and shirt number in the line-up or on the scoreboard.',
                'The stream can be watched by everybody who has the link or, if the club so decides, by the public. The consent covers the streams organised by the club {{club}}.',
                REVOKE.en,
            ],
        },
    },
    recording_archive: {
        hr: {
            title: 'Arhiva snimki',
            body: [
                'Pristajem da klub {{club}} čuva snimke utakmica i treninga na kojima je dijete te da ih koristi za analizu igre i rad s igračima, a članovima kluba i roditeljima omogući naknadno gledanje.',
                'Snimke iz arhive vide treneri, uprava kluba te članovi i roditelji kojima klub omogući pristup. Nakon povlačenja privole klub snimke više neće prikazivati; snimku cijele utakmice na kojoj su i druga djeca možda neće moći izbrisati, ali će dijete, gdje je to izvedivo, učiniti neprepoznatljivim ili će snimku povući iz prikazivanja.',
                REVOKE.hr,
            ],
        },
        en: {
            title: 'Recording archive',
            body: [
                'I agree that the club {{club}} keeps recordings of matches and training showing the child, uses them for game analysis and work with the players, and lets the club\'s members and parents watch them later.',
                'The archive\'s recordings are seen by the coaches, the club\'s board, and the members and parents the club gives access to. After a withdrawal the club no longer shows the recordings; it may not be able to delete the recording of a whole match with other children in it, but it makes the child unrecognisable where feasible, or stops showing the recording.',
                REVOKE.en,
            ],
        },
    },
    results_names: {
        hr: {
            title: 'Rezultati i statistika s imenom i prezimenom',
            body: [
                'Pristajem da klub {{club}} javno objavljuje rezultate, sastave i statistiku (primjerice nastupe i postignute pogotke) s imenom i prezimenom djeteta.',
                'Privola se ne odnosi na objave sportskog saveza ili organizatora natjecanja: oni rezultate objavljuju prema vlastitim pravilima, a za te se objave obratite njima.',
                REVOKE.hr,
            ],
        },
        en: {
            title: 'Results and statistics with the name and surname',
            body: [
                'I agree that the club {{club}} publishes results, line-ups and statistics (for example appearances and goals) with the child\'s name and surname.',
                'The consent does not cover what a sports federation or a competition\'s organiser publishes: they publish results under their own rules, and for those publications you contact them.',
                REVOKE.en,
            ],
        },
    },
    minor_vote: {
        hr: {
            title: 'Pisana privola roditelja za glasanje maloljetnog člana',
            body: [
                'Statut kluba {{club}} dopušta da članovi od navršene 14. godine glasaju u tijelima kluba. Prema članku 17. Zakona o udrugama maloljetni član to može samo uz pisanu izjavu o suglasnosti zakonskog zastupnika.',
                'Ovom privolom kao roditelj ili skrbnik dajete suglasnost da dijete, dok je maloljetno, samo glasa u tijelima kluba kad ima pravo glasa po statutu. Privola ne daje pravo koje statut ne predviđa i nije ovlaštenje da itko glasa u ime djeteta.',
                'Popis birača zamrzava se kad je glasanje raspisano: privola dana poslije toga ne mijenja taj popis. Za već raspisano glasanje klubu se može dati prigovor na popis prije početka glasanja.',
                'Privolu možete povući u bilo kojem trenutku u aplikaciji (Moje › Glasanja). Povlačenje vrijedi za glasanja raspisana poslije toga. Ako privolu ne date ili je povučete, dijete zbog toga ne gubi članstvo niti ijedno drugo pravo u klubu.',
            ],
        },
        en: {
            title: 'A parent\'s written consent to a minor member\'s vote',
            body: [
                'The statute of {{club}} lets members aged 14 and over vote in the club\'s bodies. Under Article 17 of the Associations Act a minor member may do so only with a written statement of consent from the legal representative.',
                'With this consent, as a parent or legal guardian, you agree that while the child is a minor the child votes in the club\'s bodies when the statute gives the right to vote. It gives no right the statute does not provide for, and it lets nobody vote in the child\'s name.',
                'A voter roll is frozen when the vote is called: a consent given after that does not change it. For a vote already called, an objection to the roll can be made to the club before the vote opens.',
                'You can withdraw this consent at any time in the app (Mine › Votes). The withdrawal applies to votes called after it. If you do not consent, or withdraw, the child does not lose the membership or any other right in the club because of it.',
            ],
        },
    },
    volunteering: {
        hr: {
            title: 'Pisana suglasnost roditelja za volontiranje maloljetnika',
            body: [
                'Prema Zakonu o volonterstvu maloljetnik od navršene 15. godine smije volontirati i sklopiti ugovor o volontiranju samo uz prethodnu pisanu suglasnost zakonskog zastupnika (članak 12.), a dijete mlađe od 15 godina samo u odgoju za volontiranje, također uz pisanu suglasnost (članak 13.).',
                'Ovom suglasnošću kao roditelj ili skrbnik dajete suglasnost da dijete volontira u akcijama kluba {{club}} na koje ga prijavite vi ili se prijavi samo, i da klub s djetetom sklopi ugovor o volontiranju kad ga zakon traži. Svaku prijavu klub prihvaća zasebno.',
                'Klub djetetu smije dati samo aktivnosti primjerene dobi koje ne ugrožavaju zdravlje, razvoj ni školovanje. Maloljetnik ne volontira u akcijama s povećanim rizikom, u inozemstvu samo uz pratnju odrasle osobe, a dijete mlađe od 15 godina nikad između 23 i 6 sati.',
                'Suglasnost možete povući u bilo kojem trenutku u aplikaciji (Moje › Volontiranje). Povlačenje vrijedi od tog trenutka: dijete se više ne može prijaviti ni biti prihvaćeno na novu akciju; s akcije na koju je već prihvaćeno odjavite ga sami ili recite klubu. Dijete može odustati od volontiranja u svakom trenutku. Ako suglasnost ne date ili je povučete, dijete zbog toga ne gubi članstvo niti pravo na treninge i natjecanja.',
            ],
        },
        en: {
            title: 'A parent\'s written consent to a minor\'s volunteering',
            body: [
                'Under the Volunteering Act a minor aged 15 or over may volunteer and sign a volunteering contract only with the legal representative\'s prior written consent (Article 12), and a child under 15 only in education for volunteering, also with written consent (Article 13).',
                'With this consent, as a parent or legal guardian, you agree that the child volunteers in the actions of {{club}} that you sign the child up for or the child signs up for, and that the club signs a volunteering contract with the child when the law requires one. The club accepts each sign-up on its own.',
                'The club may give the child only tasks suited to the age that do not endanger health, development or schooling. A minor does not volunteer in actions with a higher risk, abroad only accompanied by an adult, and a child under 15 never between 23:00 and 06:00.',
                'You can withdraw this consent at any time in the app (Mine › Volunteering). The withdrawal applies from that moment: the child can no longer sign up or be accepted for a new action; take the child off an action already accepted yourself or tell the club. The child may stop volunteering at any time. If you do not consent, or withdraw, the child does not lose the membership or the right to train and compete because of it.',
            ],
        },
    },
};

/** What 'rules' shows next to its tick (the text itself is the club's). */
const RULES_TITLE: Record<ConsentLang, string> = {
    hr: 'Prihvaćam statut i pravila kluba',
    en: 'I accept the club\'s statute and rules',
};

export const consentLangOf = (v: unknown): ConsentLang => (typeof v === 'string' && v.toLowerCase().startsWith('en') ? 'en' : 'hr');

export interface ConsentTextOut { Purpose: string; Version: string; Title: string; Body: string[]; Required: 0 | 1 }

/** One text with the club's name in it. */
export function consentText(purpose: 'notice' | ConsentPurpose | VotePurpose | VolunteerPurpose, lang: ConsentLang, clubName: string): ConsentTextOut {
    const t = TEXTS[purpose][lang];
    const put = (s: string): string => s.replace(/\{\{club\}\}/g, clubName);
    return { Purpose: purpose, Version: CONSENT_VERSIONS[purpose], Title: put(t.title), Body: t.body.map(put), Required: purpose === 'notice' ? 1 : 0 };
}

/**
 * The texts a screen shows for one club: the notice, the rules' line (its version is the club's), then the optional
 * purposes THE CLUB'S FORM ASKS, in our order whatever order the club stored them in.
 */
export function consentTextsFor(asked: readonly string[], lang: ConsentLang, clubName: string, rulesVersion: string): ConsentTextOut[] {
    return [
        consentText('notice', lang, clubName),
        { Purpose: 'rules', Version: rulesVersion, Title: RULES_TITLE[lang], Body: [], Required: 1 },
        ...CONSENT_PURPOSES.filter((p) => asked.includes(p)).map((p) => consentText(p, lang, clubName)),
    ];
}

/** Every text, both languages: the spec's way in. */
export const allConsentTexts = (): typeof TEXTS => TEXTS;
