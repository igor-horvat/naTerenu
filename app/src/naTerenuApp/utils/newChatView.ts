/**
 * Nova poruka and Novi razgovor (task 55; docs/LAYOUT-ONE-HAND.md §2 "Nova poruka", §7.1 found 2 and 4, Appendix A.17 items
 * 164–166), pure so it can be tested: what the page shows while the people load, fail or are none (it spun forever with no
 * club), the search, why each person is offered, which page a refused tap opens, and the two steps of Novi razgovor.
 *
 * WHO IS OFFERED IS THE API'S (`chat.people`, rule 5: names and why); a tap is decided by the API again (ChatDirectCheck):
 * 117806 on a minor player (who comes with a MemberID) is the three-way offer as before (rule 1: "Poruka igraču i
 * roditeljima", `chat.forMember`, staff only); 117806 for a MINOR who tapped a staff member (no MemberID on the person: the
 * refusal is about me) was a dead end and is now a page: the conversation with their parents where one with that person is on
 * their list, else the API's sentence. Every other refusal is a line, as before. Novi razgovor is staff's (`me.Staff`).
 */
import type { ChatPeople, ChatPerson } from '@library/services/chatService';
import { ROLE_KEY } from '../screens/MessagesScreen/messagesModel';

type Tr = (key: string, options?: Record<string, unknown>) => string;

/** The API's code a tap answers with an offer, not just a sentence (rule 1). */
export const MINOR_REFUSED = '117806';

/** What the page under the search shows. */
export type PeopleState = 'noClub' | 'loading' | 'failed' | 'empty' | 'list';

/**
 * §7.1 found 4: with no club (a helper, a parent whose child is in no group) the spinner never stopped. Now: no club = its
 * sentence; the read running = the spinner; a failed read = a "Pokušajte ponovno" row; none offered = the API's empty text.
 */
export const peopleState = (clubID: number, data: ChatPeople | null, failed: boolean, shown: number): PeopleState => {
    if (!clubID) return 'noClub';
    if (failed) return 'failed';
    if (!data) return 'loading';
    return shown === 0 ? 'empty' : 'list';
};

/** Lower case without the accents, so "sasa" finds "Saša" (as before). */
export const fold = (s: string): string => s.toLocaleLowerCase('hr').normalize('NFD').replace(/[̀-ͯ]/g, '');

/** The search: the name, the children's names and the groups (as before). */
export const peopleShown = (people: ChatPerson[], q: string): ChatPerson[] => {
    const needle = fold(q.trim());
    return needle ? people.filter((p) => fold(`${p.Name} ${p.Children ?? ''} ${p.Groups ?? ''}`).includes(needle)) : people;
};

/** Why a person is offered (rule 5): "predsjednik", "trener · U11", "igrač · U17 · maloljetan", "roditelj · Luka · U11". */
export const personWhy = (p: ChatPerson, t: Tr): string => {
    const parts = String(p.Roles ?? '').split(',').filter(Boolean).map((r) => (ROLE_KEY[r] ? t(ROLE_KEY[r]) : r));
    if (p.Standing === 'player') parts.push(t('chat.standing.player'));
    if (p.Children) parts.push(`${t('chat.relation.parent')} · ${p.Children}`);
    if (p.Groups) parts.push(p.Groups);
    if (Number(p.Minor) === 1) parts.push(t('chat.minor'));
    return parts.join(' · ');
};

/** Staff get the second kind, Novi razgovor (the old chips' rule: `me.Staff`). */
export const mayStartCustom = (data: ChatPeople | null): boolean => Number(data?.me.Staff ?? 0) === 1;

/** The hint over the list (rules 1 and 4, their words): staff's or everybody else's. */
export const directHintKey = (data: ChatPeople | null): string => (mayStartCustom(data) ? 'chat.directHintStaff' : 'chat.directHint');

/**
 * Which page a refused tap opens: the three-way offer (a minor player, as before), the minor's own page (I am the minor: the
 * conversation with my parents, or the API's sentence), or a line (every other refusal, as before).
 */
export const directRefusal = (errorCode: string | null | undefined, person: Pick<ChatPerson, 'MemberID'>, meMinor: boolean): 'threeWay' | 'minorToStaff' | 'line' => {
    if (String(errorCode ?? '') !== MINOR_REFUSED) return 'line';
    if (person.MemberID) return 'threeWay';
    return meMinor ? 'minorToStaff' : 'line';
};

// ---- Novi razgovor: Naziv -> the people -> Otvori ---------------------------------------------------------------------------

/** The API's lengths (117824). */
export const CUSTOM_TITLE_MIN = 2;

/** Dalje after the name: off with the API's sentence until it has 2 characters. */
export const customNameReason = (title: string): string | null => (title.trim().length >= CUSTOM_TITLE_MIN ? null : 'errorcode.117824');

/** Otvori after the people: off with its reason until somebody is picked. */
export const customPeopleReason = (picked: number[]): string | null => (picked.length > 0 ? null : 'chat.pickPeople');

/**
 * Where Nova poruka is: the first page (the people, or Novi razgovor's name), Koji klub?, Novi razgovor's people, or the page
 * a refused tap opened. Each a level over the first, so Back goes to it.
 */
export type NewChatStep = 'start' | 'club' | 'people' | 'ask';

/**
 * The conversations with parents a minor may be offered after tapping a staff member: the player conversations ('player', made
 * by staff through `chat.forMember`) of that club on the minor's list. Whether the tapped person is in one is the conversation's
 * own answer (its members); the list says nothing more (rule 9: only what I am in).
 */
export const playerConversations = <C extends { Kind: string; ClubID: number }>(conversations: readonly C[], clubID: number): C[] =>
    conversations.filter((c) => c.Kind === 'player' && c.ClubID === clubID);
