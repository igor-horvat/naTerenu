import { HttpStatus } from '@nestjs/common';

/**
 * The HTTP status of a procedure's exit code (procedureExecute). Every code is 406 (the rule ported from weAndMe),
 * EXCEPT the ACCESS refusals, which are 403 (task 02: "a coach of club A gets 403 on club B"; mojaRunda's rule): the
 * caller has no role or link there that allows it. The body is the code either way, and the clients read the code.
 *   117001  no such club, or not yours (the same answer: nobody learns a club exists)
 *   117002  your role in this club does not allow it
 *   117005  no club role in that club ("Klub" mode)
 *   117012  no such club role (or one of a club that is not yours)
 *   117106  you may not revoke that invitation
 *   117301  no such person, or not yours
 *   117302  only a guardian may do that (you are a helper)
 *   117304  a guardian cannot remove another guardian
 *   117305  no such guardian link (or not of a child of yours)
 *   117501  no such member, or not of a club / a group of yours, or not yours as a parent (task 08)
 *   117513  the members list is for members of full age
 *   117525  no such import of a club of yours (task 09)
 *   117601, 117606, 117608, 117609, 117616  no such fee plan / charge run / run line / charge / fee rule of a club of yours (task 12)
 *   117701, 117702, 117712  the calendar (task 16): not your groups' events, no such event, not yours to answer for
 *   118062, 118065, 118071  courts and booking (task 70): not yours to book for (a helper, another family), no such booking
 *                    for you, no such period or block of a club of yours
 *   118081          court prices (task 71): no such price rule of a club of yours
 *   118090, 118096, 118101, 118103  private lessons (task 72): no such slot, lesson or pack for you; not yours to book for
 *   118106, 118109, 118116  the ladder (task 73): not yours to act for (a helper, another family), no such ladder or challenge for you
 *   118128, 118130, 118134, 118138, 118147  tournaments (task 74): no such tournament / event / match for you, not yours to enter or
 *                    to answer for (a helper, another family)
 *   118162, 118163, 118170, 118176, 118183  family fees (task 77): not a member you pay for, no such family slip / instalment
 *                    request / refund / group payment for you
 *   118186, 118187  the membership card (task 78): no such card or member for you; a printed card is not a helper's
 *   118191, 118193, 118212  a team's matches (task 79): no such match for you; not the team's coach or the board; not yours (the
 *                    season's record, the fixtures, the age limit)
 *   118222, 118223, 118225, 118226, 118231, 118236, 118239  votes (task 80): the president types the statute's rules; another board
 *                    member confirms; the board only; the president or the secretary; no such vote for you; an objection is the
 *                    member's or a parent's; no such objection for you
 *   118253, 118258  binding votes (task 81): not yours to cast (a member for themself, a full guardian for a child); no such file
 *   118266, 118267, 118287, 118291  sessions (task 82): not the session's desk; no such session, proxy or filing for you
 *   118301, 118302, 118303, 118305, 118321, 118326, 118335  volunteers (task 83): not the board; no such action, volunteer,
 *                    sign-up / hours or confirmation for you; a helper signs no child up; not yours to confirm
 *   117871 … 117882  medical data (task 20): a role without medical rights, a helper, no such exam, the log is the
 *                    president's, no such group / event of yours
 *   117891 … 117909  the coach register and criminal-record data (task 21): 117891 "not found" to every role but the
 *                    president (and the secretary with the club's switch); the bans the president's (117892)
 *   117921          the treasury (task 22): no such entry / account / attachment of a club of yours
 *   117991, 117992  the obligations list (task 25): not the board, no such obligation for your role
 *   117961 … 117987  Glas kluba (task 24): polls -- a role that asks nobody, a coach's own groups, no such poll for you, not its
 *                    manager; decisions -- only the president / secretary enter, no such decision / attachment for you, the board exports
 *   117801 … 117841  the chat (task 18): not in that conversation -- also the board, also our admin (rule 9) --, and the
 *                    safeguarding matters of somebody who is not the club's contact or president
 */
export const FORBIDDEN_EXIT_CODES: ReadonlySet<number> = new Set([117001, 117002, 117005, 117012, 117106, 117301, 117302, 117304, 117305, 117501, 117513, 117525,
    117601, 117606, 117608, 117609, 117616,
    // task 14: no such statement, bank line or payment of a club of yours
    117631, 117635, 117642,
    // task 15: no such reminder pause of a club of yours
    117661,
    // task 16: not your groups' events; no such event of a club of yours; not yours to answer for (or not on its list)
    117701, 117702, 117712,
    // task 17: not a sheet of your groups; not your groups' numbers
    117721, 117728,
    // task 18, the chat: not in that conversation (rule 9), not a picture / message you can see, only staff, not your groups'
    // player, no such report / kept copy / concern, not in that club, not the safeguarding contact or the president, not the
    // group's coach
    117801, 117812, 117816, 117823, 117829, 117832, 117833, 117835, 117837, 117838, 117839, 117841,
    117851, 117852, 117856, 117857, 117859, 117860, 117861,
    // task 20, medical data: your club role does not see it (the treasurer, a team manager), a helper does not, no such exam of
    // a member you see, the sensitive-data log is the president's, no such group / event of a club of yours
    117871, 117872, 117875, 117878, 117881, 117882,
    // task 21, the coach register and criminal-record certificates: "not found" (your role does not see criminal-record data:
    // everybody but the president, and the secretary without the club's switch), only the president bans, not a person of the
    // club, no such check / ban, no such coach, only a coach proposes for themself, no such proposal, only the board keeps the
    // register
    117891, 117892, 117893, 117894, 117904, 117906, 117907, 117909,
    // task 22, the treasury: no such entry, account or attachment of a club of yours
    117921,
    // task 24, Glas kluba: a role that asks nobody, a coach's own groups only, no such poll for you, not its manager; only the
    // president / secretary enter decisions, no such decision for you, only the board exports, no such attachment for you
    117961, 117962, 117966, 117967, 117976, 117977, 117978, 117987,
    // task 25, the obligations list: Obveze is the board's; no such obligation for your role
    117991, 117992,
    // task 26, data rights and the club's exit: only a president exports or closes a club; no such export of a club of yours
    118001, 118003, 118011,
    115674,
    // task 70: not yours to book for; no such booking for you; no such period or block of a club of yours
    118062, 118065, 118071,
    // task 71: no such price rule of a club of yours
    118081,
    // task 72: no such slot / lesson / pack for you; not yours to book a lesson for (a helper, another family)
    118090, 118096, 118101, 118103,
    // task 73: not yours to act for on a ladder (a helper, another family); no such ladder / challenge for you
    118106, 118109, 118116,
    // task 74: no such tournament / event / match for you; not yours to enter or to answer a partner's entry for
    118128, 118130, 118134, 118138, 118147,
    // task 77: not yours to pay for; no such family slip / instalment request / refund / group payment for you
    118162, 118163, 118170, 118176, 118183,
    // task 78: no such card or member for you; a printed card is not a helper's to make or cancel
    118186, 118187,
    // task 79: no such match for you; not the coach or the board; the season, the fixtures, the age limit not yours
    118191, 118193, 118212,
    // task 80: the board only; the president types; another board member confirms; the president or the secretary; no such vote /
    // objection for you; a member for themself or a parent for a child
    118222, 118223, 118225, 118226, 118231, 118236, 118239,
    // task 81: not yours to cast; no such file of a vote for you
    118253, 118258,
    // task 82: not the session's desk; no such session, proxy or filing for you
    118266, 118267, 118287, 118291,
    // task 83: not the board; no such action / volunteer / sign-up / confirmation for you; a helper; not yours to confirm
    118301, 118302, 118303, 118305, 118321, 118326, 118335]);

export const exitCodeStatus = (code: number): HttpStatus =>
    FORBIDDEN_EXIT_CODES.has(Number(code)) ? HttpStatus.FORBIDDEN : HttpStatus.NOT_ACCEPTABLE;
