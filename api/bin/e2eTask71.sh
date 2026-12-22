#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 71 (docs/PLAN.md §4.18 steps 11-16; tasks/done/71-*): COURT PRICES ON THE MEMBER'S ACCOUNT on
# the demo's TK Primjer (task 70's courts: Teren 1 and 2 with lights, Teren 3 without; winter's weekends close at 20:00, so every
# booking here ends by then):
#   * the PRESIDENT (predsjednik.tk@) sets the prices: members free in the day (07-18) and 8 € an hour after 18:00 (+ 2 € lights),
#     guests 12 € an hour; a rule over another is refused and names it (118078); Boris may not read them (117002);
#   * PER BOOKING: Boris (igrac.tk@) with a guest books Teren 3 19-20 and is charged 12 € (the day sheet's rules work it out the
#     same way: the app's twin), alone on Teren 1 19-20 10 €, in the day 0 € (no charge); the charge has its HR01 reference and a
#     slip; cancelled in time the charge goes;
#   * A LATE CANCEL (inside the club's 48 hours): Boris is refused (118066), the president cancels it and the charge stays;
#   * NO-SHOW: a booking that started, marked by the president: it keeps its charge and adds the no-show fee (5 €);
#   * MONTHLY: two bookings of last month (moved there by SQL: the throwaway database only) -> "Obračunaj terene" makes ONE charge
#     "Tereni, <mjesec> <godina>: 2 h" with its slip; the second run adds nothing;
#   * THE OVERDUE STOP (10 €): Boris's court charges made overdue by SQL -> the day sheet says he is stopped, a booking is refused
#     (118080); the president still books for him.
#
#   bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask71.sh
#
# * ON A THROWAWAY DATABASE ONLY (it books, moves bookings and due dates on the demo, gives TK Primjer a bank account by SQL): it
#   refuses to run without withScratchDb.sh's SCRATCH_SEED (this run's demo logins). MAIL_SEND=0 PUSH_SEND=0 JOBS=0 there.
#   Prints PASS / FAIL per check, exits 1 on any.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the end-to-end run is for the local (code) profile only." >&2
    exit 1
fi
if [ -z "${SCRATCH_SEED}" ] || [ ! -f "${SCRATCH_SEED}" ]; then
    echo "ERROR: run it on a throwaway database: bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask71.sh" >&2
    exit 1
fi
resolveDbCreds || exit 1
for t in curl jq node; do command -v $t >/dev/null 2>&1 || { echo "ERROR: $t not found" >&2; exit 1; }; done
Q(){ MYSQL_PWD="${PASSWORD}" mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" -N -B -e "$1"; }
API=http://localhost:5190/api/v1
RUN=$(date +%s)
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:700}"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
expect(){ local want=$2; [ "$want" = 200 ] && [ "$STATUS" = 201 ] && want=201; [ "$want" = 201 ] && [ "$STATUS" = 200 ] && want=200
  if [ "$STATUS" = "$want" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
devOf(){ printf '%s' "e2e71-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
pwOf(){ awk -v e="$1" '$1==e {print $2}' "${SCRATCH_SEED}" | head -1; }
login(){ local e="$1@naterenu.test"
  req POST /login "" "{\"Email\":\"$e\",\"Password\":\"$(pwOf "$e")\",\"DeviceId\":\"$(devOf "$1")\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"
  TOKEN=$(j '.Token // empty'); [ -n "${TOKEN}" ] || { echo "ERROR: $e could not sign in (${STATUS})" >&2; exit 1; }; }
# Zagreb's day N days from today
day(){ node -e 'const d=new Date(Date.now()+Number(process.argv[1])*86400000);console.log(d.toLocaleDateString("sv-SE",{timeZone:"Europe/Zagreb"}))' -- "$1"; }
TODAY=$(day 0); D1=$(day 1); D4=$(day 4); D5=$(day 5)
# the 10th and the 11th of last month (a finished month, whatever today is)
LM10=$(Q "SELECT DATE_FORMAT(CURDATE() - INTERVAL 1 MONTH, '%Y-%m-10')"); LM11=$(Q "SELECT DATE_FORMAT(CURDATE() - INTERVAL 1 MONTH, '%Y-%m-11')")
LMP=$(Q "SELECT DATE_FORMAT(CURDATE() - INTERVAL 1 MONTH, '%Y%m')")
MONTHS=(siječanj veljača ožujak travanj svibanj lipanj srpanj kolovoz rujan listopad studeni prosinac)
LMNAME="${MONTHS[$((10#${LMP:4:2} - 1))]} ${LMP:0:4}"
# a booking moved by SQL keeps its UTC columns in step (the day sheet and the cancel window read them)
moveBooking(){ Q "UPDATE Bookings SET StartLocal='$2', EndLocal='$3', StartUtc=CONVERT_TZ('$2','Europe/Zagreb','UTC'), EndUtc=CONVERT_TZ('$3','Europe/Zagreb','UTC') WHERE BookingID=$1"; }

echo "== run $RUN  (today $TODAY, last month $LMP = $LMNAME)"
Q "DELETE FROM Log4Procedures" 2>/dev/null
req GET /check ""; expect "GET /check" 200
TK=$(Q "SELECT ClubID FROM Clubs WHERE Slug='tk-primjer'")
[ -n "$TK" ] || { echo "ERROR: the demo's TK Primjer is missing" >&2; exit 1; }
login igrac.tk; BORIS=$TOKEN; login predsjednik.tk; PRES=$TOKEN
# the slips need the club's default account (the demo's TK Primjer has none): one by SQL, here only
Q "INSERT INTO ClubBankAccounts (ClubID, Iban, BankName, HolderName, OpeningBalance, OpeningDate, IsDefault)
   SELECT ${TK}, 'HR2923600001102345678', 'Demo banka', 'TENISKI KLUB PRIMJER', 0, '2026-08-01', 1 FROM DUAL
   WHERE NOT EXISTS (SELECT 1 FROM ClubBankAccounts WHERE ClubID=${TK})"

echo "== 1. The feature and the club's rules"
req GET /clubs "${PRES}"; expect "TK Primjer has courtPrices switched on (built: task 0)" 200 "[.features[] | select(.ClubID == ${TK} and .Feature == \"courtPrices\")][0].IsOn == 1"
req GET "/clubs/${TK}/courts" "${PRES}"; expect "Tereni: the president may set the prices (my.PricesOn, my.CanPrice)" 200 '.my.PricesOn == 1 and .my.CanPrice == 1'
C1=$(j '[.courts[] | select(.Name == "Teren 1")][0].PlaceID'); C2=$(j '[.courts[] | select(.Name == "Teren 2")][0].PlaceID'); C3=$(j '[.courts[] | select(.Name == "Teren 3")][0].PlaceID')
req PUT "/clubs/${TK}/court-rules" "${PRES}" '{"SlotMinutes":60,"MinMinutes":60,"MaxMinutes":120,"DaysAhead":14,"MaxOpen":10,"CancelHours":48,"MembersSeeNames":0}'
expect "the club's rules: 10 open bookings, cancel up to 48 hours before" 200 '.rules.CancelHours == 48 and .rules.MaxOpen == 10'
req GET "/clubs/${TK}/court-prices" "${BORIS}"; expectCode "Boris (a member, no club role) may not read the prices (117001)" 403 117001

echo "== 2. The prices: members free in the day, 8 € after 18:00 (+ 2 € lights), guests 12 €"
req POST "/clubs/${TK}/court-prices" "${PRES}" '{"PlaceID":0,"Label":"Dan","Days":127,"FromTime":"07:00","ToTime":"18:00","FromDate":null,"ToDate":null,"MemberCents":0,"GuestCents":1200,"LightsCents":0}'
expect "the day's rule (members 0, guests 12 €)" 201 '.RuleID > 0'; R1=$(j .RuleID)
req POST "/clubs/${TK}/court-prices" "${PRES}" '{"PlaceID":0,"Label":"Večer","Days":127,"FromTime":"18:00","ToTime":"24:00","FromDate":null,"ToDate":null,"MemberCents":800,"GuestCents":1200,"LightsCents":200}'
expect "the evening's rule (members 8 €, guests 12 €, lights 2 €)" 201 '.RuleID > 0'; R2=$(j .RuleID)
req POST "/clubs/${TK}/court-prices" "${PRES}" '{"PlaceID":0,"Label":"Popodne","Days":31,"FromTime":"17:00","ToTime":"19:00","FromDate":null,"ToDate":null,"MemberCents":500,"GuestCents":500,"LightsCents":0}'
expectCode "a rule over both is refused and names the one it meets (118078, Dan)" 406 118078
echo "$BODY" | grep -q 'Dan' && ok "... the refusal says which: \"Dan\"" || no "the refusal's rule name"
req POST "/clubs/${TK}/court-prices" "${PRES}" '{"PlaceID":0,"Label":"","Days":0,"FromTime":"18:15","ToTime":"19:00","MemberCents":0,"GuestCents":0}'
expectCode "no weekday and a time off the half hour: refused" 406 '4221\|118077'
req PUT "/clubs/${TK}/court-price-settings" "${PRES}" '{"Billing":"booking","DueDays":8,"LateCancel":"all","NoShowCents":500,"StopOverdueCents":0}'
expect "billing per booking, due in 8 days, a late cancel the whole price, no-show 5 €" 200 '.settings.Billing == "booking" and .settings.NoShowCents == 500'
req GET "/clubs/${TK}/court-prices" "${PRES}"; expect "Cijene lists the two rules and the settings" 200 "(.rules | length) == 2 and .settings.LateCancel == \"all\" and .my.CanPrice == 1"

echo "== 3. Per booking: a member with a guest 19-20 pays 12 €, alone 10 € (lights), in the day nothing"
req GET "/clubs/${TK}/courts/day?Date=${D4}" "${BORIS}"
expect "Boris's day sheet carries the prices and his own record" 200 "(.priceRules | length) == 2 and .my.PricesOn == 1 and ([.mine[] | select(.Level == \"own\")] | length) == 1"
BM=$(j '[.mine[] | select(.Level == "own")][0].MemberID')
DAYJSON="$BODY"
TWIN=$(cd ${HOMEDIR} && echo "$DAYJSON" | node -e '
  const { courtPrice } = require("./dist/modules/core/courts/courtPriceRules.js");
  let s = ""; process.stdin.on("data", (c) => { s += c; }).on("end", () => {
    const d = JSON.parse(s); const rules = d.priceRules.map((r) => ({ ...r, PlaceID: r.PlaceID ? Number(r.PlaceID) : null }));
    const c3 = d.courts.find((c) => c.Name === "Teren 3");
    console.log(courtPrice(rules, { placeID: Number(c3.PlaceID), lights: Number(c3.Lights) === 1, day: process.argv[1], start: 19 * 60, end: 20 * 60, guest: true }).cents);
  });' "${D4}" 2>/dev/null)
check "the summary's price (the API's courtPrice from dist/, the app's twin, over the day sheet's rules): 1200 cents" "$TWIN" "1200"
req POST "/clubs/${TK}/bookings" "${BORIS}" "{\"PlaceID\":${C3},\"StartLocal\":\"${D4} 19:00\",\"EndLocal\":\"${D4} 20:00\",\"ForMemberID\":${BM},\"Players\":[{\"Name\":\"Ana Gost\"}]}"
expect "Boris with a guest books Teren 3 19-20: 12,00 €, a charge at once" 201 '.Priced == 1 and .PriceCents == 1200 and .BillCents == 1200 and .ChargeID > 0'
BG=$(j .BookingID); CG=$(j .ChargeID)
check "its charge: Najam terena (court), 1200, open, an HR01 reference, due in 8 days" \
  "$(Q "SELECT CONCAT(IncomeType,'|',AmountCents,'|',Status,'|',IF(Reference IS NULL,'none','ref'),'|',DATEDIFF(DueDate,EntryDate)) FROM Charges WHERE ChargeID=${CG}")" "court|1200|open|ref|8"
check "... named by the booking: 'Teren 3, <dan>. 19:00-20:00'" "$(Q "SELECT PlanName REGEXP '^Teren 3, [0-9]{1,2}\\\\.[0-9]{1,2}\\\\. 19:00-20:00\$' FROM Charges WHERE ChargeID=${CG}")" "1"
check "... and a slip for Boris" "$(Q "SELECT COUNT(*) > 0 FROM Slips WHERE ChargeID=${CG}")" "1"
req GET "/bookings/${BG}" "${BORIS}"; expect "the booking's page: its price, the guest's price, its charge" 200 ".booking.PriceCents == 1200 and .booking.PriceGuest == 1 and ([.charges[] | select(.ChargeID == ${CG})] | length) == 1"
req POST "/clubs/${TK}/bookings" "${BORIS}" "{\"PlaceID\":${C1},\"StartLocal\":\"${D5} 19:00\",\"EndLocal\":\"${D5} 20:00\",\"ForMemberID\":${BM}}"
expect "alone on Teren 1 (lights) 19-20: 8 € + 2 € lights = 10,00 €" 201 '.PriceCents == 1000 and .ChargeID > 0'
req POST "/clubs/${TK}/bookings" "${BORIS}" "{\"PlaceID\":${C2},\"StartLocal\":\"${D5} 10:00\",\"EndLocal\":\"${D5} 11:00\",\"ForMemberID\":${BM}}"
expect "in the day 10-11: free, no charge" 201 '.Priced == 1 and .PriceCents == 0 and .ChargeID == null'
req POST "/bookings/${BG}/cancel" "${BORIS}" '{}'
expect "cancelled in time (4 days ahead) by Boris: nothing owed" 200 '.Late == 0 and .BillCents == 0'
check "... and its charge goes (cancelled, with a reason)" "$(Q "SELECT CONCAT(Status,'|',Reason <> '') FROM Charges WHERE ChargeID=${CG}")" "cancelled|1"

echo "== 4. A late cancel keeps the charge"
req POST "/clubs/${TK}/bookings" "${BORIS}" "{\"PlaceID\":${C3},\"StartLocal\":\"${D1} 19:00\",\"EndLocal\":\"${D1} 20:00\",\"ForMemberID\":${BM}}"
expect "Boris books tomorrow 19-20 on Teren 3: 8,00 €" 201 '.PriceCents == 800 and .ChargeID > 0'; BL=$(j .BookingID); CL=$(j .ChargeID)
req POST "/bookings/${BL}/cancel" "${BORIS}" '{}'; expectCode "inside the 48 hours Boris may not cancel it (118066)" 406 118066
req POST "/bookings/${BL}/cancel" "${PRES}" '{"Reason":"Kiša, javio se kasno"}'
expect "the president cancels it late: the club's rule (all) keeps 8,00 €" 200 '.Late == 1 and .BillCents == 800'
check "... the charge stays open, 800" "$(Q "SELECT CONCAT(Status,'|',AmountCents) FROM Charges WHERE ChargeID=${CL}")" "open|800"
check "... the booking: cancelled late, owes 800" "$(Q "SELECT CONCAT(Status,'|',CancelLate,'|',BillCents) FROM Bookings WHERE BookingID=${BL}")" "cancelled|1|800"

echo "== 5. A no-show keeps the charge and adds its fee"
req POST "/clubs/${TK}/bookings" "${PRES}" "{\"PlaceID\":${C2},\"StartLocal\":\"${D1} 18:00\",\"EndLocal\":\"${D1} 19:00\",\"ForMemberID\":${BM}}"
expect "the president books Teren 2 18-19 for Boris: 10,00 € (lights)" 201 '.PriceCents == 1000 and .ChargeID > 0'; BN=$(j .BookingID); CN=$(j .ChargeID)
req POST "/bookings/${BN}/no-show" "${PRES}" '{"On":1}'; expectCode "not before it starts (118082)" 406 118082
Y1=$(day -1); moveBooking "${BN}" "${Y1} 18:00" "${Y1} 19:00"
req POST "/bookings/${BN}/no-show" "${PRES}" '{"On":1}'
expect "yesterday's booking marked 'nije došao': a no-show fee charge" 200 '.NoShow == 1 and .FeeChargeID > 0'; CF=$(j .FeeChargeID)
check "the fee: 500, 'Nedolazak: Teren 2, …'" "$(Q "SELECT CONCAT(AmountCents,'|',PlanName LIKE 'Nedolazak: Teren 2, %') FROM Charges WHERE ChargeID=${CF}")" "500|1"
check "the booking's own charge stays (1000, open)" "$(Q "SELECT CONCAT(Status,'|',AmountCents) FROM Charges WHERE ChargeID=${CN}")" "open|1000"
req POST "/bookings/${BN}/no-show" "${BORIS}" '{"On":0}'; expectCode "Boris may not take it back (118065)" 403 118065

echo "== 6. Monthly: last month's bookings, one charge with its slip, the second run adds nothing"
req PUT "/clubs/${TK}/court-price-settings" "${PRES}" '{"Billing":"monthly","DueDays":8,"LateCancel":"all","NoShowCents":500,"StopOverdueCents":0}'
expect "billing once a month" 200 '.settings.Billing == "monthly"'
req POST "/clubs/${TK}/bookings" "${BORIS}" "{\"PlaceID\":${C3},\"StartLocal\":\"${D4} 18:00\",\"EndLocal\":\"${D4} 19:00\",\"ForMemberID\":${BM}}"
expect "a booking billed monthly: priced 8,00 €, no charge yet" 201 '.PriceCents == 800 and .ChargeID == null'; M1=$(j .BookingID)
req POST "/clubs/${TK}/bookings" "${BORIS}" "{\"PlaceID\":${C3},\"StartLocal\":\"${D5} 18:00\",\"EndLocal\":\"${D5} 19:00\",\"ForMemberID\":${BM}}"
expect "a second one" 201 '.PriceCents == 800 and .ChargeID == null'; M2=$(j .BookingID)
moveBooking "${M1}" "${LM10} 20:00" "${LM10} 21:00"; moveBooking "${M2}" "${LM11} 20:00" "${LM11} 21:00"
req GET "/clubs/${TK}/court-prices" "${PRES}"
expect "Cijene: Boris's ${LMP} waits for the run (2 bookings, 120 minutes, 16,00 €, ready)" 200 "[.pending[] | select(.MemberID == ${BM} and .Period == \"${LMP}\")][0] | (.Bookings == 2 and .Minutes == 120 and .Cents == 1600 and .Ready == 1)"
req POST "/clubs/${TK}/court-charges/run" "${PRES}" '{}'; expect "Obračunaj terene: one charge" 200 '.Charges == 1 and .Cents == 1600'
CM=$(Q "SELECT ChargeID FROM Charges WHERE ClubID=${TK} AND MemberID=${BM} AND PlanNo=9000 AND Period='${LMP}' AND Status <> 'cancelled'")
check "the month's charge: 'Tereni, ${LMNAME}: 2 h', 1600, court" "$(Q "SELECT CONCAT(PlanName,'|',AmountCents,'|',IncomeType) FROM Charges WHERE ChargeID=${CM}")" "Tereni, ${LMNAME}: 2 h|1600|court"
check "... with its slip" "$(Q "SELECT COUNT(*) > 0 FROM Slips WHERE ChargeID=${CM}")" "1"
check "... and both bookings point at it" "$(Q "SELECT COUNT(*) FROM Bookings WHERE BookingID IN (${M1},${M2}) AND ChargeID=${CM}")" "2"
req POST "/clubs/${TK}/court-charges/run" "${PRES}" '{}'; expect "the second run adds nothing" 200 '.Charges == 0'
check "still one month's charge" "$(Q "SELECT COUNT(*) FROM Charges WHERE ClubID=${TK} AND MemberID=${BM} AND PlanNo=9000 AND Period='${LMP}'")" "1"
req GET "/fees/mine/${BM}" "${BORIS}"; expect "Boris's Članarine i uplate: the month's charge with its reference, the late one, the no-show fee" 200 "([.charges[] | select(.ChargeID == ${CM} and .Reference != null)] | length) == 1 and ([.charges[] | select(.ChargeID == ${CL} or .ChargeID == ${CF})] | length) == 2"

echo "== 7. The overdue stop"
req PUT "/clubs/${TK}/court-price-settings" "${PRES}" '{"Billing":"booking","DueDays":8,"LateCancel":"all","NoShowCents":500,"StopOverdueCents":1000}'
expect "no new booking above 10,00 € overdue" 200 '.settings.StopOverdueCents == 1000'
Q "UPDATE Charges SET DueDate = CURDATE() - INTERVAL 3 DAY WHERE ClubID=${TK} AND MemberID=${BM} AND IncomeType='court' AND Status IN ('open','partly')"
req GET "/clubs/${TK}/courts/day?Date=${D5}" "${BORIS}"; expect "his day sheet says he is stopped (and how much is overdue)" 200 '[.mine[] | select(.Level == "own")][0] | (.Stopped == 1 and .OverdueCents > 1000)'
req POST "/clubs/${TK}/bookings" "${BORIS}" "{\"PlaceID\":${C3},\"StartLocal\":\"${D5} 15:00\",\"EndLocal\":\"${D5} 16:00\",\"ForMemberID\":${BM}}"; expectCode "his booking is refused (118080)" 406 118080
req POST "/clubs/${TK}/bookings" "${PRES}" "{\"PlaceID\":${C3},\"StartLocal\":\"${D5} 15:00\",\"EndLocal\":\"${D5} 16:00\",\"ForMemberID\":${BM}}"; expect "the president still books for him" 201 '.BookingID > 0'
req PUT "/clubs/${TK}/court-price-settings" "${PRES}" '{"Billing":"booking","DueDays":8,"LateCancel":"all","NoShowCents":0,"StopOverdueCents":0}'
expect "the stop off again" 200 '.settings.StopOverdueCents == 0'

echo "== 8. A rule changed or deleted keeps what was booked"
req DELETE "/clubs/${TK}/court-prices/${R2}" "${PRES}"; expect "the evening's rule deleted" 200 ".RuleID == ${R2}"
check "the late-cancelled booking keeps its frozen price" "$(Q "SELECT PriceCents FROM Bookings WHERE BookingID=${BL}")" "800"
req DELETE "/clubs/${TK}/court-prices/${R2}" "${PRES}"; expectCode "again: no such rule (118081)" 403 118081

echo "== 9. Nothing went wrong in a proc"
check "no procedure error was logged (Log4Procedures empty)" "$(Q "SELECT COUNT(*) FROM Log4Procedures")" "0"

echo
echo "== ${PASSES} passed, ${FAILS} failed"
[ "${FAILS}" = "0" ]
