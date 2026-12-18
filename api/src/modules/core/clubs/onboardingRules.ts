import { LegalForm } from './clubRules';

/**
 * CLUB ONBOARDING in one readable place (PLAN §3.1, §5.3; task 07). THE PROCEDURES DECIDE (ClubRequestCreate,
 * AdminClubRequestApprove, ClubChecklistState, ClubGoActive ...); these constants say the same thing for the DTOs, the
 * screens and the specs (onboarding.spec.ts checks that the procs and this file agree).
 */

/** The role the asker of a club request says they hold: a board role (ClubRequests.RoleClaimed). */
export const REQUEST_ROLES = ['president', 'treasurer', 'secretary'] as const;
export type RequestRole = (typeof REQUEST_ROLES)[number];

/** A club request's states (ClubRequests.Status). 'withdrawn' = the asker's account was erased while it was open. */
export const REQUEST_STATUSES = ['open', 'approved', 'refused', 'withdrawn'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
/** What may happen to a request: only an open one is decided, once. */
export const canDecideRequest = (status: RequestStatus): boolean => status === 'open';
/** How many open requests one account may have (ClubRequestCreate, 117029). */
export const MAX_OPEN_REQUESTS = 3;

/** The lookup by OIB, per account (PLAN §5.3 "rate-limited per account"; 117032). */
export const LOOKUPS_PER_MINUTE = 10;

/**
 * THE ONBOARDING CHECKLIST's lines, in order (PLAN §3.1; ClubChecklistState is where they are worked out).
 * `required` = the plan's ●. `task` = the build task that brings the line (0 = built): a line whose task is not built
 * yet never blocks "go active" and shows "comes with task N". THE TASK THAT BUILDS A LINE sets `task` to 0 here and in
 * the proc.
 */
export const CHECKLIST_LINES = [
    { key: 'request', required: false, task: 0 },
    { key: 'taxProfile', required: true, task: 0 },
    { key: 'dpa', required: true, task: 0 },
    { key: 'clubData', required: true, task: 0 },
    { key: 'board', required: true, task: 0 },
    { key: 'structure', required: true, task: 0 },
    { key: 'members', required: true, task: 0 },
    { key: 'fees', required: false, task: 0 },
    { key: 'signupForm', required: false, task: 0 },
    { key: 'preview', required: false, task: 0 },
    { key: 'active', required: false, task: 0 },
] as const;
export type ChecklistKey = (typeof CHECKLIST_LINES)[number]['key'];

export interface ChecklistLine { key: string; required: boolean; task: number; done: boolean }
export type ChecklistState = 'done' | 'todo' | 'later';
/** done | todo (it can be done now) | later (its screens come with task N). */
export const lineState = (l: Pick<ChecklistLine, 'task' | 'done'>): ChecklistState => (l.done ? 'done' : l.task > 0 ? 'later' : 'todo');
/** A line stops "go active" when it is a ● line that can be checked now and is not green. */
export const lineBlocks = (l: ChecklistLine): boolean => l.required && l.task === 0 && !l.done;
/** "Go active": only from setup, and only when no line blocks (ClubGoActive, AdminClubStatusSet: 117026 / 117025). */
export const canGoActive = (status: string, lines: readonly ChecklistLine[]): boolean =>
    status === 'setup' && !lines.some(lineBlocks);

/** A sport's medical interval in months: 12 or 24, or shorter (PLAN §4.11; ClubSectionSave). */
export const MEDICAL_MONTHS_MIN = 1;
export const MEDICAL_MONTHS_MAX = 24;
export const isMedicalMonths = (n: unknown): boolean =>
    typeof n === 'number' && Number.isInteger(n) && n >= MEDICAL_MONTHS_MIN && n <= MEDICAL_MONTHS_MAX;

/** A club's places (Places.Kind). */
export const PLACE_KINDS = ['field', 'hall', 'other'] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];

/** Croatian letters folded, lower case, only letters and digits: for comparing headers and register texts. */
export const foldText = (s: string): string =>
    s.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/\p{M}+/gu, '').replace(/[^a-z0-9]+/g, '');

/**
 * The RNO register's legal-form text as OUR legal form, when it says one we know ("Udruga", "Savez udruga",
 * "Ustanova"); null = the asker picks. The register holds non-profit organisations, so an s.d.d., a d.o.o. and an
 * obrt are never found there and are typed by hand (PLAN §3.1 step 1).
 */
export function legalFormOfRno(text: string): LegalForm | null {
    const t = foldText(text);
    if (t === '') return null;
    if (t.includes('ustanov')) return 'ustanova';
    if (t.includes('udrug') || t.includes('savez') || t.includes('klub') || t.includes('drustvo')) return 'udruga';
    return null;
}

/** The RNO file: at most 30 MB; rows go to the database in chunks. */
export const RNO_FILE_MAX_BYTES = 30 * 1024 * 1024;
export const RNO_CHUNK_ROWS = 2000;
