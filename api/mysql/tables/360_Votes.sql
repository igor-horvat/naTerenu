USE `naTerenu`;

-- A VOTE CALLED (task 80; PLAN §4.25 steps 2 and 5, §6 `Vote`): the call of a vote -- its NUMBER of the year ("1/2027", gapless:
-- VoteCounters), what it is about, its kind and body, and THE RULES FROZEN AT THE CALL from the club's confirmed statute version
-- (a later change of the statute changes nothing here). Its voter roll (VoteRoll) is FROZEN IN THE SAME TRANSACTION. Task 81 added
-- the proposals (VoteProposals, written at the call), the end, the notice period, the lock at the opening, the ballots, the chain and
-- the result; task 82 the assembly, proxies and the minutes (below).
--   Binding        1 = the statute lets this body vote electronically (StatuteBodies.EVote): a binding vote; 0 = A CONSULTATION
--                  ONLY (savjetovanje): every screen and paper says so and never calls its outcome a decision (Zakon o udrugama
--                  čl. 13(3); RESEARCH §5.2)
--   EVoteArticle / Majority / Quorum / QuorumArticle / Secret / TypeArticle   copied from the version at the call ('' TypeArticle =
--                  the app's proposal, not the statute's)
--   StartsAt       when the vote opens (UTC): a member may object to the roll until then
--   RollDate       the Zagreb day the roll is of (the call's day: who was a member then, their age then, the fee due before then)
--   RollSize / RollEligible   the counts at the call (the roll's rows say what they are now, after corrections)
--   Status         called | cancelled (a mistake: cancel and call again; the number stays used)
-- Task 81 (binding votes, PLAN §4.26):
--   EndsAt         when the vote closes (UTC; more than an hour after the start, at most 30 days); NULL = a vote of task 80 (no ballots)
--   NoticeDays / NoticeArticle   the body's notice period copied from the statute at the call: the start is at least that many days
--                  after the call (118246)
--   OpenedAt / ContentHash   THE LOCK: when the vote opened, and SHA-256 of the chain's `opened` Payload (the texts, options, files'
--                  fingerprints and the roll as they opened)
--   FinishedAt     when it was counted (the chain's `closed`): only then does anybody see a result or a turnout
--   RemindedAt / AutoRemindedAt   the board's last reminder (at most one in 6 hours) and the job's one reminder in the last 24 hours
--   DecisionID     the register's decision entered from it (VoteDecisionEnter; once)
-- Task 82 (the assembly in the room and online, PLAN §4.27):
--   Mode           vote    = an electronic vote of tasks 80-81 (its own start and end, voted in the app)
--                  session = A SESSION OF A BODY (sjednica: the assembly, the board, the supervisory board) in the room and, where
--                            the statute lets members take part from a distance, online: its agenda, attendance, proxies and
--                            minutes are the Assembly* tables. No ballots of its own (EndsAt NULL): StartsAt is the session's
--                            start, OpenedAt when the chair opened it, FinishedAt when it ended. Binding 1: a decision of a
--                            session is the body's decision (Zakon o udrugama cl. 13(3))
--                  round   = ONE ROUND OF VOTING ON ONE AGENDA ITEM of a session (ParentVoteID): opened by the chair for a few
--                            minutes (StartsAt = the opening, EndsAt = + the minutes), voted on the phones of those present, on
--                            paper and by proxy -- every ballot through VoteCast, ONE PER MEMBER (UK_VoteCasts_Member); its roll
--                            is the session's, who may vote is AssemblyRoundVoters, frozen at its opening
--   ParentVoteID   a round's session
--   ItemSeq / RoundNo   a round's agenda item and its number (1, 2 after a tie ...); 0 / 0 for a vote and a session: a round
--                  shares its session's number of the year (UK_Votes_No)
--   Status         + postponed: a session ended without its business (no quorum after the statute's wait): AssemblyPostpone
-- Who called or cancelled it keeps the name when the account is erased.
CREATE TABLE IF NOT EXISTS `Votes` (
    `VoteID`             int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `Year`               smallint(5) UNSIGNED NOT NULL,
    `No`                 int(11) UNSIGNED NOT NULL,
    `Title`              varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
    `TypeCode`           enum('annual_report','financial_report','election','statute_change','fee','other') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Body`               enum('assembly','board','supervisory') COLLATE utf8mb4_unicode_ci NOT NULL,
    `StatuteID`          int(11) UNSIGNED NOT NULL,
    `Binding`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `EVoteArticle`       varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Majority`           enum('votes_cast','present_half','all_half','present_two_thirds','all_two_thirds') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Quorum`             enum('none','third','half','two_thirds') COLLATE utf8mb4_unicode_ci NOT NULL,
    `QuorumArticle`      varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Secret`             tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `TypeArticle`        varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `StartsAt`           datetime NOT NULL,
    `RollDate`           date NOT NULL,
    `RollSize`           smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `RollEligible`       smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Status`             enum('called','cancelled','postponed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'called',
    `CalledByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `CalledByName`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CalledByRole`       varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CalledAt`           datetime NOT NULL,
    `CancelledByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelledByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelledAt`        datetime NULL DEFAULT NULL,
    `CancelReason`       varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EndsAt`             datetime NULL DEFAULT NULL,
    `NoticeDays`         tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `NoticeArticle`      varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `OpenedAt`           datetime NULL DEFAULT NULL,
    `ContentHash`        char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    `FinishedAt`         datetime NULL DEFAULT NULL,
    `RemindedAt`         datetime NULL DEFAULT NULL,
    `AutoRemindedAt`     datetime NULL DEFAULT NULL,
    `DecisionID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `Mode`               enum('vote','session','round') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'vote',
    `ParentVoteID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `ItemSeq`            tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `RoundNo`            tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`VoteID`),
    UNIQUE KEY `UK_Votes_No` (`ClubID`, `Year`, `No`, `ItemSeq`, `RoundNo`),
    KEY `IX_Votes_Statute` (`StatuteID`),
    KEY `IX_Votes_CalledBy` (`CalledByUserID`),
    KEY `IX_Votes_CancelledBy` (`CancelledByUserID`),
    KEY `IX_Votes_Due` (`Status`, `FinishedAt`, `EndsAt`),
    KEY `IX_Votes_Parent` (`ParentVoteID`),
    CONSTRAINT `FK_Votes_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Votes_ClubStatutes`
        FOREIGN KEY (`StatuteID`) REFERENCES `ClubStatutes` (`StatuteID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_Votes_Parent`
        FOREIGN KEY (`ParentVoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
