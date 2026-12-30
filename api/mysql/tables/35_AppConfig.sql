USE `naTerenu`;

CREATE TABLE `AppConfig` (
    `ConfigID`    int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ConfigKey`   varchar(60)  COLLATE utf8mb4_unicode_ci NOT NULL,
    `ConfigValue` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`      timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ConfigID`),
    UNIQUE KEY `UK_AppConfig_Key` (`ConfigKey`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Initial values
--
-- The version gate is PER APP (PLAN §1.2): every client releases on its own version line --
-- the app ('naterenu', on a phone and its web build), the console ('srv') and the site
-- ('web') -- so raising the floor for a phone release must not lock the console out. `POST /login` and
-- `GET /check/version` read `min_required_version_<app>` for the AppName the client
-- sends and fall back to the unsuffixed row.
--
-- The unsuffixed rows are the fallback only -- they answer for clients that send no
-- AppName. Bump the per-app row when you release, not this one.
INSERT INTO `AppConfig` (`ConfigKey`, `ConfigValue`) VALUES
    ('app_version',                             '0.0.1'),
    ('min_required_version',                    '0.0.1'),
    ('min_required_version_expire',             '2099-12-31'),
    -- Na Terenu on a phone (and its web build). The gate really matters for the store app:
    -- a stale native install cannot be fixed server-side, it has to be updated.
    ('app_version_naterenu',                     '0.0.1'),
    ('min_required_version_naterenu',            '0.0.1'),
    ('min_required_version_expire_naterenu',     '2099-12-31'),
    -- naTerenuSrv, the admin console. A static web build served from a docroot, so there
    -- is no stale install to force; keep its floor at 0.0.1.
    ('app_version_srv',                         '0.0.1'),
    ('min_required_version_srv',                '0.0.1'),
    ('min_required_version_expire_srv',         '2099-12-31'),
    -- naTerenuWeb, the site and the mailed links. A reload fetches the new
    -- build, so its floor stays at 0.0.1 too.
    ('app_version_web',                         '0.0.1'),
    ('min_required_version_web',                '0.0.1'),
    ('min_required_version_expire_web',         '2099-12-31'),
    -- Runtime switches, read by RuntimeFlagsService behind a 10-second cache -- a flip
    -- needs no deploy. Maintenance refuses every request but the version check,
    -- sign-in and the console (503 + the message).
    -- Everything is free until the paid launch (PLAN §4.0, §5.1): ClubEffectivePlanGet reads it.
    ('beta_all_free',                           '1'),
    -- A club's subscription (task 84, PLAN §4.29; written on the console's Pretplate, behind the step-up): the free days
    -- from going active, the day charging starts (nobody's free time ends before it), the days of patience after the last
    -- paid day, when the one mail before and the one after go (0 = that mail is off), and our own account for the slip
    -- (empty = no slip).
    ('subscription_trial_days',                 '60'),
    ('subscription_starts_on',                  '2027-09-01'),
    ('subscription_grace_days',                 '14'),
    ('subscription_remind_before_days',         '14'),
    ('subscription_remind_after_days',          '3'),
    ('subscription_iban',                       ''),
    ('subscription_holder',                     ''),
    ('subscription_address',                    ''),
    ('maintenance_enabled',                     '0'),
    ('maintenance_message',                     ''),
    -- Where "Update required" sends people, handed to the app by GET /check/version,
    -- per store app. Empty = the app's built-in fallback. Set them once the App Store /
    -- Play listings exist; an installed app cannot learn a new link otherwise.
    ('store_url_ios_naterenu',                   ''),
    ('store_url_android_naterenu',               ''),
    -- "Announce in 1 hour" (from busLine): GET /check/version gives a store app
    -- `latestVersion` (the "New version available" card on Home) only from this
    -- ISO-8601 instant on. '' = no hold. See common/misc/appVersion.ts.
    ('announce_from_naterenu',                   '');
