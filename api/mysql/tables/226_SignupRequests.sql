USE `naTerenu`;

-- A SIGN-UP REQUEST (upis, pristupnica; PLAN §3.3 step 4, §6 `SignupRequest`; task 11): what a
-- parent (or an adult, for themself) sent through the club's form. NOT a member record: the
-- secretary APPROVES it into a group (ClubSignupRequestDecide makes the ClubMembers row with the
-- next number, today as the joining date, claimed, the sender as guardian), asks a question back
-- (the request stays open) or refuses with a reason; the sender may withdraw it.
--   Who        child (the sender is mama, tata or skrbnik: Relation) | self (an adult, 18+)
--   PersonID   a child of the sender's it is about (picked on the form, or matched by name and
--              date of birth); NULL = a person is made at approval. For 'self' the sender's own.
--   OibEnc / OibHash   as ClubMembers keeps them (the API's ciphertext, scope 'member-oib:<ClubID>').
--              CLEARED when the request is refused or withdrawn: the club never took the person in.
--   Phone, Contacts    the sender's phone, and the other guardians as typed: [{ Name, Relation,
--              Email, Phone }]
--   Answers    the club's questions as asked and answered: [{ QuestionID, Label, Kind, Value }]
--   Consents   WHAT THE SENDER SIGNED ON THE FORM: [{ Purpose, Given, Version }], versions stamped
--              by the API. At approval each becomes a MemberConsents row signed by the sender AT
--              CreatedAt, from DeviceID / AppName / Locale.
--   Status     open | approved | refused | withdrawn. A question back is Question (+ At, ByName);
--              the sender's reply is Answer.
-- ByName / DecidedByName stay when an account is erased (the club's record of who asked and who decided).
CREATE TABLE IF NOT EXISTS `SignupRequests` (
    `RequestID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `ByUserID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`           varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Who`              enum('child','self') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'child',
    `PersonID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `Relation`         enum('','mother','father','legal_guardian') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Name`             varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Surname`          varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `BirthDate`        date NULL DEFAULT NULL,
    `Sex`              enum('','m','f') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `OibEnc`           varchar(160) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `OibHash`          char(64) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `Address`          varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PostalCode`       varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `City`             varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- The group wanted (one that takes new members and fits the age); NULL = "the club decides".
    `GroupID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `Phone`            varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Contacts`         json NULL DEFAULT NULL,
    `Answers`          json NULL DEFAULT NULL,
    `Consents`         json NULL DEFAULT NULL,
    `Note`             varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Status`           enum('open','approved','refused','withdrawn') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `Question`         varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `QuestionAt`       datetime NULL DEFAULT NULL,
    `QuestionByName`   varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Answer`           varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AnswerAt`         datetime NULL DEFAULT NULL,
    `DecidedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DecidedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecideReason`     varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedAt`        datetime NULL DEFAULT NULL,
    -- The member record an approval made.
    `MemberID`         int(11) UNSIGNED NULL DEFAULT NULL,
    -- From which device the form was sent (the session's device id), which app and translation.
    `DeviceID`         char(36) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AppName`          varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Locale`           varchar(5) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`RequestID`),
    KEY `IX_SignupRequests_Club` (`ClubID`, `Status`, `RequestID`),
    KEY `IX_SignupRequests_By` (`ByUserID`, `RequestID`),
    KEY `IX_SignupRequests_Member` (`MemberID`),
    CONSTRAINT `FK_SignupRequests_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
