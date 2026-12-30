import type { MyCardMember } from '@library/services/cardsService';
import { appCode } from './cardCode';
import type { ToneKind } from './tone';

/**
 * MOJE › ČLANSKA ISKAZNICA (PLAN §4.23 steps 1-3; task 78), pure: the list of my cards (mine first, then my children's), a
 * card's page -- the name, the photo if one was chosen on this phone, the club, the category, the season, the groups, THE CODE
 * that changes every 30 seconds, and when the card was last refreshed --, and what its Više offers whom.
 *   * The code is made on the phone (utils/cardCode.ts) with the API's clock (`offsetMs`); 'O' when the card was opened FROM THE
 *     PHONE'S COPY (no fresh read in this opening): the coach's phone accepts it with a mark.
 *   * A helper (the grandmother) holds the card but sees no member number and no category (the API sends none), prints and
 *     cancels nothing, adds no photo.
 */
export type CardState = 'ready' | 'paused' | 'none';
export const cardState = (m: MyCardMember): CardState => (m.card ? 'ready' : m.ClubStatus === 'paused' ? 'paused' : 'none');
export const CARD_STATE_KEY: Record<CardState, string> = { ready: 'cards.stateReady', paused: 'cards.statePaused', none: 'cards.stateNone' };

export const CATEGORY_KEY: Record<string, string> = {
    active: 'cards.category.active', supporting: 'cards.category.supporting', honorary: 'cards.category.honorary', executive: 'cards.category.executive',
};

/** A row of the list: the name, the club and the groups, the state. */
export function cardRow(m: MyCardMember): { title: string; line: string; valueKey: string; tone: ToneKind | null } {
    const st = cardState(m);
    return {
        title: `${m.Name} ${m.Surname}`.trim(),
        line: [m.ClubName, m.Groups].filter(Boolean).join(' · '),
        valueKey: CARD_STATE_KEY[st],
        tone: st === 'ready' ? null : 'warn',
    };
}

/** The list's answer: how many cards are ready. */
export function cardsAnswer(members: readonly MyCardMember[] | undefined): { key: string; n: number } {
    const list = members ?? [];
    if (list.length === 0) return { key: 'cards.answerNone', n: 0 };
    return { key: 'cards.answerSome', n: list.filter((m) => m.card).length };
}

/** The card's lines to read (Facts), as [label key, value]; the member number and the category only where the API sent them. */
export function cardFacts(m: MyCardMember): Array<[string, string]> {
    const out: Array<[string, string]> = [['cards.factClub', m.ClubName]];
    if (m.Groups) out.push(['cards.factGroups', m.Groups]);
    if (m.Season) out.push(['cards.factSeason', m.Season]);
    if (m.Category) out.push(['cards.factCategory', CATEGORY_KEY[m.Category] ?? m.Category]);
    if (m.MemberNo !== null && m.MemberNo !== undefined) out.push(['cards.factMemberNo', String(m.MemberNo)]);
    return out;
}

/** The code on the screen now (with the API's clock), or null when there is no app card. */
export const cardCodeAt = (m: MyCardMember, phoneMs: number, offsetMs: number, offline: boolean): string | null =>
    (m.card ? appCode(m.card.Ref, m.card.Key, phoneMs + offsetMs, offline) : null);

/** "Osvježeno upravo" · "Osvježeno prije 12 min" · "Osvježeno 26. 12. u 17:05" (the copy on the phone, when it was read). */
export function refreshedLine(refreshedAt: number, phoneMs: number): { key: string; vars: Record<string, string | number> } {
    if (!refreshedAt) return { key: 'cards.refreshedNever', vars: {} };
    const min = Math.floor((phoneMs - refreshedAt) / 60_000);
    if (min < 1) return { key: 'cards.refreshedNow', vars: {} };
    if (min < 60) return { key: 'cards.refreshedMin', vars: { n: min } };
    const d = new Date(refreshedAt);
    const pad = (n: number) => String(n).padStart(2, '0');
    return { key: 'cards.refreshedAt', vars: { day: `${String(d.getDate())}. ${String(d.getMonth() + 1)}.`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` } };
}

/** Više on a card's page: whose rows (the API's CanPrint = own or a parent; a helper none). */
export function cardMore(m: MyCardMember, online: boolean): { print: boolean; cancelPrinted: boolean; renew: boolean; photo: boolean } {
    const mayPrint = m.CanPrint === 1 && m.ClubStatus === 'active';
    return {
        print: mayPrint && online,
        cancelPrinted: m.CanPrint === 1 && !!m.printed && online,
        renew: m.CanPrint === 1 && !!m.card && m.ClubStatus === 'active' && online,
        photo: m.Level === 'own' || m.Level === 'full',
    };
}

/** A day the API sent ('YYYY-MM-DD…') in words: "27. 12. 2026." */
export const cardDay = (iso: string): string => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
    return m ? `${String(Number(m[3]))}. ${String(Number(m[2]))}. ${m[1]}.` : '';
};

/** The printed card's PDF on the phone: "Iskaznica Luka H. 2.pdf". */
export const cardPdfName = (m: Pick<MyCardMember, 'Name' | 'Surname'>, printNo: number): string =>
    `Iskaznica ${m.Name} ${m.Surname.charAt(0)}. ${String(printNo)}.pdf`.replace(/[\\/:*?"<>|]+/g, '');

export const CARDS_WHAT_IS = ['cards.whatIs1', 'cards.whatIs2', 'cards.whatIs3', 'cards.whatIs4'] as const;
