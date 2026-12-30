USE `naTerenu`;

-- THE KINDS OF DECISION A STATUTE VERSION NAMES (task 80; PLAN §4.25 step 3): one row per kind -- the annual report, the financial
-- report, an election, a change of the statute, the fee, anything else -- with the body that decides it, the majority, whether it
-- must be secret and THE ARTICLE. A draft starts from the app's DEFAULTS (voteRules.ts DEFAULT_DECISION_TYPES): PROPOSALS WITH
-- THEIR SOURCE, NOT LAW -- a row with no Article is shown everywhere as "prijedlog aplikacije, statut to ne kaže". Part of its
-- version: never changed once the version is confirmed.
--   Majority   votes_cast (more for than against) | present_half (more than half of those who voted) | all_half (more than half
--              of all with the right to vote) | present_two_thirds | all_two_thirds
--   Secret     1 = this kind is voted by secret ballot (the statute must allow secret ballots: ClubStatutes.SecretAllowed)
CREATE TABLE IF NOT EXISTS `StatuteDecisionTypes` (
    `StatuteID`  int(11) UNSIGNED NOT NULL,
    `TypeCode`   enum('annual_report','financial_report','election','statute_change','fee','other') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Body`       enum('assembly','board','supervisory') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'assembly',
    `Majority`   enum('votes_cast','present_half','all_half','present_two_thirds','all_two_thirds') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'present_half',
    `Secret`     tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Article`    varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`StatuteID`, `TypeCode`),
    CONSTRAINT `FK_StatuteDecisionTypes_ClubStatutes`
        FOREIGN KEY (`StatuteID`) REFERENCES `ClubStatutes` (`StatuteID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
