USE `naTerenu`;

-- A VOTE'S HASH CHAIN (task 81; PLAN §4.26 step 4, §6 `VoteEvent`): APPEND-ONLY, one row per event, each with the fingerprint of the
-- one before -- Seq 1, 2, 3 ... with no gap, PrevHash of Seq 1 = 64 zeros,
--   Hash = SHA2(CONCAT_WS('|', PrevHash, VoteID, Seq, Kind, At as 'YYYY-MM-DD HH:MM:SS', Payload), 256)
-- (voteChain.ts chainHash is its twin). THE ONE WRITER is VoteChainAdd, called with the vote's row locked. Events:
--   called        the rules frozen at the call, the proposals and options, the roll [[MemberID, Eligible, Reason, Casts]]
--   roll_changed  a correction before the opening (VoteRollChangeApply)
--   file_added    a file's name, size and SHA-256 (VoteFileAdd)
--   opened        THE CONTENT LOCKED: the proposals, options, files and the roll as they open (Votes.ContentHash = SHA2 of this Payload)
--   cast          the member and the receipt; A PUBLIC vote's choices too, A SECRET vote's never
--   reminder      how many were reminded (never who voted)
--   cancelled     the reason
--   closed        casts, the roll's eligible, the counts per proposal, the box's hash (secret), the receipts' hash
--   decision      the register's number
-- Task 82, A SESSION'S CHAIN (Votes.Mode 'session'): called (the agenda), roll_changed, file_added, proxy (added or withdrawn, the
-- paper's SHA-256), opened (the agenda, files and roll locked), officers (the chair, the recorder, the verifiers), attendance (in or
-- out, room or online, card / hand / self), waited (the statute's wait for a quorum), round_opened (a round's id, item, number, who
-- were present: its own chain follows), postponed, ended (every round with its close's hash), minutes (the text's and the signed
-- scan's SHA-256: the minutes locked). A round's own chain is a vote's (called, opened, cast, cancelled, closed, decision).
-- Payload is the exact JSON text that was hashed. bin/CheckVoteChain.js <VoteID> finds a changed, removed or added row here and
-- checks the casts, the ballots, the box, the content and the roll against it.
CREATE TABLE IF NOT EXISTS `VoteChain` (
    `VoteID`       int(11) UNSIGNED NOT NULL,
    `Seq`          int(11) UNSIGNED NOT NULL,
    `Kind`         enum('called','roll_changed','file_added','opened','cast','reminder','cancelled','closed','decision','attendance','proxy','officers','waited','round_opened','postponed','ended','minutes') COLLATE utf8mb4_unicode_ci NOT NULL,
    `At`           datetime NOT NULL,
    `Payload`      mediumtext COLLATE utf8mb4_unicode_ci NOT NULL,
    `PrevHash`     char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `Hash`         char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    PRIMARY KEY (`VoteID`, `Seq`),
    CONSTRAINT `FK_VoteChain_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
