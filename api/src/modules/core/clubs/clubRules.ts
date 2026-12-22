/**
 * The club rules in one readable place (PLAN §1.4, §2.1, §3.1, §5.3). THE PROCEDURES DECIDE -- every one takes the
 * caller's UserID and asks ClubAccessGet, ClubWriteCheck and ClubSendCheck -- and these constants say the same thing
 * for the DTOs, the screens and the specs (clubs.spec.ts checks that the procs and this file agree).
 */

/** A role per (user, club): ClubRoles.Role. Several rows per user in one club. */
export const CLUB_ROLES = ['president', 'treasurer', 'secretary', 'coach', 'team_manager'] as const;
export type ClubRole = (typeof CLUB_ROLES)[number];

/** The board: roles that cover the whole club. */
export const BOARD_ROLES: readonly ClubRole[] = ['president', 'treasurer', 'secretary'];
/** The roles that name the groups they cover (GroupCoaches). */
export const GROUP_ROLES: readonly ClubRole[] = ['coach', 'team_manager'];

/** What the caller is in a club (ClubAccessGet's answer). */
export interface ClubAccess {
    isPresident: boolean;
    isTreasurer: boolean;
    isSecretary: boolean;
    isCoach: boolean;
    isTeamManager: boolean;
}

export const hasAnyRole = (a: ClubAccess): boolean => a.isPresident || a.isTreasurer || a.isSecretary || a.isCoach || a.isTeamManager;
export const isBoard = (a: ClubAccess): boolean => a.isPresident || a.isTreasurer || a.isSecretary;

/**
 * WHO MAY GIVE WHICH ROLE (PLAN §2.1's table; ClubRoleInvite, ClubRoleRemove, InviteRevoke):
 *   president                our admin at onboarding, then another president
 *   treasurer, secretary     the president
 *   coach, team_manager      the president or the secretary, per group
 */
export function canGiveRole(who: Pick<ClubAccess, 'isPresident' | 'isSecretary'>, role: string): boolean {
    if (!(CLUB_ROLES as readonly string[]).includes(role)) return false;
    if (who.isPresident) return true;
    if (who.isSecretary) return role === 'coach' || role === 'team_manager';
    return false;
}

/** Does this role need groups? A coach's and a team manager's role names at least one group of the club. */
export const needsGroups = (role: string): boolean => role === 'coach' || role === 'team_manager';

/** May this caller make the club their active club ("Klub" mode)? Any club role, and not a closed club. */
export const canBeActiveClub = (a: ClubAccess, status: ClubStatus): boolean => hasAnyRole(a) && status !== 'closed';

/** Club statuses (PLAN §1.4, §3.1). */
export const CLUB_STATUSES = ['requested', 'setup', 'active', 'paused', 'closed'] as const;
export type ClubStatus = (typeof CLUB_STATUSES)[number];

/**
 * The steps our admin may take with the status switch (AdminClubStatusSet). Closed is final. A REQUESTED club has no
 * step here: it is approved (-> setup) or refused (deleted) through its request (AdminClubRequestApprove / Refuse).
 * Every step to `active` also needs the onboarding checklist's ● lines green (117025; onboardingRules.ts).
 */
export const STATUS_STEPS: Readonly<Record<ClubStatus, readonly ClubStatus[]>> = {
    requested: [],
    setup: ['active', 'paused', 'closed'],
    active: ['paused', 'closed'],
    paused: ['setup', 'active', 'closed'],
    closed: [],
};
export const canSwitchStatus = (from: ClubStatus, to: ClubStatus): boolean => STATUS_STEPS[from].includes(to);

/**
 * THE CLUB-STATUS GUARD (ClubWriteCheck): `closed` takes no writes (117003), `paused` is read-only (117004); every
 * other status may be written. 0 = write.
 */
export const writeRefusal = (status: ClubStatus): 0 | 117003 | 117004 =>
    status === 'closed' ? 117003 : status === 'paused' ? 117004 : 0;

/**
 * "MAY THIS CLUB SEND?" (ClubSendCheck): to its STAFF (invitations to a club role) in setup and active; to PARENTS
 * (claim invitations, slips, reminders, announcements) only in active -- a club in setup sends nothing to parents
 * (117009). Closed and paused send nothing.
 */
export function sendRefusal(status: ClubStatus, audience: 'staff' | 'parents'): 0 | 117003 | 117004 | 117009 {
    if (status === 'closed') return 117003;
    if (status === 'paused') return 117004;
    if (status === 'active') return 0;
    if (status === 'setup' && audience === 'staff') return 0;
    return 117009;
}

/** The tax profile (PLAN §3.1 step 2). */
export const LEGAL_FORMS = ['udruga', 'sdd', 'doo', 'obrt', 'ustanova'] as const;
export type LegalForm = (typeof LEGAL_FORMS)[number];
export const BOOKKEEPING = ['single', 'double'] as const;
export type Bookkeeping = (typeof BOOKKEEPING)[number];

export interface TaxProfile { legalForm: LegalForm; inVat: boolean; profitTaxPayer: boolean; bookkeeping: Bookkeeping }

/** "The plain case": an udruga outside VAT with no profit tax -- everything in the first version works. */
export const isPlainCase = (t: Pick<TaxProfile, 'legalForm' | 'inVat' | 'profitTaxPayer'>): boolean =>
    t.legalForm === 'udruga' && !t.inVat && !t.profitTaxPayer;

/** The two books (cash book, receipts and expenditures) are single-entry books: offered only with single-entry bookkeeping. */
export const offersBooks = (t: Pick<TaxProfile, 'bookkeeping'>): boolean => t.bookkeeping === 'single';

/** Every money screen carries "Na Terenu ne izdaje fiskalizirane račune ni eRačune" unless the club is the plain case. */
export const needsFiscalNotice = (t: Pick<TaxProfile, 'legalForm' | 'inVat' | 'profitTaxPayer'>): boolean => !isPlainCase(t);

/**
 * WHAT THE TAX PROFILE SWITCHES (PLAN §3.1 step 2) -- THE ONE FUNCTION the later tasks call (the procs' twin is
 * ClubTaxSwitchesGet; ClubGet hands its answer to the board as `tax`):
 *   plainCase     an udruga outside VAT that pays no profit tax: everything in the first version works
 *   offersBooks   the two books (knjiga blagajne, knjiga primitaka i izdataka) are single-entry books: with
 *                 double-entry bookkeeping the treasury entries and the exports work and the books are NOT offered
 *   fiscalNotice  in VAT, a profit-tax payer, or not an udruga: the club uses everything, and every money screen
 *                 carries FISCAL_NOTICE (the fiscal module is Phase 4)
 */
export interface TaxSwitches { plainCase: boolean; offersBooks: boolean; fiscalNotice: boolean }
export const taxSwitches = (t: TaxProfile): TaxSwitches =>
    ({ plainCase: isPlainCase(t), offersBooks: offersBooks(t), fiscalNotice: needsFiscalNotice(t) });
/** The sentence every money screen of a club outside the plain case carries (the clients translate the fiscal notice (`srv:clubSettings.tax.fiscalNotice`; the API's `FISCAL_NOTICE`)). */
export const FISCAL_NOTICE = { hr: 'Na Terenu ne izdaje fiskalizirane račune ni eRačune.', en: 'Na Terenu issues no fiscalized receipts or e-invoices.' } as const;

/**
 * SPORTS AND WHAT THEY SWITCH ON (task 69, PLAN §4.17). A sport of the list (the Sports table, our admin's) has a KIND;
 * the kinds of a club's ACTIVE sections decide which features it is OFFERED. The president may switch an offered feature
 * off (Postavke kluba › Moduli, ClubFeatureSet); it is ON when offered, built (task 0) and not switched off.
 * THE ONE LIST IS CLUB_FEATURES: the proc ClubFeaturesFill carries the same rows between its CLUB-FEATURES markers, and
 * the library's clubsService the same function; clubFeatures.spec.ts holds the three together, sports.db.spec.ts this
 * function against the proc for every mix of kinds and switches. A task that builds a feature sets its `task` to 0 here,
 * in the proc and in the library, in the same change.
 */
export const SPORT_KINDS = ['team', 'racket', 'individual', 'other'] as const;
export type SportKind = (typeof SPORT_KINDS)[number];

export const CLUB_FEATURE_KEYS = ['courts', 'booking', 'courtPrices', 'lessons', 'ladder', 'tournaments'] as const;
export type ClubFeatureKey = (typeof CLUB_FEATURE_KEYS)[number];
export const CLUB_FEATURES: readonly { readonly key: ClubFeatureKey; readonly kinds: readonly SportKind[]; readonly task: number }[] = [
    { key: 'courts', kinds: ['racket'], task: 0 },
    { key: 'booking', kinds: ['racket'], task: 0 },
    { key: 'courtPrices', kinds: ['racket'], task: 0 },
    { key: 'lessons', kinds: ['racket'], task: 0 },
    { key: 'ladder', kinds: ['racket'], task: 0 },
    { key: 'tournaments', kinds: ['racket'], task: 0 },
];
export const isClubFeature = (key: string): key is ClubFeatureKey => CLUB_FEATURES.some((f) => f.key === key);

export interface ClubFeatureState { key: ClubFeatureKey; task: number; offered: boolean; built: boolean; enabled: boolean; on: boolean }
/**
 * Every feature of the list for one club: `kinds` are the kinds of its ACTIVE sections (repeats are fine), `off` the
 * features the president switched off (ClubFeatureSwitches with Enabled 0). In CLUB_FEATURES' order.
 */
export function clubFeatures(input: { kinds: readonly string[]; off?: readonly string[] }): ClubFeatureState[] {
    const kinds = new Set(input.kinds);
    const off = new Set(input.off ?? []);
    return CLUB_FEATURES.map((f) => {
        const offered = f.kinds.some((k) => kinds.has(k));
        const built = f.task === 0;
        const enabled = !off.has(f.key);
        return { key: f.key, task: f.task, offered, built, enabled, on: offered && built && enabled };
    });
}

/** The medical interval a new section of a sport starts with: the sport's default, or 12 (PLAN §4.11: the stricter). */
export const sportDefaultMonths = (sport: { MedicalMonths?: number | null } | null | undefined): number =>
    sport?.MedicalMonths && sport.MedicalMonths >= 1 && sport.MedicalMonths <= 24 ? sport.MedicalMonths : 12;

/** A club's plans (ClubPlans): 1 free, 2 uprava. */
export const PLAN = { free: 1, uprava: 2 } as const;

/** ClubEffectivePlanGet in one line: a free club resolves as Uprava while the beta is on; a paid plan is never touched. */
export const effectivePlan = (planID: number, betaAllFree: boolean): number => (planID === PLAN.free && betaAllFree ? PLAN.uprava : planID);

/** /k/<slug> (PLAN §1.5): 3-60 characters, lower-case letters, digits and single dashes, no dash at either end. */
export const SLUG_RE = /^(?=.{3,60}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A slug from a name: Croatian letters folded, everything else a dash ("NK Primjer Šibenik" -> "nk-primjer-sibenik"). */
export function slugOf(name: string): string {
    return name.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/\p{M}+/gu, '')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '');
}

const ROLE_LABEL: Record<ClubRole, { hr: string; en: string }> = {
    president: { hr: 'predsjednik', en: 'president' },
    treasurer: { hr: 'blagajnik', en: 'treasurer' },
    secretary: { hr: 'tajnik', en: 'secretary' },
    coach: { hr: 'trener', en: 'coach' },
    team_manager: { hr: 'voditelj ekipe', en: 'team manager' },
};
export const roleLabel = (role: string, lang: 'hr' | 'en'): string => ROLE_LABEL[role as ClubRole]?.[lang] ?? role;

/** A club's logo: JPEG, PNG or WebP, at most 5 MB. A contract's PDF: at most 20 MB. */
export const CLUB_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const CLUB_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const CONTRACT_PDF_MAX_BYTES = 20 * 1024 * 1024;
