-- naTerenu DB v5 -> v6  THE SIGN-UP FORM AND CONSENTS (task 11; PLAN §3.3, §5.4, §6)
--
-- Adds: SignupForms (the club's form: open or not, the intro, which consent purposes it asks, the
--       club's rules as a text or a PDF, what the public page shows), SignupQuestions (the club's own
--       questions), SignupRequests (a parent's request to join, with what was signed on the form),
--       MemberConsents (one row per signature, per purpose and per member: APPEND-ONLY).
-- Enum: Notifications.Type + signup_request, signup_decided, signup_question.
-- S3:   the rules' PDF lives under clubs/<ClubID>/rules-<uuid>.pdf (a prefix the sweep already knows;
--       S3ReferencedKeysGet lists SignupForms.RulesFileS3Key).
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver5_to_ver6.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice.

-- Appended values only: every existing one keeps its position.
ALTER TABLE `Notifications` MODIFY COLUMN `Type` ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question') NOT NULL;


-- THE CLUB'S SIGN-UP FORM (PLAN §3.3, §6 `SignupForm`; task 11): one row per club, kept by the
-- president or the secretary in the console ("Upisi -> Obrazac"; ClubSignupFormSave). The form is
-- <app>/k/<slug>/upis: readable signed out, sent with an account (SignupRequestCreate).
--   Open             1 = the form takes requests. Only in an ACTIVE club does anybody outside see it.
--   IntroText        the club's own words above the form.
--   ConsentPurposes  which of the OPTIONAL consent purposes the form asks (and "Privole" shows), as
--                    'photos_internal,public_web,...' (common/legal/consentTexts.ts). The legal-basis
--                    notice and the club's rules are always asked: they are required to join.
--   RulesText / RulesFileS3Key   the club's rules, as a text or as one PDF (a private key under
--                    clubs/<ClubID>/; S3ReferencedKeysGet lists it). RulesVersion is stamped (UTC,
--                    'YYYY-MM-DD HH:MM:SS') every time either changes: it is THE TEXT VERSION a 'rules'
--                    consent row keeps.
--   Page*            what the club's public page <web>/k/<slug> shows besides the name, when
--                    Clubs.PublicPage is on (PLAN §2.6): the logo, the sports, the groups that take
--                    new members, the contact. Never a member's name.
-- The groups that take new members are ClubGroups.TakesNewMembers; the questions are SignupQuestions.
CREATE TABLE IF NOT EXISTS `SignupForms` (
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `Open`             tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `IntroText`        varchar(2000) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ConsentPurposes`  varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'photos_internal,public_web,social_media,live_stream,recording_archive,results_names',
    `RulesText`        text COLLATE utf8mb4_unicode_ci NULL,
    `RulesFileS3Key`   varchar(255) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `RulesFileName`    varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RulesVersion`     varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PageLogo`         tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `PageSports`       tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `PageGroups`       tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `PageContact`      tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `UpdatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubID`),
    CONSTRAINT `FK_SignupForms_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- THE CLUB'S OWN QUESTIONS ON THE SIGN-UP FORM (PLAN §3.3 step 2, §6 `SignupQuestion`; task 11):
-- e.g. shirt size, previous club. Kind: text | choice (Options: a JSON array of texts) | yesno.
-- At most 20 per club, in Ord. ClubSignupFormSave writes the whole list (a question keeps its id
-- while it is on the list). A request keeps its answers WITH the question's label as it was asked
-- (SignupRequests.Answers), so removing a question never empties an old request.
CREATE TABLE IF NOT EXISTS `SignupQuestions` (
    `QuestionID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`      int(11) UNSIGNED NOT NULL,
    `Ord`         tinyint(3) UNSIGNED NOT NULL DEFAULT '1',
    `Kind`        enum('text','choice','yesno') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'text',
    `Label`       varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Options`     json NULL DEFAULT NULL,
    `Required`    tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `CreatedAt`   datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`QuestionID`),
    KEY `IX_SignupQuestions_Club` (`ClubID`, `Ord`),
    CONSTRAINT `FK_SignupQuestions_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

-- A MEMBER'S CONSENTS (privole; PLAN §3.3 step 3, §5.12, §6 `MemberConsent`; task 11): ONE ROW PER
-- SIGNATURE -- one purpose, one member (one child in one club), yes or no.
--
-- APPEND-ONLY: A ROW IS NEVER UPDATED AND NEVER DELETED. Revoking, giving again, and a new text
-- version each ADD a row. THE CURRENT STATE of a purpose is its NEWEST row (the highest ConsentID);
-- "has this member consent X now?" is MemberConsentCheck, the one place. The only writers are
-- MemberConsentSet (☰ -> Privole) and ClubSignupRequestDecide (an approved sign-up's consents);
-- consents.spec.ts fails on any UPDATE or DELETE of this table in a procedure.
--
--   Purpose      notice             the legal-basis notice was read (NOT a consent: the members list
--                                   is a legal obligation, GDPR čl. 6(1)(c)); always Given 1
--                rules              the club's rules are accepted (TextVersion = the form's
--                                   RulesVersion); always Given 1
--                photos_internal    photos in the group's chat and announcements  (used by task 18)
--                public_web         the club's public website
--                social_media       the club's social media
--                live_stream        live stream of matches
--                recording_archive  the archive of recordings
--                results_names      results published with names
--   TextVersion  the version of the text that was on screen (common/legal/consentTexts.ts), stamped
--                by the API, never sent by a client.
--   SignedBy*    who signed: A GUARDIAN (level full) of the child, or the member themself when of
--                full age. A helper never; a 16-17-year-old with an own account not either (PLAN
--                §3.3: the guardian signs until the lawyer says otherwise). The name stays when the
--                account is erased: it is the club's evidence of who consented for the child.
--   DeviceID / AppName / Locale   from which device (the session's), which app, which translation.
CREATE TABLE IF NOT EXISTS `MemberConsents` (
    `ConsentID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `Purpose`          enum('notice','rules','photos_internal','public_web','social_media','live_stream','recording_archive','results_names') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Given`            tinyint(1) UNSIGNED NOT NULL,
    `TextVersion`      varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SignedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `SignedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SignedAs`         enum('guardian','self') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'guardian',
    `SignedAt`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DeviceID`         char(36) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AppName`          varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Locale`           varchar(5) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- signup = signed on the sign-up form (SignupRequestID) | app = in ☰ -> Privole
    `Source`           enum('signup','app') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'app',
    `SignupRequestID`  int(11) UNSIGNED NULL DEFAULT NULL,
    PRIMARY KEY (`ConsentID`),
    KEY `IX_MemberConsents_Member` (`MemberID`, `Purpose`, `ConsentID`),
    KEY `IX_MemberConsents_Club` (`ClubID`, `Purpose`),
    KEY `IX_MemberConsents_Signer` (`SignedByUserID`),
    CONSTRAINT `FK_MemberConsents_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `VersionDB` (`Version`) SELECT 6 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 6);
