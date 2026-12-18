/**
 * The i18n keys of the API's words, spelled out so the code scan (bin/CheckI18nCodeKeys.sh)
 * sees every one: a key built at run time is invisible to it.
 */
export const RELATION_KEY: Record<string, string> = {
    mother: 'app:relation.mother',
    father: 'app:relation.father',
    legal_guardian: 'app:relation.legal_guardian',
    grandmother: 'app:relation.grandmother',
    grandfather: 'app:relation.grandfather',
    other: 'app:relation.other',
};

/** "Ja sam: mama / tata / skrbnik / …" (the first person, for the forms' chips). */
export const LEVEL_KEY: Record<string, string> = {
    full: 'app:level.full',
    helper: 'app:level.helper',
};

export const ROLE_KEY: Record<string, string> = {
    president: 'app:role.president',
    treasurer: 'app:role.treasurer',
    secretary: 'app:role.secretary',
    coach: 'app:role.coach',
    team_manager: 'app:role.team_manager',
};

export const CLUB_STATUS_KEY: Record<string, string> = {
    requested: 'app:clubStatus.requested',
    setup: 'app:clubStatus.setup',
    active: 'app:clubStatus.active',
    paused: 'app:clubStatus.paused',
    closed: 'app:clubStatus.closed',
};

/** A member's category (ClubMembers.Category; task 08). */
export const CATEGORY_KEY: Record<string, string> = {
    active: 'app:category.active',
    supporting: 'app:category.supporting',
    honorary: 'app:category.honorary',
    executive: 'app:category.executive',
};

/** A member's contact as the club has it: a guardian's relation, or the adult member themself. */
export const CONTACT_RELATION_KEY: Record<string, string> = {
    mother: 'app:contactRelation.mother',
    father: 'app:contactRelation.father',
    legal_guardian: 'app:contactRelation.legal_guardian',
    grandmother: 'app:contactRelation.grandmother',
    grandfather: 'app:contactRelation.grandfather',
    other: 'app:contactRelation.other',
    self: 'app:contactRelation.self',
};

/** A group's coach: main / assistant; a team manager by the role. */
export const COACH_KIND_KEY: Record<string, string> = {
    main: 'app:coachKind.main',
    assistant: 'app:coachKind.assistant',
    team_manager: 'app:coachKind.team_manager',
};

/** Whose membership a row of "Članstva" is (MyMembership.Level). */
export const MEMBERSHIP_LEVEL_KEY: Record<string, string> = {
    own: 'app:memberships.own',
    full: 'app:memberships.child',
    helper: 'app:memberships.helper',
};

/** An adult of a member as the membership screen lists them (task 10): the relation, or the member's own account. */
export const ADULT_RELATION_KEY: Record<string, string> = {
    ...RELATION_KEY,
    self: 'app:contactRelation.self',
};

/** A request I sent the club (task 10): its state. */
export const REQUEST_STATUS_KEY: Record<string, string> = {
    open: 'app:membership.requestStatus.open',
    accepted: 'app:membership.requestStatus.accepted',
    refused: 'app:membership.requestStatus.refused',
    withdrawn: 'app:membership.requestStatus.withdrawn',
};

/** The statutory fields a correction may name (task 10). */
export const CORRECTION_FIELD_KEY: Record<string, string> = {
    Name: 'app:membership.field.Name',
    Surname: 'app:membership.field.Surname',
    Oib: 'app:membership.field.Oib',
    BirthDate: 'app:membership.field.BirthDate',
};
