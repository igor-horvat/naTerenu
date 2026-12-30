USE `naTerenu`;

-- A ROUND OF VOTING IN THE ROOM (task 82, PLAN §4.27 steps 2, 5): one row per round, beside its `Votes` row (Mode 'round'), made by
-- the chair's "Otvori glasanje" (AssemblyRoundOpen) for one agenda item and a few minutes. AT ITS OPENING the present and the
-- represented are frozen (AssemblyRoundVoters) and counted here; the quorum applied is the body's, or the statute's reduced one
-- after its wait (Reduced 1); the round does not open without it (118274).
--   Reason       first | tie (the statute's repeat after an equal vote) | again (the previous round had no result: a choice or an
--                election without enough votes)
--   Present      everybody who may vote in it = Room + Online + Proxies (members represented); PaperVoters of them on paper
--   Options      a repeated choice or election: only the tied candidates (the labels), Seats the seats left
--   PaperDoneAt  the desk's "Papir je unesen": every paper ballot entered (a secret round's totals confirmed); a round with no
--                paper voter is done at its opening. A round is counted when its minutes are over (or every phone voted) AND
--                its paper is done (VoteFinishApply)
CREATE TABLE IF NOT EXISTS `AssemblyRounds` (
    `VoteID`            int(11) UNSIGNED NOT NULL,
    `SessionVoteID`     int(11) UNSIGNED NOT NULL,
    `ItemID`            int(11) UNSIGNED NOT NULL,
    `RoundNo`           tinyint(3) UNSIGNED NOT NULL,
    `Reason`            enum('first','tie','again') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'first',
    `Minutes`           tinyint(3) UNSIGNED NOT NULL,
    `Present`           smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Room`              smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Online`            smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Proxies`           smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `PaperVoters`       smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Quorum`            enum('none','third','half','two_thirds') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Reduced`           tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Seats`             tinyint(3) UNSIGNED NOT NULL DEFAULT '1',
    `PaperDoneAt`       datetime NULL DEFAULT NULL,
    `PaperDoneByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `PaperDoneByName`   varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `OpenedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `OpenedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`VoteID`),
    UNIQUE KEY `UK_AssemblyRounds_No` (`ItemID`, `RoundNo`),
    KEY `IX_AssemblyRounds_Session` (`SessionVoteID`),
    KEY `IX_AssemblyRounds_OpenedBy` (`OpenedByUserID`),
    KEY `IX_AssemblyRounds_PaperBy` (`PaperDoneByUserID`),
    CONSTRAINT `FK_AssemblyRounds_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_AssemblyRounds_Session`
        FOREIGN KEY (`SessionVoteID`) REFERENCES `Assemblies` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_AssemblyRounds_Items`
        FOREIGN KEY (`ItemID`) REFERENCES `AssemblyItems` (`ItemID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
