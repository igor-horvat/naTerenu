USE `naTerenu`;

-- THE TYPES OF TREASURY ENTRIES (vrste primitaka i izdataka; PLAN §4.0 "every income and expense line has a type,
-- because the type decides the tax treatment", §4.14 step 2, §10 step 4; task 22). One row per (Direction, Code):
--   Direction 'in'   the INCOME types of PLAN §4.14: the fee plans' five (membership, training, camp, event_fee, other:
--                    FeePlans.IncomeType, Source 'plan') and the "not a fee" ones of a bank line (ticket, bar, rental,
--                    sponsorship, donation, grant: BankTransactions.NotFeeType, Source 'line'). Fixed by the plan.
--   Direction 'out'  the EXPENSE types: a short list THE ACCOUNTANT CONFIRMS (outside step 4; Source 'list'). THE ONE SEED
--                    FILE IS ../defaultData/treasuryTypes.sql: change it there and run it again (an upsert by Direction + Code;
--                    a code that goes is switched off with Active 0, never deleted: entries keep their code).
--   NameHr / NameEn  what the screens, the exports and the cash documents print. Sort: the order offered.
-- A transfer between the cash box and a bank account has NO type (TreasuryEntries.Kind 'transfer', Type ''): it is neither a
-- receipt nor an expenditure. The procs check an entry's type against the ACTIVE rows of its direction (117924).
CREATE TABLE IF NOT EXISTS `TreasuryTypes` (
    `Direction`  enum('in','out') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Code`       varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
    `NameHr`     varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
    `NameEn`     varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Source`     enum('plan','line','list') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'list',
    `Sort`       smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Active`     tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `DateLC`     timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`Direction`, `Code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
