import { Logger, Module } from '@nestjs/common';

import { AssembliesController } from './assemblies.controller';
import { AssembliesService } from './assemblies.service';
import { VotesController } from './votes.controller';
import { VotesService } from './votes.service';
import { VotesStep } from './votes.step';
import { VotesNotifyService } from './votesNotify.service';

/**
 * Votes 1 (task 80; PLAN §4.25, §7 Phase 3): THE CLUB'S VOTING RULES FROM ITS STATUTE -- typed by the president, each with its
 * article, confirmed by a second board member --, the kinds of decision with their body, majority and secrecy (the app's defaults
 * are proposals with their source, not law), who sits on the board and the supervisory board, and A VOTE'S CALL WITH ITS VOTER ROLL
 * FROZEN (every member with or without the right and why not; corrections with a reason in the log; objections before the vote; the
 * minors' written consent). Without a statute clause for electronic voting of the body, a vote is only a consultation and says so.
 * Task 81 (PLAN §4.26): BINDING VOTES -- the proposals and the end at the call, the files before the opening, the texts locked at
 * the opening, the ballot with a receipt (public: who chose what; secret: who voted kept apart from what was chosen), the hash
 * chain and its check (voteChain.ts, bin/CheckVoteChain.js), the result after the end by the frozen rules (voteCount.ts), the
 * reminders, the register's entry; the clock is the minute job `votes` (votes.step.ts). Task 82 (PLAN §4.27): A SESSION IN THE
 * ROOM AND ONLINE (assemblies.controller.ts, AssembliesService, voteSession.ts) -- the agenda and its call, presence by the card or by
 * hand, rounds of a few minutes voted on phones and on paper, proxies, a tie or no quorum by the statute, the minutes' PDF, scan and
 * lock, the county office's list. The simple polls (Glas kluba, task 24) stay as they are.
 */
@Module({
    controllers: [AssembliesController, VotesController],
    providers: [AssembliesService, VotesService, VotesNotifyService, VotesStep, Logger],
})
export class CoreVotesModule { }
