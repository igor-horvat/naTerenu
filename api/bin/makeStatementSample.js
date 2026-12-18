#!/usr/bin/env node
/**
 * Writes THE SAMPLE BANK STATEMENTS of task 14 (docs/PLAN.md §4.5, §10 step 5): HAND-MADE, not from a bank, for the demo
 * club "NK Primjer" (its account HR29 2360 0001 1023 4567 8 and the references of its November 2026 charges). The real
 * sample from the pilot club's bank is outside step 5; until it is here, this is what the import was built on.
 *
 *   node bin/makeStatementSample.js   -> docs/samples/izvadak-primjer.xml  (camt.053.001.02, statement no. 45, 2.-6.11.2026.)
 *                                        docs/samples/izvadak-primjer.csv  (a bank's CSV export, ; and UTF-8, 9.-12.11.2026.)
 *
 * Each file has every kind of line the matching knows (the demo's references: member number - period - plan + K):
 *   exact          the right reference and the open amount -> paid with no click (camt: structured, in the description,
 *                  "HR0112-..." run together; CSV: in its own column, the digits run together)
 *   wrong digit    a mistyped control digit -> suggested for the member P1 names
 *   no reference   a member's name in the text, a payer contact's name, a payer remembered (the CSV's Ivana Marić: once
 *                  her camt line was accepted for Dino) -> suggested
 *   overpaid       more than the charge -> the charge, then the member's other open charges, the rest a credit
 *   twice paid     the same reference again -> the charge is paid: the member's oldest open charges, the rest a credit
 *   not a fee      a grant, a sponsor, a donation -> unmatched (the treasurer marks them "not a fee")
 *   outgoing       a bank fee, a hall's rent -> kept for task 22
 * and the camt one PENDING entry (not imported) and balances that add up; the CSV a header above its column names
 * (with the IBAN) and a "Ukupno" line. Every payer's IBAN is made up (a valid check digit only).
 */
const fs = require('fs');
const path = require('path');

/** A Croatian IBAN with a valid mod-97 check from 17 digits (bank 7 + account 10). */
function iban(digits17) {
    const bban = digits17;
    const num = `${bban}172700`; // H=17 R=27, "00"
    let rest = 0;
    for (const ch of num) rest = (rest * 10 + Number(ch)) % 97;
    return `HR${String(98 - rest).padStart(2, '0')}${bban}`;
}
const CLUB = 'HR2923600001102345678';
const P = {
    ivanHorvat: { name: 'IVAN HORVAT', iban: iban('24840081100000001'), street: 'ILICA 10', city: '10000 ZAGREB' },
    anaHorvat: { name: 'ANA HORVAT', iban: iban('24840081100000002'), street: 'ILICA 10', city: '10000 ZAGREB' },
    sanjaBabic: { name: 'SANJA BABIĆ', iban: iban('23400091100000003'), street: 'VUKOVARSKA 5', city: '42000 VARAŽDIN' },
    marijaJuric: { name: 'MARIJA JURIĆ', iban: iban('24020061100000004'), street: 'KOLODVORSKA 2', city: '42000 VARAŽDIN' },
    petraKovac: { name: 'KOVAČ PETRA', iban: iban('23600001100000005'), street: 'GAJEVA 7', city: '42000 VARAŽDIN' },
    ivanaMaric: { name: 'IVANA MARIĆ', iban: iban('23900011100000006'), street: 'TRAKOŠĆANSKA 3', city: '42000 VARAŽDIN' },
    majaBlazevic: { name: 'MAJA BLAŽEVIĆ', iban: iban('24070001100000007'), street: 'ZAGREBAČKA 11', city: '42000 VARAŽDIN' },
    grad: { name: 'GRAD VARAŽDIN', iban: iban('23900011800000008'), street: 'TRG KRALJA TOMISLAVA 1', city: '42000 VARAŽDIN' },
    sponzor: { name: 'PRIMJER SPORT D.O.O.', iban: iban('24840081100000009'), street: 'INDUSTRIJSKA 4', city: '42000 VARAŽDIN' },
    roditelji: { name: 'UDRUGA RODITELJA PRIMJER', iban: iban('23400091100000010'), street: 'ŠKOLSKA 1', city: '42000 VARAŽDIN' },
    petraBozic: { name: 'PETRA BOŽIĆ', iban: iban('24020061100000011'), street: 'OPTUJSKA 20', city: '42000 VARAŽDIN' },
    kristinaSimic: { name: 'ŠIMIĆ KRISTINA', iban: iban('23600001100000012'), street: 'HALLEROVA 8', city: '42000 VARAŽDIN' },
    tz: { name: 'TURISTIČKA ZAJEDNICA PRIMJER', iban: iban('23900011800000013'), street: 'PADOVČEVA 3', city: '42000 VARAŽDIN' },
    hall: { name: 'ŠPORTSKI CENTAR PRIMJER', iban: iban('24840081100000014'), street: 'ŠPORTSKA 1', city: '42000 VARAŽDIN' },
    hep: { name: 'HEP ELEKTRA D.O.O.', iban: iban('23400091100000015'), street: 'ULICA GRADA VUKOVARA 37', city: '10000 ZAGREB' },
};

const xmlEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const eur = (cents) => `${String(Math.floor(cents / 100))}.${String(cents % 100).padStart(2, '0')}`;

// ---- the camt.053 ----------------------------------------------------------------------------------------------------
// [day, cents, CRDT|DBIT, party, { ref?, refType?, text }, status?]
const CAMT = [
    ['2026-11-02', 3500, 'CRDT', P.ivanHorvat, { ref: 'HR01 5-202611-27', text: 'Trenarina U11 11/2026 Luka H.' }, 'exact (structured)'],
    ['2026-11-02', 2000, 'CRDT', P.sanjaBabic, { text: 'Godisnja clanarina Nika Babic HR01 8-202611-49' }, 'exact (typed into the description)'],
    ['2026-11-03', 1500, 'CRDT', P.marijaJuric, { ref: 'HR0112-202611-14', text: 'Trenarina U9 studeni Petar' }, 'exact (model and reference run together)'],
    ['2026-11-03', 2400, 'CRDT', P.petraKovac, { ref: '7-202611-13', refType: 'HR01', text: 'Trenarina U9 11/2026 Filip K.' }, 'wrong digit -> suggested (member 7)'],
    ['2026-11-04', 3000, 'CRDT', P.ivanaMaric, { text: 'Trenarina studeni Dino Marić' }, 'no reference, the member\'s name -> suggested'],
    ['2026-11-04', 3500, 'CRDT', P.majaBlazevic, { text: 'Uplata za studeni' }, 'no reference, a payer contact\'s name -> suggested (Noa Blažević)'],
    ['2026-11-04', 4000, 'CRDT', P.anaHorvat, { ref: 'HR01 4-202611-41', text: 'Clanarina 2026/27 Ana Horvat' }, 'overpaid: 20,00 owed -> 20,00 credit'],
    ['2026-11-05', 3500, 'CRDT', P.ivanHorvat, { ref: 'HR01 5-202611-27', text: 'Trenarina U11 11/2026 Luka H.' }, 'twice paid -> Luka\'s oldest open charge'],
    ['2026-11-05', 50000, 'CRDT', P.grad, { text: 'Potpora sportskim udrugama 2026 - ugovor 12/2026' }, 'not a fee (a grant)'],
    ['2026-11-05', 30000, 'CRDT', P.sponzor, { text: 'Sponzorstvo - dresovi sezona 2026/27' }, 'not a fee (a sponsor)'],
    ['2026-11-06', 5000, 'CRDT', P.roditelji, { text: 'Donacija za loptu i opremu' }, 'not a fee (a donation)'],
    ['2026-11-06', 12000, 'DBIT', P.hall, { ref: 'HR00 2026-11', text: 'Najam dvorane studeni 2026' }, 'outgoing'],
    ['2026-11-06', 530, 'DBIT', null, { text: 'Naknada za vodenje racuna 10/2026' }, 'outgoing (a bank fee)'],
];
const PENDING = ['2026-11-06', 2000, 'CRDT', P.petraBozic, { ref: 'HR01 20-202611-46', text: 'Clanarina Leon' }];
const OPENING = 125000;

function ntry(i, [day, cents, ind, party, r], status = 'BOOK') {
    const ref = `20261${day.slice(5, 7)}${day.slice(8, 10)}${String(4500 + i).padStart(8, '0')}`;
    const partyXml = party
        ? (ind === 'CRDT'
            ? `<Dbtr><Nm>${xmlEsc(party.name)}</Nm><PstlAdr><AdrLine>${xmlEsc(party.street)}</AdrLine><AdrLine>${xmlEsc(party.city)}</AdrLine></PstlAdr></Dbtr>
                <DbtrAcct><Id><IBAN>${party.iban}</IBAN></Id></DbtrAcct>`
            : `<Cdtr><Nm>${xmlEsc(party.name)}</Nm></Cdtr>
                <CdtrAcct><Id><IBAN>${party.iban}</IBAN></Id></CdtrAcct>`)
        : '';
    const strd = r.ref
        ? `<Strd><CdtrRefInf><Tp><CdOrPrtry>${r.refType ? `<Prtry>${r.refType}</Prtry>` : '<Cd>SCOR</Cd>'}</CdOrPrtry></Tp><Ref>${xmlEsc(r.ref)}</Ref></CdtrRefInf></Strd>`
        : '';
    return `
      <Ntry>
        <NtryRef>45-${String(i + 1).padStart(3, '0')}</NtryRef>
        <Amt Ccy="EUR">${eur(cents)}</Amt>
        <CdtDbtInd>${ind}</CdtDbtInd>
        <Sts>${status}</Sts>
        <BookgDt><Dt>${day}</Dt></BookgDt>
        <ValDt><Dt>${day}</Dt></ValDt>
        <AcctSvcrRef>${ref}</AcctSvcrRef>
        <BkTxCd><Prtry><Cd>${party ? 'SEPA' : 'NAKN'}</Cd></Prtry></BkTxCd>
        <NtryDtls>
          <TxDtls>
            <Refs><AcctSvcrRef>${ref}</AcctSvcrRef><EndToEndId>NOTPROVIDED</EndToEndId></Refs>
            <AmtDtls><TxAmt><Amt Ccy="EUR">${eur(cents)}</Amt></TxAmt></AmtDtls>
            ${partyXml ? `<RltdPties>
                ${partyXml}
            </RltdPties>` : ''}
            <RmtInf>
              <Ustrd>${xmlEsc(r.text)}</Ustrd>${strd ? `
              ${strd}` : ''}
            </RmtInf>
            <Purp><Cd>${party ? 'OTHR' : 'BKFE'}</Cd></Purp>
          </TxDtls>
        </NtryDtls>
      </Ntry>`;
}

const credits = CAMT.filter((l) => l[2] === 'CRDT').reduce((s, l) => s + l[1], 0);
const debits = CAMT.filter((l) => l[2] === 'DBIT').reduce((s, l) => s + l[1], 0);
const CLOSING = OPENING + credits - debits;
const camt = `<?xml version="1.0" encoding="UTF-8"?>
<!--
  HAND-MADE SAMPLE for Na Terenu (task 14): NOT FROM A BANK. bin/makeStatementSample.js writes it again.
  The demo club "NK Primjer" and the references of its November 2026 charges. What each line is for:
${CAMT.map((l, i) => `    45-${String(i + 1).padStart(3, '0')}  ${eur(l[1]).padStart(7)} ${l[2]}  ${l[5]}`).join('\n')}
    45-${String(CAMT.length + 1).padStart(3, '0')}  ${eur(PENDING[1]).padStart(7)} CRDT  PENDING: not imported
-->
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <BkToCstmrStmt>
    <GrpHdr>
      <MsgId>NTPRIMJER-20261106-045</MsgId>
      <CreDtTm>2026-11-06T18:00:00</CreDtTm>
    </GrpHdr>
    <Stmt>
      <Id>${CLUB}-2026-045</Id>
      <ElctrncSeqNb>45</ElctrncSeqNb>
      <CreDtTm>2026-11-06T18:00:00</CreDtTm>
      <FrToDt><FrDtTm>2026-11-02T00:00:00</FrDtTm><ToDtTm>2026-11-06T23:59:59</ToDtTm></FrToDt>
      <Acct>
        <Id><IBAN>${CLUB}</IBAN></Id>
        <Ccy>EUR</Ccy>
        <Ownr><Nm>NOGOMETNI KLUB PRIMJER</Nm></Ownr>
        <Svcr><FinInstnId><BIC>DEMOHR22</BIC></FinInstnId></Svcr>
      </Acct>
      <Bal>
        <Tp><CdOrPrtry><Cd>OPBD</Cd></CdOrPrtry></Tp>
        <Amt Ccy="EUR">${eur(OPENING)}</Amt>
        <CdtDbtInd>CRDT</CdtDbtInd>
        <Dt><Dt>2026-11-02</Dt></Dt>
      </Bal>
      <Bal>
        <Tp><CdOrPrtry><Cd>CLBD</Cd></CdOrPrtry></Tp>
        <Amt Ccy="EUR">${eur(CLOSING)}</Amt>
        <CdtDbtInd>CRDT</CdtDbtInd>
        <Dt><Dt>2026-11-06</Dt></Dt>
      </Bal>
      <TxsSummry>
        <TtlCdtNtries><NbOfNtries>${String(CAMT.filter((l) => l[2] === 'CRDT').length)}</NbOfNtries><Sum>${eur(credits)}</Sum></TtlCdtNtries>
        <TtlDbtNtries><NbOfNtries>${String(CAMT.filter((l) => l[2] === 'DBIT').length)}</NbOfNtries><Sum>${eur(debits)}</Sum></TtlDbtNtries>
      </TxsSummry>${CAMT.map((l, i) => ntry(i, l)).join('')}${ntry(CAMT.length, PENDING, 'PDNG')}
    </Stmt>
  </BkToCstmrStmt>
</Document>
`;

// ---- the CSV ---------------------------------------------------------------------------------------------------------
// [day, cents (+ in, - out), party, model, reference, text, what]
const CSV = [
    ['09.11.2026.', 2000, P.petraKovac, 'HR01', '6-202611-45', 'Godisnja clanarina Ema', 'exact (its own column)'],
    ['09.11.2026.', 3500, P.petraBozic, 'HR01', '2020261120', 'Trenarina U11 studeni', 'exact (the digits run together)'],
    ['10.11.2026.', 3500, P.majaBlazevic, '', '', 'Uplata za Noa Blažević HR01 21-202611-22', 'wrong digit in the description -> suggested (member 21)'],
    ['10.11.2026.', 4000, P.kristinaSimic, 'HR01', '23-202611-25', 'Trenarina U11 11/2026 Nika Š.', 'overpaid: 35,00 + 5,00 on her membership'],
    ['10.11.2026.', 3000, P.ivanaMaric, '', '', 'uplata', 'no reference: the payer is remembered once her camt line was accepted -> suggested (Dino)'],
    ['11.11.2026.', 3500, P.petraBozic, 'HR01', '20-202611-20', 'Trenarina U11 studeni', 'twice paid -> Leon\'s other open charges'],
    ['11.11.2026.', 20000, P.tz, '', '', 'Potpora turniru Primjer Cup 2026', 'not a fee (a grant)'],
    ['12.11.2026.', -4510, P.hep, 'HR00', '123456789', 'Racun za struju 10/2026', 'outgoing'],
];
const csvCell = (s) => (/[;"\n]/.test(String(s)) ? `"${String(s).replace(/"/g, '""')}"` : String(s));
const hrAmount = (cents) => {
    const v = Math.abs(cents);
    const whole = String(Math.floor(v / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${whole},${String(v % 100).padStart(2, '0')}`;
};
const csvIn = CSV.filter((l) => l[1] > 0).reduce((s, l) => s + l[1], 0);
const csvOut = CSV.filter((l) => l[1] < 0).reduce((s, l) => s - l[1], 0);
const csv = [
    ['Izvod prometa po računu (RUČNO IZRAĐEN PRIMJER, ne iz banke: bin/makeStatementSample.js)'],
    ['Račun:', 'HR29 2360 0001 1023 4567 8', 'NOGOMETNI KLUB PRIMJER'],
    ['Razdoblje:', '09.11.2026. - 12.11.2026.'],
    [],
    ['Datum knjiženja', 'Datum valute', 'Platitelj / primatelj', 'IBAN platitelja / primatelja', 'Opis plaćanja', 'Model', 'Poziv na broj', 'Isplata', 'Uplata', 'Referenca banke'],
    ...CSV.map((l, i) => [l[0], l[0], l[2].name, l[2].iban, l[5], l[3], l[4], l[1] < 0 ? hrAmount(l[1]) : '', l[1] > 0 ? hrAmount(l[1]) : '',
        `CSV2026${String(1101 + i)}`]),
    ['Ukupno', '', '', '', '', '', '', hrAmount(csvOut), hrAmount(csvIn), ''],
].map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';

const dir = path.join(__dirname, '..', 'docs', 'samples');
fs.writeFileSync(path.join(dir, 'izvadak-primjer.xml'), camt);
fs.writeFileSync(path.join(dir, 'izvadak-primjer.csv'), csv);
console.log(`docs/samples/izvadak-primjer.xml: ${String(CAMT.length)} booked lines + 1 pending, opening ${eur(OPENING)}, closing ${eur(CLOSING)}`);
console.log(`docs/samples/izvadak-primjer.csv: ${String(CSV.length)} lines, in ${hrAmount(csvIn)}, out ${hrAmount(csvOut)}`);
for (const l of CSV) console.log(`   ${l[0]} ${hrAmount(l[1]).padStart(8)} ${l[1] < 0 ? 'out' : 'in '}  ${l[6]}`);
