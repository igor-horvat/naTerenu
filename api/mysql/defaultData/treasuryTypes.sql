-- THE TREASURY'S TYPES: THE ONE SEED FILE (PLAN §4.14 step 2, §10 step 4; task 22). Loaded by bin/createTablesInDB.sh and by
-- the transform ver16_to_ver17.sql (the same rows); run it again after a change:
--     bash bin/importInDBFromFile.sh -f mysql/defaultData/treasuryTypes.sql
-- An upsert by (Direction, Code): a name or an order changes in place; an EXPENSE code taken out of the list below is switched
-- off (Active 0), never deleted -- entries keep their code and still print its name. Never change a code that entries use.
--
-- INCOME ('in'): fixed by the plan -- the fee plans' five (Source 'plan': FeePlans.IncomeType), task 71's court charges
-- ('court', Najam terena: Charges.IncomeType, kept apart from 'rental' because the accountant may treat renting courts to
-- guests as the club's economic activity -- ACCOUNTANT-questions.md H) and what a bank line "not a fee" may be (Source 'line':
-- BankTransactions.NotFeeType).
-- 'refund' (task 77, Source 'plan': fixed by the plan, not the accountant's list): a member's credit paid back (CreditRefunds),
-- tied to the member -- PLAN §4.3 step 6; the accountant's view of it is ACCOUNTANT-questions.md I.
-- 'volunteer' (task 83, Source 'plan'): a volunteer's cost paid back against a bill -- never a reward (Zakon o volonterstvu čl. 3(1),
-- 15); tied to the volunteer by VolunteerCosts (PLAN §4.28 step 7), the yearly report's costs by kind.
-- EXPENSES ('out'): A DRAFT LIST FOR THE ACCOUNTANT TO CONFIRM (PLAN §4.14 step 2: hall and field rent, equipment, referees
-- and competition, travel, coaches' fees, bank fees, other). Change only the rows marked 'list'.
DROP TEMPORARY TABLE IF EXISTS `tmpTreasuryTypeSeed`;
CREATE TEMPORARY TABLE `tmpTreasuryTypeSeed` (
    `Direction` VARCHAR(3) NOT NULL, `Code` VARCHAR(20) NOT NULL, `NameHr` VARCHAR(80) NOT NULL, `NameEn` VARCHAR(80) NOT NULL,
    `Source` VARCHAR(4) NOT NULL, `Sort` SMALLINT UNSIGNED NOT NULL, PRIMARY KEY (`Direction`, `Code`));
INSERT INTO `tmpTreasuryTypeSeed` (`Direction`, `Code`, `NameHr`, `NameEn`, `Source`, `Sort`) VALUES
    ('in',  'membership',  'Članarina',                         'Membership fee',            'plan', 10),
    ('in',  'training',    'Trenarina',                         'Training fee',              'plan', 20),
    ('in',  'camp',        'Kamp i pripreme',                   'Camp',                      'plan', 30),
    ('in',  'event_fee',   'Kotizacija',                        'Event fee',                 'plan', 40),
    ('in',  'ticket',      'Ulaznice',                          'Tickets',                   'line', 50),
    ('in',  'bar',         'Šank',                              'Bar',                       'line', 60),
    ('in',  'rental',      'Najam',                             'Rental',                    'line', 70),
    ('in',  'court',       'Najam terena',                      'Court rental',              'plan', 75),
    ('in',  'sponsorship', 'Sponzorstvo',                       'Sponsorship',               'line', 80),
    ('in',  'donation',    'Donacija',                          'Donation',                  'line', 90),
    ('in',  'grant',       'Potpora (proračun, zajednica)',     'Grant',                     'line', 100),
    ('in',  'other',       'Ostali primici',                    'Other income',              'plan', 110),
    ('out', 'rent',        'Najam dvorane i terena',            'Hall and field rent',       'list', 10),
    ('out', 'equipment',   'Oprema',                            'Equipment',                 'list', 20),
    ('out', 'competition', 'Suci i natjecanja',                 'Referees and competition',  'list', 30),
    ('out', 'travel',      'Putni troškovi',                    'Travel',                    'list', 40),
    ('out', 'coach_fees',  'Naknade trenerima',                 'Coaches'' fees',            'list', 50),
    ('out', 'bank_fees',   'Bankovne naknade',                  'Bank fees',                 'list', 60),
    ('out', 'refund',      'Povrat preplate članu',             'Refund to a member',        'plan', 65),
    ('out', 'volunteer',   'Naknada troškova volontera',        'Volunteer costs',           'plan', 67),
    ('out', 'other',       'Ostali izdaci',                     'Other expenses',            'list', 70);
INSERT INTO `TreasuryTypes` (`Direction`, `Code`, `NameHr`, `NameEn`, `Source`, `Sort`, `Active`)
    SELECT s.`Direction`, s.`Code`, s.`NameHr`, s.`NameEn`, s.`Source`, s.`Sort`, 1 FROM `tmpTreasuryTypeSeed` s
    ON DUPLICATE KEY UPDATE `NameHr` = VALUES(`NameHr`), `NameEn` = VALUES(`NameEn`), `Source` = VALUES(`Source`), `Sort` = VALUES(`Sort`), `Active` = 1;
UPDATE `TreasuryTypes` t SET t.`Active` = 0
    WHERE t.`Source` = 'list' AND NOT EXISTS (SELECT 1 FROM `tmpTreasuryTypeSeed` s WHERE s.`Direction` = t.`Direction` AND s.`Code` = t.`Code`);
DROP TEMPORARY TABLE IF EXISTS `tmpTreasuryTypeSeed`;
