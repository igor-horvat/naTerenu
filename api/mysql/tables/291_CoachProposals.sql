USE `naTerenu`;

-- WHAT A COACH PROPOSES ABOUT THEIR OWN PROFILE (PLAN §4.12 step 1 "the coach can propose changes"; task 21): the fields
-- as JSON (the same keys CoachProfileSave takes; the DTO checks each), one OPEN proposal per (club, coach) -- a new one
-- withdraws the old. The president or the secretary accepts it (the fields are written, as by CoachProfileSave) or refuses
-- it with a reason. An erase deletes the coach's proposals and clears who decided.
CREATE TABLE IF NOT EXISTS `CoachProposals` (
    `ProposalID`       int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `UserID`           int(11) UNSIGNED NOT NULL,
    `Changes`          json NOT NULL,
    `Status`           enum('open','accepted','refused','withdrawn') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DecidedAt`        datetime NULL DEFAULT NULL,
    `DecidedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DecidedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Reason`           varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`ProposalID`),
    KEY `IX_CoachProposals_Club` (`ClubID`, `Status`),
    KEY `IX_CoachProposals_User` (`UserID`),
    KEY `IX_CoachProposals_Decided` (`DecidedByUserID`),
    CONSTRAINT `FK_CoachProposals_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
