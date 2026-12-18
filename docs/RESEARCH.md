# mojKlub: research

The evidence behind `IDEA-v2.md`: competitors in Croatia and the region, the world's club apps,
booking / tickets / streaming / sponsors, the Croatian rules for clubs, and the voting module.
Researched on **2026-11-11** by five research agents. Links were opened that day; where only a
search snippet was seen, the text says so.

> **Not legal or tax advice.** Lines marked **Conclusion** / **Concl.** are our reading, not the
> source's text. "Not found" means not found with web search on that day (the search budget ran
> out partway through some parts, so a few "not found" items may exist).
> Before the first club goes live, a lawyer and a tax adviser should check the fiscal setup,
> the voting clauses and the youth-streaming consent.

## Contents
- [1. Competitors in Croatia and the region](#1-competitors-in-croatia-and-the-region)
- [2. Club and team apps worldwide](#2-club-and-team-apps-worldwide)
- [3. Booking, tickets, streaming, fans, sponsors](#3-booking-tickets-streaming-fans-sponsors)
- [4. Croatian rules that shape the features](#4-croatian-rules-that-shape-the-features)
- [5. Voting and club governance (Glas kluba)](#5-voting-and-club-governance-glas-kluba)
- [6. Name candidates: domains and App Store](#6-name-candidates-domains-and-app-store)

---

## 1. Competitors in Croatia and the region

_Original title: Competitor scan for mojKlub: club software in Croatia and the region (as of 2026-11-11)_

**Limits:** the shared web-search budget (200 searches per turn) ran out partway through. After that I only fetched known sites directly, which is how e-klub.hr and Sportilus turned up. Facebook is mostly not indexed. "Not found" means not found with these tools, not that it doesn't exist. "© 2026" is the only page date most sites show. All pages were read on 2026-11-11. Facts carry a link; **Conclusion** marks my own reading.

### 1.1 Croatian club-management apps

**TimUI** – HR – [timui.hr](https://timui.hr)
- Features: member register with parents, attendance taken on the field, fee tariffs with **HUB3 2D slips**, booking from the bank statement.
- Also: lineups and per-player stats, a calendar for the club's fields and halls, e-mail campaigns, quarterly e-mail reports to parents.
- For football, handball and basketball.
- Price excl. VAT: **€19 (≤50 members), €39 (≤150), €59 (≤300), €89 (unlimited)** per month. The page says the free trial is 3 months in one place and 1 month in another.
- No card payments, fiscalization or chat. Number of clubs not stated (testimonials are placeholders).

**Sportini** – HR (obrt of Dario Zavišić, Vinkovci) – [sportini.eu](https://sportini.eu)
- Features: members, groups, attendance, **HUB3 slips plus camt.053 bank-statement import**, notifications, internal competitions.
- Parents use it in a mobile browser.
- Price incl. tax: **€39/month (≤150 athletes), €69 (≤400)**, plus a €29 add-on. 30-day trial.
- Text says "Prvih pet klubova…" (the first five clubs get setup help), so it is at launch stage.
- No card payments or fiscalization.

**e-klub.hr** – HR, by Pinehood – [e-klub.hr](https://e-klub.hr)
- Features: automatic fee debts, **HUB 3-A slips**, QR attendance, documents, equipment, audit log, PDF/CSV export.
- Price on request, by member count.
- Shows logos of HNK Maestral, KK Sokol, RK Adria and NK Gorostas.
- No fiscalization. A link to Slovenian e-klub.si was not found.

**MojKlub.hr** – .hr domain, built in BiH by zlatandev.com – [mojklub.hr](https://mojklub.hr), facts taken from its JS bundle
- Says it "zamjenjuje Excel tablice i Viber grupe" (replaces Excel sheets and Viber groups).
- Features: QR check-in, fees (entered by hand), parent role, competitions (league/cup/tournament), sponsor-income categories, Excel export.
- **"25 €"** per month, "Počni besplatno" (start free), 30–50% referral commission.
- Claims "Više od 20 klubova" (more than 20 clubs).
- No fiscalization and no card payments.

**SportyPlus** – HR – [sporty.plus](https://sporty.plus/hr), [pricing](https://sporty.plus/pricing)
- Features: court booking, memberships, invoices, leagues, tournaments and ELO ladders, chat, a "families" module, event tickets, shop, recorded match videos.
- Price: **€25 per active court per month** (capped at 10 courts); **€30/month** for schools and academies; **free for non-profits and volunteer clubs**.
- Clients: TK Zaprešić, TK Cmrok, Stars Open Tour.
- Split's city facilities use it for JUSOS Padel ([visitsplit](https://visitsplit.com/en/7493/padel-club-jusos-padel)).
- Fiscalization and card payments not mentioned.

**SAITO** – Riječki sportski savez (Rijeka sports federation), Erasmus+ project – [Novi list, 31 Aug 2026](https://www.novilist.hr/?p=1748118)
- Features: members, groups, training and competition planning, messaging to parents, fee tracking, health records.
- **Free pilot.**

**Fitko** – HR, WebTech – [fitko.app](https://fitko.app/softver-za-sportske-klubove)
- Built mainly for gyms: card and QR payments, **"fiskalizacija i e-računi" where required**, class booking, white-label app.
- Claims "70+ fitness brands". Price not public.
- The older desktop **FITKO** (Inter-biz, Varaždin) has a 2013 HR fiscal register and lists martial-arts clubs among users ([fitko.inter-biz.hr](https://fitko.inter-biz.hr/), last updated 2020–21).

**Sportilus** – HR (Sportilus j.d.o.o., Čakovec) – [sportilus.com](http://www.sportilus.com/)
- A sports directory and social profile site for athletes, clubs, venues and leagues. Not a management tool.

**Booking-only apps** (from the booking scan): PlayOff ([App Store](https://apps.apple.com/hr/app/playoff/id6449152333)) and Sliceer ([dnevnik.hr](https://dnevnik.hr/vijesti/tech/od-sada-na-sliceeru-mozete-pronaci-i-traziti-igrace-u-gradu-kojem-zelite---612024.html)).

**Not found** (domains don't resolve, no hits): Kluboteka, SportSoft, Klubio (.com returns 403), Teamo, Clubber, TeamUp, Sportilla (Cloudflare wall). sportplus.hr shows "U izradi" (under construction).

### 1.2 Regional apps

**Treniraj Lako** – Serbian-language, sells to RS, BiH and HR – [trenirajlako.com](https://trenirajlako.com/)
- **Silver €19.99, Gold €49.99, Platinum €99.99 per month.**
- Platinum adds:
  - **card payment from the parent app**
  - payment slips with barcode or IPS QR, for BiH, RS and HR
  - cash journal ("blagajna")
  - partner and sponsor invoices
  - trainer payouts
- Also: shop, events and results, and video analysis as an add-on.
- "Preko 40 klubova" (over 40 clubs). No fiscalization.

**e-klub.si** – SI, Datastat Ljubljana – [e-klub.si](https://e-klub.si/)
- Features: invoices with QR, bookkeeping and open items, **Slovenian fiscal cash-register module** (€10/month), attendance, messaging, SMS and e-mail, parent role.
- Price excl. VAT: **€30 / €76 / €138 per month** (price list from 1 Apr 2025).
- "Več kot 100" customers (over 100). The most mature product in the region.

**eKlub** – BiH – [eklub.ba](https://eklub.ba/), [App Store](https://apps.apple.com/ba/app/eklub-vo%C4%91enje-sportskog-kluba/id6807553297)
- Features: members, fees, attendance, parents, income and expenses, results and scorers.
- Free until the company is registered. Version 1.7.0 is from Nov 2026.

**Clubify** – RS, Pančevo – [App Store](https://apps.apple.com/hr/app/clubify-club-management/id6785544990)
- Features: fee status, attendance confirmation by parents, **medical-exam expiry alerts**.
- Free. Released July (2026, inferred).

**Evico** (RS) – [App Store](https://apps.apple.com/hr/app/evico/id6464058700). A free coach app; last updated March 2024.

**mTeamManagement** (mTeamPro, 2019) – [App Store](https://apps.apple.com/us/app/mteammanagement/id1460694660). Free; players, attendance, fees.

**Tribina.app** – country not stated – [tribina.app](https://tribina.app/)
- Fan and club platform: **QR ticket sales and scanning**, digital membership cards, fan voting, loyalty with **sponsor coupons**, webshop, training and attendance, parent portal.
- **€49 / €119 / €299 per month.** Its club counter shows "0".

**Fitbrry** (Bit Cubes doo, Serbian-language) – [fitbrry.com](https://fitbrry.com/). For gyms and clubs; price not public.

### 1.3 International apps

**Spond** (Norway)
- Has a **Croatian interface** ([App Store](https://apps.apple.com/hr/app/spond/id755596884)) but only 1 rating in the HR store.
- Free; payments cost **€0.20 + 2.5%** ([help](https://help.spond.com/app/en/articles/118091-payments-costs-in-the-spond-app)).
- Whether Croatian clubs can get payouts: **not confirmed**. Spond Club is open only in NO, UK, US, CA and IE ([help](https://help.spond.com/club/en/articles/185666-about-spond-club)).

**Sportlyzer** (Estonia)
- Has a Croatian page and a Croatian coach app. Free plan, or €1000/year ([pricing](https://www.sportlyzer.com/pricing/)).
- No HR clubs named.

**ProTrainUp** (Poland)
- Has a Croatian page. Lists the Slovenian football federation (NZS) and NK Kalcer Radomlje as customers, no HR clubs ([customers](https://protrainup.com/hr/customers)).

**360Player, Heja, SportEasy, TeamPlus:** no Croatian interface, 0–28 ratings in the HR App Store. Veo has 53.

**HR clubs telling parents to install Spond, Heja etc.: not found.**

**Playtomic** has many padel clubs in Zagreb, Osijek, Cavtat and Pula ([e.g.](https://playtomic.com/clubs/padel-dubrava)). MATCHI is used by Padel Club Dalmatia ([MATCHI](https://www.matchi.se/venues/2155?lang=en_US)).

### 1.4 Federation and state systems clubs already use

**HNS (football and futsal):**
- **COMET** (Analyticom) handles registration, lineups and the match report ([HNS rulebook](https://nsosijek.hr/vijesti/vijesti_HNS_Pravilnik_o_statusu_igracairegistracijama.pdf), [COMET Football app](https://apps.apple.com/de/app/comet-football/id1568506776)).
- **Semafor** ([semafor.hns.family](https://semafor.hns.family/)) shows results and stats down to county leagues.
- Analyticom documents REST, Data and LIVE APIs, each needing a key from the federation ([REST](https://kb.analyticom.de/comet/comet-rest-api)).
- Analyticom also makes its own club app, **COMET Play**.

**Other federations:**
- Basketball (HKS): players must be in its **digital ID app** to play ([HKS](https://www.hks-cbf.hr/dokumenti/)).
- Handball (HRS): transfer-release portal [hrs.rukomet.app](https://hrs.rukomet.app/).
- Tennis (HTS): [tournamentsoftware](https://hts.tournamentsoftware.com/).

**The state:**
- Clubs must keep athlete records in the national sports information system ([sport.gov.hr](https://sport.gov.hr/); [Sports Act Art. 66](https://www.zakon.hr/z/300/)). There is **no API** ([Rulebook NN 138/2023](https://narodne-novine.nn.hr/clanci/sluzbeni/2023_11_138_1879.html)).
- Zagreb clubs use **ZG sport** for city funding and registers ([zgsport.hr](https://www.zgsport.hr/sustav-zg-sport)).
- A members list with OIB is mandatory ([Associations Act Art. 12](https://www.zakon.hr/z/64/Zakon-o-udrugama)).
- **Fiscalization applies only to udruge that pay profit tax or VAT.** Whether a membership fee counts as economic activity is decided case by case ([Porezna opinion 20 May 2026](https://porezna-uprava.gov.hr/Misljenja/Detaljno/2720), [Fiscalization Act NN 89/25](https://narodne-novine.nn.hr/clanci/sluzbeni/2025_06_89_1233.html)).

### 1.5 Ticketing and streaming

**Ticketing:**
- **Entrio:** 8.5% + VAT commission, plus a €1–1.50 fee paid by the buyer ([entrio.hr/organize](https://www.entrio.hr/organize); figures seen in search snippets).
- **Ulaznice.hr** serves HNS, the national federations, Dinamo, Rijeka, Cibona and other top clubs ([about](https://www.ulaznice.hr/web/about-us/1?lang=en)).
- **Mojekarte** serves Hajduk and Rijeka ([case](https://mojekarte-site.pages.dev/en/case-studies/nogometni-klub-reka)).
- Amateur clubs using any of these: not found.

**Streaming:**
- MAXSport holds the rights from the top league down to the second tier ([tportal](https://www.tportal.hr/sport/clanak/shnl-na-maxsportu-do-2031-godine-20250625)).
- HKS has 29 Pixellot cameras ([Pixellot](https://www.pixellot.tv/?p=115422)).
- Veo is bought by individual clubs, e.g. NK Zadarnova through a donation ([Zadar TV](https://zadar.tv/nk-zadarnova-unapreduje-skolu-nogometa-uz-veo-kameru/)).
- A streaming platform for lower leagues: not found.

### 1.6 Name check: "mojKlub" is taken

| Where | What it is |
|---|---|
| **mojklub.hr** | A live sports-club management tool (above). Domain registered 2026-10-20. |
| **mojklub.eu** | "Moj klub – Aplikacija za vođenje klubova", a coming-soon page with an HR phone number ([mojklub.eu](https://mojklub.eu/)) |
| **hrs.rukomet.app** | The handball federation's portal, page title **"MojKLUB"** ([link](https://hrs.rukomet.app/)) |
| **moj-klub.hr** | A fan-merchandise shop, MORIA SOLUTIONS d.o.o. ([link](https://moj-klub.hr/)) |
| **mojklub.app** | A Polish club app ("MójKlub") |
| App Store | "mojA Klub", a betting loyalty app from Banja Luka ([App Store](https://apps.apple.com/hr/app/moja-klub/id6754849873)) |

Trademarks (EUIPO, DZIV): not checked.

**Conclusion:** rename the product.

### 1.7 Comparison table

✓ = yes · ~ = partly · — = not mentioned

| Product | Country | Price model | Members/fees | Payments/fiscal | Attendance | Training plans | Matches/stats | Comms/chat | Booking | Ticketing | Streaming | Sponsors/shop | Parents/kids |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| TimUI | HR | €19–89/mo by members | ✓ | HUB3; no card or fiscal | ✓ | ~ schedule | ✓ lineups, player stats | e-mail | ~ own halls | — | — | — | ~ e-mail reports |
| Sportini | HR | €39/€69 + €29 add-on | ✓ | HUB3, camt.053 | ✓ | ~ | ~ internal | notifications | — | — | — | — | ✓ |
| e-klub.hr | HR | on request | ✓ | HUB 3-A | ✓ QR | — | — | reminders | — | — | — | — | — |
| MojKlub.hr | BiH dev / .hr | €25/mo flat | ✓ | entered by hand | ✓ QR | ~ | ~ competitions | notifications | — | — | — | ~ sponsor income | ✓ |
| SportyPlus | HR | €25/court; free for non-profits | ✓ | invoices; fiscal not mentioned | ~ | ~ | ✓ leagues | ✓ chat | ✓ | ~ events | ~ recorded video | ✓ shop | ~ families |
| SAITO (Rijeka) | HR | free pilot | ✓ | — | ~ | ✓ | ~ | ✓ | — | — | — | — | ✓ |
| Fitko | HR | not public | ✓ | card, QR, fiscal, e-invoice | ✓ | ✓ | — | ✓ | ✓ classes | — | — | — | ~ |
| Treniraj Lako | RS/region | €19.99–99.99/mo | ✓ | slips/IPS QR, card, cash journal; no fiscal | ✓ | ✓ | ~ results | ✓ | — | — | ~ video analysis | ✓ shop, sponsor invoices | ✓ app |
| e-klub.si | SI | €30–138/mo + VAT | ✓ | invoices, books, SI fiscal | ✓ | ~ | ~ | ✓ + SMS | — | — | — | — | ✓ |
| eKlub | BiH | free for now | ✓ | — | ✓ | ~ | ~ scorers | push | — | — | — | — | ✓ |
| Clubify | RS | free | ✓ | — | ✓ | ~ | — | notices | — | — | — | — | ✓ |
| Tribina.app | ? | €49–299/mo | ✓ cards | not mentioned | ✓ | ✓ | ~ lineups, fan votes | ✓ | — | ✓ QR | — | ✓ loyalty, coupons, shop | ✓ |
| Spond | NO | free + €0.20 + 2.5% | ~ | card; HR payouts unconfirmed | ✓ | — | — | ✓ | — | — | — | — | ✓ |
| Sportlyzer | EE | free / €1000/yr | ✓ | invoicing | ✓ | ✓ | — | SMS/e-mail | — | — | — | — | ✓ |
| Playtomic | ES | quote + commission | — | card | — | — | — | — | ✓ padel | — | — | — | — |
| COMET + Semafor | HNS | mandatory | registration | — | — | — | ✓ official | — | — | — | — | — | — |
| Entrio / Ulaznice.hr | HR | 8.5% + VAT + buyer fee | — | card | — | — | — | — | — | ✓ | — | — | — |

### 1.8 Gaps nobody in the region covers (conclusions)

1. **Croatian club treasury.** No HR club app mentions fiscal receipts, a cash book, or the single-entry books an udruga must keep ([NN 121/14](https://narodne-novine.nn.hr/clanci/sluzbeni/2014_10_121_2300.html)). Fiscalization only exists in gym tools (Fitko) and the Slovenian e-klub.si. Note that it is mandatory only for clubs that pay profit tax or VAT.
2. **Card payment of fees with Croatian payouts.** All HR apps stop at HUB3 slips. Only Treniraj Lako offers card payment (top tier, Serbia-oriented); Spond's HR payouts are unconfirmed.
3. **Required outputs.** Nobody advertises:
   - a members list in the statutory format
   - exports to the national athlete records or ZG sport
   - medical-certificate tracking (only Clubify, in Serbia)
4. **COMET integration.** No local app reads COMET or Semafor; only Analyticom's own COMET Play does.
5. **Cheap, fiscalized gate ticketing for amateur clubs.** Entrio and Ulaznice.hr serve pro clubs; Tribina has QR tickets but no fiscalization.
6. **Lower-league and youth streaming with sponsor overlays:** nothing found.
7. **Real sponsor management** (contracts, exposure reports): only coupons (Tribina) or invoices (Treniraj Lako).
8. **Booking for futsal, football and municipal halls.** SportyPlus and Playtomic cover racket sports and padel.
9. **One product for the board and for court owners covering fees, treasury, booking, tickets and streaming:** none found.

**Overall:** the core of members, attendance and HUB3 fees is crowded. At least 5 tools launched in 2025–26 at €19–39/month, and SportyPlus is free for non-profits. Differentiation has to come from gaps 1–7.

---

## 2. Club and team apps worldwide

_Original title: Global club and team app landscape: feature inventory (researched 2026-11-11)_

**What limited this research:**
- **Web search budget ran out.** The shared search budget ran out partway through, so the sweep for new 2025–2026 entrants is incomplete. Everything after that point came from fetching vendor pages directly.
- **Review sites blocked me.** Capterra and G2 returned 403. Google Play pages did not render, and I did not check Reddit. Complaints therefore come from Trustpilot and the App Store.
- **Page dates.** Most vendor pages show only "© 2026". I give a specific date wherever a page had one.

**Changes since the brief was written:**
- **Teamer has closed.** Its site says it shut down on 5 Oct 2026 and points users to Pitchero ([teamer.net](https://www.teamer.net/)).
- **SportsEngine is no longer NBC's.** PlayMetrics bought it from Versant in May 2026 ([SVG, 4 May 2026](https://www.sportsvideo.org/2026/05/04/playmetrics-acquires-sportsengine-from-versant/)).
- **NCSI went to LeagueApps.** NCSI, the background-check company SportsEngine had owned since 2017, was left out of that sale. LeagueApps bought it on 8 Jul 2026 ([YSBR](https://youthsportsbusinessreport.com/?p=27025)).
- **Holdsport and SportMember are one company** (Holdsport.dk ApS). They have identical price structures, so I profile them as one.
- **Team App is now "Stack Team App".**
- **Clubee changed model.** It now sells to federations, which give their clubs access for free.

---

### 2.1 Profiles

**Spond (Norway)**, [spond.com](https://www.spond.com/), for teams and whole clubs
- **Model:** free, with no subscription; Spond earns a fee on each payment.
  - Fees: 2.5% + €0.20 in the EU/Ireland, 2.5% + £0.20 in the UK, 3.29% + $1 in the US, 2.99% + 2 NOK in Norway.
  - Norway only: an extra 27 NOK per paid membership fee reported to NIF, the national sports federation.
  - The club absorbs the fee by default but can pass it on to members ([help, "updated this week"](https://help.spond.com/club/en/articles/58192-what-is-the-transaction-fee-in-spond-club)).
- **Team app:** groups, events, invites with reminders, availability requests, guardian accounts, file storage, messaging, payments and group fundraising.
- **Spond Club:** members and groups, registration forms, booking forms for courses and camps, subscriptions, invoices, settlement reports, club website, the "Spond Discover" club listing, NIF integration (Norway) and GDPR documentation ([help centre](https://help.spond.com/club/en/)).
- **Superdraw:** a monthly prize draw run across all of Spond's clubs (details in section 3) ([help](https://help.spond.com/en/articles/25749-what-is-spond-superdraw), [launch post](https://www.spond.com/news-and-blog/spond-to-fuel-grassroots-fundraising-with-monthly-10k-superdraw/)).
- **Not found:** lineups, stats, training tools, ticketing, facility booking.

**TeamSnap (US)**, for teams and, through TeamSnap ONE, for clubs and leagues
- **Team plans** ([teams page](https://www.teamsnap.com/teams)):
  - Free: up to 15 players, with ads.
  - Premium: $10.83/month billed annually ($18.99 monthly), up to 40 players.
  - Ultra: $13.75/month billed annually, unlimited roster.
- **Clubs:** TeamSnap ONE is priced by quote, and processing rates are not published ([pricing](https://www.teamsnap.com/pricing)).
- **Team features:** chat and email, availability (Premium only), assignments, lineups, payments, photos, team store, practice plans and drills (Premium).
- **2026 TeamSnap ONE releases** ([release notes](https://teamsnapone.launchnotes.io)):
  - Website widgets (May 2026).
  - Clips cut from stream replays (May 2026).
  - Invoicing (June).
  - League auto-scheduler (Aug).
  - Custom registration eligibility rules (Sep).
  - Team management on the web (Sep).
  - Volunteer sign-ups (Nov).
- **Streaming:** XbotGo AI camera with auto-tracking, live streaming and one-tap highlights (announced 22 Apr 2026, [announcement](https://www.teamsnap.com/blog/announcements/teamsnap-xbotgo-partner-redefine-youth-sports-streaming-industry-first-fully-integrated-ai-powered-experience)).
- **Sponsorship marketplace** that connects organisations with sponsors.

**SportsEngine (US, now owned by PlayMetrics)**
- **HQ** (page last modified 18 Aug 2026, [HQ](https://www.sportsengine.com/hq)): registration, payments, eligibility, memberships, auto-scheduling, tournaments, volunteers, uniforms, website, team app and background checks. Insurance/waivers and live streaming are add-ons. Pricing is by quote.
- **Motion** (for class-based sports): $295 setup, then a 1% tech fee plus 2.9% + $0.30 per payment. It has payment plans, waivers and point of sale ([pricing, modified 27 Apr 2026](https://www.sportsengine.com/pricing)).
- **Play:** live and on-demand streaming, athlete highlights, and ads shown to viewers ([Play, modified 19 Dec 2025](https://www.sportsengine.com/play)).

**LeagueApps (US)**, for clubs and leagues
- **Model:** no subscription; a percentage of each online payment plus a one-time setup fee. Add-ons (branded app, custom website) cost a yearly fee. Payments go through Stripe, and LeagueApps returns its fee when a payment is refunded ([pricing](https://leagueapps.com/pricing/)).
- **Features:** registration, payment plans and auto-billing, credits, scheduling, facilities, reporting, integrations, a mobile app (RSVP, chat, photos) and custom WordPress websites ([home](https://leagueapps.com/)).
- **Background checks:** added through the NCSI purchase (July 2026).

**Heja (Sweden)**, for youth teams
- **Model:** free with ads. Team Pro starts at $8.33 (billing period not stated). Pro Max removes ads for everyone. Club deals by contact ([pricing](https://heja.io/pricing)).
- **Free:** schedule, RSVP with automatic reminders, chat with read receipts, documents.
- **Pro adds:** desktop access, payment tracking and reminders, attendance stats, polls.
- **Other:** carpools arranged in chat, and per-player fundraising webshops with goals ([home](https://heja.io/)).

**SportEasy (France)**, for teams and clubs
- **Teams:** free up to 30 members (with ads); Premium €9.99/month or €69/year ([team plans](https://www.sporteasy.net/en/teams/team-offers/)).
- **Clubs:** €0.33–0.45 per member per month. The "Sponsors" plan (€0.48) adds sponsor visibility in the app ([club plans](https://www.sporteasy.net/en/clubs/plans/)).
- **Features:** lineups, game sheets, live stats and player stats, post-match votes and ratings, fee collection, tasks, attendance history, newsletters.

**360Player (Sweden)**, for whole clubs; price by quote based on members and modules ([pricing](https://www.360player.com/pricing))
- **Payments:** instalments, automatic reminders, retries of failed cards; Swish, card and Fritidskortet.
- **Registration:** packages with their own eligibility rules, tryouts, and drag-and-drop team drafting.
- **Scheduling:** conflict detection to prevent double bookings.
- **Communication:** moderated chat; parents automatically see chats between a minor and an adult.
- **Development:** training library with 612 exercises and animated drills, video analysis, player development goals and evaluations, load and minutes stats.
- **Other:** leagues and tournaments; attendance sent automatically to IdrottOnline (Swedish sports federation's system) for LOK-stöd (Sweden's state grants for youth activity) ([features](https://www.360player.com/features)).

**Pitchero (UK)**, for clubs ([pricing](https://www.pitchero.com/pricing), [features](https://www.pitchero.com/features))
- **Plans:**
  - Free: 1 team, ads, no payments.
  - Standard: £38/month, up to 20 teams, fees from 2.42% + 17p.
  - Pro: £99/month, unlimited teams, fees from 1.67% + 15p, no ads.
- **Features:** website and app, membership, match and camp fees, availability and team selection, lottery (The Fundraising Club Lottery), sponsors, donations, fixtures and tables linked to a central UK competitions database, ticketing (listed in the menu only).

**Team App / Stack Team App (Australia)**
- **Model:** free, funded by ads; fees on Store payments; teams or members can pay to remove ads ([cost FAQ, edited 2026-04-14](https://support.teamapp.com/en/knowledgebase/5-general-faqs/docs/97-cost-of-team-app)).
- **Features:** news push, chat, RSVP and attendance, Team Payments, Store (tickets, merchandise, memberships), access groups, links to ladders and live scores, surveys, and sponsor banners the club can sell ([App Store](https://apps.apple.com/au/app/stack-team-app/id625607532)).

**Clubforce (Ireland)** ([pricing](https://www.clubforce.com/pricing), [lotto](https://clubforce.com/products/club-lotto/))
- **Plans:** Membership €25/month, Fundraising €25/month, Bundle €35/month (all billed annually); Connect Pro +€25/month. Transaction fees not shown.
- **Lotto:** weekly lotto, 50/50 and split-the-pot draws, auto-renewing entries, and **Tap to Pay on a phone to sell entries at matches**.
- **Other:** Marketplace (tickets, kit, donations, payment links), website builder with fixtures, Connect app, branded app with sponsor slots (Connect Pro), multi-club setup for governing bodies, ISO 27001 certification.

**SportMember / Holdsport (Denmark)** ([prices](https://www.sportmember.co.uk/en/prices), [features](https://www.sportmember.co.uk/en/features), [Holdsport prices](https://www.holdsport.dk/en/prices))
- **Plans:** Basic free; PRO £0.16 per member per month (minimum £22). Add-ons: CMS website, widgets, bookkeeping (100 kr/month, Holdsport).
- **Features:** recurring fees, MobilePay, webshop, ticketing, **court, pitch and equipment booking**, lineup builder, stat tracker, match reports, and a clubhouse **info screen** showing pitch and locker-room allocation.

**TeamLinkt (Canada)** ([pricing, dated 10 Nov 2026](https://www.teamlinkt.com/pricing))
- **Model:** core is free "forever", paid for by a per-transaction rate (club absorbs it or passes it on) and a banner ad in the app.
- **Add-ons:** Operations $425/year (tournaments, officials assigning); Revenue $425/year (fundraising, sponsor and ad management, store); both $795/year.
- **Core:** custom forms with instalments, chat, RSVP, live scoring and standings, website builder, reporting.
- **Streaming:** an older, undated vendor page says phone streaming is free in the team app ([vendor page](https://teamlinkt.com/?p=11035)). The new pricing page does not mention it.

**PlayHQ (Australia)**, for associations and governing bodies
- **Pricing:** per registration ($10/$8/$6 tiers) plus 1.99% registration fee + 1.99% merchant fee + $0.30. I saw these figures only in a search snippet of [get.playhq.com/pricing](https://get.playhq.com/pricing) and could not open the page.
- **Features** ([features](https://get.playhq.com/features)): fixtures, venue allocation, live scoring, stats, standings, merchandise, white-label apps, Working with Children checks, transfers, disciplinary records, fundraising, best-player voting.
- **TeamPay:** match-day fees paid before the game, reminders starting 3 hours before tip-off, automatic forfeit fees, a fee paid by the player ([TeamPay](https://get.playhq.com/teampay)).

**Laget.se (Sweden)** ([prices](https://www.laget.se/price.html), [home](https://www.laget.se/))
- **Model:** club base licence of 1,499 SEK/year (price change announced on the [laget.se blog](https://bloggen.laget.se/information/prisjustering-av-grundlicensen/), via search). Team packages per group: Bronze free with ads, Silver about 49 SEK/month, Gold about 159 SEK/month and ad-free. A service fee is added to member invoices.
- **Features:** membership invoicing with OCR auto-matching, accounting export, LOK attendance reporting, camp registrations, websites with tables, free SMS.
- **Fundraising:** **Swish fundraising campaigns** and **monthly donors by direct debit** (15% fee per transaction, via a search snippet of [info.laget.se](https://info.laget.se/manadsgivare)).

**MyClub (Finland)** ([prices, "valid from 1.1.2026"](https://www.myclub.fi/hinnasto))
- **Plans:** €6 or €9.10 per month per 50 members, or €450/month flat.
- **Paid add-ons:**
  - Accounting €20/month; bank connection.
  - E-invoicing €0.69 per invoice; webstore €0.49 per order.
  - Website €49/month.
  - Shift planning (volunteer duties).
  - Contracts.
  - Integrations with the Finnish FA (Palloliitto) and Qridi Sport.
  - API.
- **Other:** family app covering several clubs; course registrations.

**SpielerPlus (Germany)** ([home](https://www.spielerplus.de/), [Premium](https://www.spielerplus.de/en/premium/onboarding/index), [App Store DE](https://apps.apple.com/DE/app/id914253760))
- **Model:** free up to 30 members, with ads. Team Premium is bought in the app for €5.99–105.99 depending on term.
- **Features:**
  - **Team kitty and fines catalogue**: the Mannschaftskasse and Strafenkatalog.
  - Carpools, lineup templates, game reports, polls, parent accounts.
  - Roles such as treasurer.
  - The app comes in 10+ languages.

**easyVerein (Germany)** ([home](https://easyverein.com/), [prices](https://easyverein.com/vereinsverwaltungssoftware/preise/))
- **Pricing:** €19.38–41.99/month for 100–500 members (15% off yearly); free demo for up to 10 members.
- **Features:** SEPA direct debit, online banking, DATEV export (German accounting standard), **reads and writes ZUGFeRD e-invoices**, room and resource booking, meeting minutes, inventory, chat with polls, REST API, multi-club setup for federations, and an AI support chatbot (support only).

**ClubDesk (Switzerland)** ([home, news dated 09.11.2026](https://www.clubdesk.ch/de/startseite))
- **Pricing:** free for 50 members with all modules; CHF 13–41/month for up to 1,000 members.
- **Features:** website, QR-bill invoices with payment import, matching and reminders, full double-entry bookkeeping with VAT, TWINT donation campaigns. No native app.

**Jersey Watch (US)** ([pricing](https://www.jerseywatch.com/pricing))
- **Pricing:** $19 for the first month, then $348/year; 3.5% + $1 per transaction.
- **Features:** website with free migration from your old site, registration, background checks, donations, text messages.

**Clubee (France)** ([get.clubee.com, dated 3 Nov 2026](https://get.clubee.com/))
- **Model:** the federation buys the platform and its clubs get it free.
- **Features:** licences, sanctions, digital game sheets, results shared between federation and members, sponsorship module, fan shop. Integrations with DATEV, QuickBooks, Stripe and DOSB (German Olympic Sports Confederation). Claims "400+ workflows, 2M+ AI-assisted actions per year".

**Sportlyzer (Estonia)** ([pricing](https://www.sportlyzer.com/pricing))
- **Pricing:** free tier; full package €1,000/year.
- **Features:** training planning, player evaluation and testing, training feedback, group invoicing with bank-statement import, heart-rate monitor sync.

**GotSport / Stack Sports (US)**
- **GotSport** ([home](https://home.gotsport.com/)): registration, competitions, **referee assigning and payment**, team app with player ID cards. Price by demo. The footer names GotSoccer LLC; I could not confirm whether it belongs to Stack Sports.
- **Stack Sports** ([home, 2026-06-08](https://www.stacksports.com/)): SaaS plus payment-processing revenue, $1B+ processed per year.

**coachbetter (Switzerland)** ([app pricing](https://www.coachbetter.com/coachbetter-app/pricing), [home](https://www.coachbetter.com/))
- **Coach app:** $6.99, $12.99 or $159.99/year tiers; Manchester City "CityCoach" content as a $59.99 add-on.
- **Features:** 1,000+ drills, AI assistant, development pathways; Club OS (registration, dues) by quote.

**Notable additions (not confirmed as 2025–2026 launches)**
- **TidyHQ (Australia):** free Starter; Pro $690/year ([hackceleration 2026 list](https://hackceleration.com/labs/best/sports-club-management-software)).
- **Teamo (UK):** **deferred micro-payments** (details in section 3) ([2022 post](https://sites.teamo.chat/teamo/news/deferredpayments)).
- **ClubSpot (Ireland):** lotto with auto-renew, facility booking, ticketing ([Sep 2025](https://www.clubspot.app/post/boosting-club-revenue-made-simple-the-clubspot-lotto-solution)).
- **PLAI Sport:** no subscription, fee per payment only ([help, 8 Sep 2026](https://intercom.help/plai-sport/en/articles/16608181-how-fees-work-on-plai)). Its country is not stated.

---

### 2.2 Feature × product matrix

**Legend:**
- ✓ = confirmed on a vendor page.
- ◐ = partly, limited, or a paid add-on.
- – = not found on the pages I checked (it may exist deeper in the product).
- ? = conflicting or could not be verified.

#### A. Team and club apps

| Feature | Spond | TeamSnap | Heja | SportEasy | SpielerPlus | TeamApp | TeamLinkt | 360Player | coachbetter | Pitchero | Clubforce | SportMember |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Free for a whole club | ✓ | ◐ | ✓ | ◐ | ◐ | ✓ | ✓ | – | – | ◐ | – | ✓ |
| Online registration forms | ✓ | ✓ | – | ✓ | – | ◐ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Waivers/medical/documents | ◐ | – | ◐ | ◐ | ◐ | ◐ | ◐ | ◐ | – | – | – | ◐ |
| Recurring fees/subscriptions | ✓ | ? | – | ✓ | ◐ | – | ? | ✓ | ◐ | ✓ | ◐ | ✓ |
| Instalments/payment plans | ? | – | – | – | – | – | ✓ | ✓ | – | – | – | – |
| Local methods/bank debit | – | – | – | – | – | – | – | ✓ Swish | – | – | ◐ tap | ✓ MobilePay |
| Automatic payment reminders | ◐ | – | ◐ | ◐ | ◐ | – | ◐ | ✓ | – | – | ◐ | – |
| Accounting/finance reports | ◐ | ◐ | – | – | ◐ | – | ◐ | ◐ | ◐ | – | ◐ | ✓ add-on |
| RSVP/availability + reminders | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ◐ | ✓ |
| Carpool | – | – | ◐ | – | ✓ | – | – | – | – | – | – | – |
| Duty/volunteer rosters | – | ✓ | – | ✓ | ◐ | – | ◐ | – | – | – | – | – |
| Chat + push | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Parent/guardian accounts | ✓ | ✓ | ◐ | ? | ✓ | ◐ | ◐ | ✓ | – | – | – | ✓ |
| Training planner/drills | – | ✓ | – | – | ◐ | – | – | ✓ | ✓ | – | – | – |
| Player development/evaluations | – | – | – | ◐ | – | – | – | ✓ | ✓ | – | – | – |
| Video/highlights | – | ✓ | – | – | – | – | ◐ | ✓ | ◐ | ◐ | – | – |
| Lineups | – | ✓ | – | ✓ | ✓ | – | – | – | ◐ | ✓ | – | ✓ |
| Live score/stats | – | ◐ | – | ✓ | ◐ | ◐ | ✓ | ✓ | ◐ | ◐ | ◐ | ✓ |
| League/competition/results feed | – | ✓ | – | ◐ | ◐ | ◐ | ✓ | ✓ | – | ✓ | ◐ | ◐ |
| Website builder | ✓ | ✓ | – | ◐ | – | ✓ | ✓ | ✓ | – | ✓ | ✓ | ✓ |
| Shop/merchandise | – | ✓ | ◐ | – | – | ✓ | ◐ | ◐ | – | ◐ | ✓ | ✓ |
| Lotto/raffle | ✓ | – | – | – | – | – | – | – | – | ✓ | ✓ | – |
| Other fundraising/donations | ✓ | – | ✓ | – | – | – | ◐ | – | – | ✓ | ✓ | – |
| Sponsor tools | – | ✓ | – | ✓ | – | ✓ | ◐ | – | – | ✓ | ✓ | – |
| Ticketing | – | – | – | – | – | ✓ | – | – | – | ◐ | ✓ | ✓ |
| Live streaming | – | ✓ | – | – | – | – | ? | – | – | – | – | – |
| Facility booking | – | – | – | – | – | – | – | ◐ | – | – | – | ✓ |
| Fines/team kitty | – | – | – | – | ✓ | – | – | – | – | – | – | – |
| AI features | – | ✓ | – | – | – | – | – | – | ✓ | – | – | – |
| Federation/state integration | ✓ NIF | – | – | – | – | – | – | ✓ RF | – | ◐ | ◐ | ◐ |
| Safeguarding/child protection | ◐ | – | ◐ | – | – | ◐ | – | ✓ | – | – | ◐ | ◐ |
| Ads in free tier | – | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | – | – | ✓ | – | ? |

#### B. Admin, league and membership suites

| Feature | SportsEngine | LeagueApps | PlayHQ | GotSport | JerseyWatch | Laget.se | MyClub | easyVerein | ClubDesk | Clubee | Sportlyzer |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Free for a whole club | – | – | – | – | – | ◐ | – | – | ✓ ≤50 | ✓ via fed. | ◐ |
| Online registration forms | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | – | ✓ | ✓ |
| Waivers/medical/documents | ✓ | ? | ◐ | – | – | – | ◐ | ◐ | – | ◐ | – |
| Recurring fees | ✓ | ✓ | ◐ | – | – | ✓ | ✓ | ✓ | ✓ | ◐ | ✓ |
| Instalments | ✓ | ✓ | ✓ | – | – | – | – | – | – | ? | – |
| Bank debit/local methods | ✓ ACH | – | – | – | – | ✓ OCR/Swish | ✓ e-invoice | ✓ SEPA | ✓ QR/TWINT | ? | ◐ |
| Automatic reminders | ◐ | ◐ | ✓ | – | – | ✓ | ✓ | – | ✓ | ? | ✓ |
| Accounting/export | ✓ | ✓ | ✓ | – | – | ✓ | ✓ | ✓ DATEV | ✓ full | ✓ | – |
| RSVP/attendance | ✓ | ✓ | – | ◐ | – | ✓ | ✓ | ✓ | ✓ | ? | ✓ |
| Duty/volunteer rosters | ✓ | – | – | ✓ referees | – | – | ✓ | ✓ | – | – | – |
| Chat + push | ✓ | ✓ | ✓ | ✓ | ◐ SMS | ✓ | ✓ | ✓ | ◐ email | ✓ | ✓ |
| Parent accounts | ? | ✓ | ✓ | – | – | – | ✓ | – | – | ✓ | ✓ |
| Training/development | – | – | – | – | – | – | ◐ | – | – | – | ✓ |
| Live score/stats | ◐ | – | ✓ | ✓ | – | – | – | – | – | ◐ | – |
| League/competition/results | ✓ | ✓ | ✓ | ✓ | ◐ | ✓ | – | – | – | ✓ | – |
| Website builder | ✓ | ✓ | ✓ | – | ✓ | ✓ | ◐ | ◐ | ✓ | ✓ | ◐ |
| Shop/merchandise | ✓ | – | ✓ | – | – | – | ✓ | ◐ | – | ✓ | – |
| Fundraising/donations | – | ◐ | ✓ | – | ✓ | ✓ | – | – | ✓ | – | – |
| Sponsor tools | ◐ | – | – | – | – | ◐ | – | – | ◐ | ✓ | – |
| Live streaming | ✓ | – | – | – | – | – | – | – | – | – | – |
| Facility booking | – | ✓ | ✓ | – | – | – | – | ✓ | – | – | – |
| AI features | – | – | – | – | – | – | – | ◐ | – | ✓ | – |
| Federation integration | ◐ | ◐ | ✓ | ◐ | – | ✓ LOK | ✓ | ✓ | – | ✓ | – |
| Background checks/safeguarding | ✓ | ✓ | ✓ | – | ✓ | – | ◐ | – | – | ◐ | – |

Table B omits the rows that were empty for every suite: carpool, lineups, video, lotto, ticketing, fines/kitty and ads.

---

### 2.3 Features only one or two apps have that are worth copying

1. **Spond Superdraw.** A monthly prize draw run across all of Spond's clubs.
   - Spond guarantees a £10k top prize and the club keeps 65% of the entries it sells. One Spond blog post says 50%.
   - Spond offers free postal entry so the draw is legal in Great Britain.
   - Croatia would need a legal check under its gambling law.
2. **Clubforce: lotto and 50/50 draws with auto-renewing subscriptions, sold through Tap to Pay on a volunteer's phone at matches.** ClubSpot copies the auto-renew model.
3. **Teamo: deferred payments.** Small match fees are pooled so the fixed card fee is charged once. Teamo estimates £450 a year saved for a 200-member club.
4. **PlayHQ TeamPay.** Match fees are paid before the game, reminders start 3 hours before tip-off, and forfeit fees are charged automatically.
5. **360Player safeguarding.** Parents automatically see any chat between a minor and an adult, with no setup.
6. **360Player registration.** Packages with tryouts and drag-and-drop team drafting.
7. **Automatic attendance reporting to the public grant system** (360Player and Laget.se, for Sweden's LOK-stöd). My inference: in Croatia the equivalent would be reports to city sports associations.
8. **SpielerPlus Strafenkatalog and Mannschaftskasse.** A fines catalogue and team kitty with notifications.
9. **Heja per-player fundraising webshop** with a progress goal.
10. **Laget.se Swish campaigns and recurring monthly donors**, plus OCR invoice matching. My inference: the Croatian equivalent is HUB-3 payment slips with a reference number (poziv na broj) matched automatically.
11. **ClubDesk: QR-bill invoicing and full double-entry bookkeeping with VAT.** easyVerein reads and writes ZUGFeRD e-invoices. Both are close to Croatian e-invoicing and fiscalization needs.
12. **TeamSnap with the XbotGo AI camera.** Roster data feeds the camera, the camera produces stats, and parents get one-tap highlights. TeamSnap also lets users cut 30/60-second clips from replays.
13. **SportsEngine Play** shows ads to stream viewers as a revenue source.
14. **TeamLinkt "free forever" core** with paid revenue add-ons. Older pages say phone streaming is free.
15. **SportMember clubhouse info screen** showing which pitch and locker room each team has.
16. **MyClub volunteer shift planning** (for example kiosk duty) and one family app across several clubs.
17. **Voting after matches**: SportEasy ratings and PlayHQ best-player voting.
18. **Clubee's federation-paid model**: clubs get the product free through their federation.
19. **TeamSnap sponsorship marketplace** that matches local sponsors to clubs.

---

### 2.4 Common complaints (opportunities)

Heja had no reviews on Trustpilot. In its place I used SpielerPlus, which claims 5M+ users.

**TeamSnap.** Trustpilot 1.1 from 695 reviews ([Trustpilot](https://www.trustpilot.com/review/teamsnap.com)).
- Surprise admin and convenience fees, and billing after cancelling.
- Email-only support, with one reviewer waiting 10 days.
- Ads and upsell prompts in the free tier.
- Login and magic-link failures, and accounts that are hard to delete.
- After the switch to TeamSnap ONE, a club said desktop scheduling and invoicing were missing.
- Parents say they use it only because their club forces them to.

**Spond.** Trustpilot 2.6 from 62 reviews ([Trustpilot](https://uk.trustpilot.com/review/spond.com)).
- Layout bugs in the new version; one 4 Nov 2026 reviewer says "the AI rewrite isn't going well".
- The registration screen breaks with large phone fonts.
- Calendar sync shows events the user has not signed up for.
- Members of a large group could see each other's email addresses.
- Fundraiser and payment funds held for hours, and in a 2024 review over 10 days.
- Slow support routed through an AI chatbot; too many emails.

**SportsEngine.** Trustpilot 2.6, but only 4 reviews ([Trustpilot](https://www.trustpilot.com/review/sportsengine.com)).
- Could not cancel and kept being billed.
- Marketing spam after signing up.
- Setup is unintuitive and the service is expensive for what it offers.

**Team App.** App Store (AU) 3.8 from 8.1K ratings ([App Store](https://apps.apple.com/au/app/stack-team-app/id625607532)).
- Chat is unreliable: duplicate messages, and no mentions or replies to specific messages.
- Sign-up is clumsy.
- Low-contrast design.
- Media uploads are hard, and the calendar hides upcoming events.
- Support goes to the club admin, not to the app team.

**SpielerPlus.** App Store (DE) 4.8 from 12,239 ratings ([App Store](https://apps.apple.com/DE/app/id914253760)).
- The visible reviews are positive.
- The one request is for recurring chores such as jersey-washing duty.

**Opportunities for mojKlub, drawn from all of the above:**
- Pricing that is open and has no surprise fees.
- No ads.
- Fast, local support in Croatian.
- Fast payouts.
- Privacy by default: hidden member emails and protection for minors.
- Chat that works as well as WhatsApp.
- One app for the whole family.
- A built-in duty roster.

---

## 3. Booking, tickets, streaming, fans, sponsors

_Original title: mojKlub: specialised verticals, world benchmarks (research done 2026-11-11)_

Most vendors don't publish prices. Where a figure comes from a third party or a competitor, I say so. A "©2026" footer means the page shows no real date.

### 3.1 Court and field booking

**Croatia**
- **Zagreb padel uses Playtomic.** Clubs on it include [Padel Dubrava](https://playtomic.com/clubs/padel-dubrava), [Padel Embassy](https://playtomic.com/clubs/padel-embassy), [Padel.hr](https://playtomic.com/clubs/padel-hr) and [Padel & Pickleball Academy](https://playtomic.com/fr/clubs/pp-academy).
- **Split padel uses MATCHi.** Clubs on it include [Padel Centar Split](https://www.matchi.se/facilities/pcsplit?lang=hr) and [Padel Club Dalmatia](https://www.matchi.se/facilities/padelclubdalmatia?lang=nl). JUSOS Padel uses [Sporty.plus](https://visitsplit.com/en/7493/padel-club-jusos-padel).
- **Tennis:** [Sliceer](https://dnevnik.hr/vijesti/tech/od-sada-na-sliceeru-mozete-pronaci-i-traziti-igrace-u-gradu-kojem-zelite---612024.html) is a Croatian tennis app with a free booking module and a find-a-partner feature by city. Some clubs still take bookings by phone, for example [Medveščak](https://www.inyourpocket.com/zagreb/leisure/tennis).
- **Multisport card:** many Zagreb tennis clubs accept it ([example](https://benefitsystems.hr/en/multisport-facilities/tenis-klub-spansko/)), so supporting it could be worth doing.
- I found no market-share data for Croatia.

| Product | Country | Model / price | Standout features |
|---|---|---|---|
| Playtomic | ES | Standard / Professional / Champion / Master plans, no prices shown ([pricing](https://playtomic.com/pricing)). Club commission is set per contract ([help](https://helpmanager.playtomic.com/hc/en-gb/articles/44898846238609)), and players pay a separate [service fee](https://playerhelp.playtomic.com/hc/en-gb/articles/19831779272337-Service-Fee). A competitor [claims the commission is 4%](https://bookandgo.app/en/compare/playtomic) (biased source). | Open matches whose level range adjusts to the first player who joins (−0.25/+0.75) ([help](https://helpmanager.playtomic.com/hc/en-gb/articles/20535035123473-How-to-configure-Open-Matches-at-your-Club)). Split payment: 2 hours after the match, the booking owner's saved card is charged for unpaid shares ([help](https://playerhelp.playtomic.com/hc/en-gb/articles/42829261821457-Card-on-File-CoF-in-split-payments-what-it-is-and-how-it-works)). Higher tiers add a wallet, POS, leagues, coaches and memberships. |
| MATCHi | SE | Quote only | 1,708 venues. Digital entry codes, **lights switched on only when a court is booked**, memberships, courses, grant management ([about](https://www.matchi.se/about?lang=en)). |
| CourtReserve | US | Grow $199, Scale $499, Enterprise $549 per location per month ([vendor](https://courtreserve.com/pricing-update/), [third party](https://toolradar.com/tools/courtreserve/pricing)) | Waitlists, skill-based partner matching, leagues and ladders, lessons, kiosk/QR check-in, PIN door entry via RemoteLock or Brivo ($25/month on Grow; locks bought separately) ([features, 19 Aug 2026](https://intercom.help/courtreserve/en/articles/11795322-courtreserve-features-overview), [RemoteLock](https://intercom.help/courtreserve/en/articles/5574740-remote-lock-access)). No lighting integration found. |
| Eversports | AT | €49–229/month, tiered by bookings per month, plus a €99 setup fee ([pricing](https://www.eversportsmanager.com/pricing)) | Stripe payments, aggregator integrations (Urban Sports Club, Wellpass) |
| ClubSpark (LTA) | UK/AU | Per federation | A gate PIN per booking; lights run automatically (sunset sensor or PIN) ([LTA](https://www.lta.org.uk/workforce-venues/tennis-venue-support/gate-access-technology), [Tennis Australia](https://tennis.com.au/clubs/book-a-court/book-a-court-faqs)) |
| Anybuddy | FR | Marketplace; commission not found | 15,000 courts, 2,000+ clubs; clubs choose which slots to list ([App Store](https://apps.apple.com/FR/app/id1159088112), [press](https://madeinmarseille.net/49038-anybuddy-appli-terrain-tennis/)) |
| Skedda / AllBooked | AU | From about 99/month, currency unclear ([GetApp](https://www.getapp.com/all-software/a/allbooked-1/)) | Each field is a bookable space, with price tiers for clubs, schools and casual users ([case study](https://www.casestudies.com/company/skedda/case-study/murroe-wood-park-customer-case-study)) |
| Americano apps | – | Free or cheap | Americano, Mexicano, Mixicano and team formats, multi-court, no login needed ([example](https://apps.apple.com/us/app/americano-padel/id1536633475)) |

Not found: Sporttia, and Padel Mates' own feature list.

**Lighting hardware:** anny switches [Shelly](https://docs.anny.co/en/articles/410051-shelly-integration) relays on booking start, end and check-in. Apoing publishes an [API and a sample Shelly script](https://www.apoing.com/en/help/api-access-control). [Smart Padel Automation](https://smartpadelautomation.com/en_GB/smart-padel-interface) adds buffer minutes before and after each booking.

**Features we could build (must-have first)**
1. Court calendar, online booking and payment, and a public booking link that works without an account.
2. Pricing rules: peak/off-peak, member vs non-member, user categories.
3. Cancellation rules, refunds to a club wallet, and charges for no-shows.
4. Recurring blocks (club training, maintenance), memberships, packages and punch cards.
5. Waitlist for full slots.
6. Split payment, with the booking owner's saved card as the guarantee.
7. Open matches / find a partner, with a level rating.
8. Coaching lessons (instructor, capacity).
9. Tournaments, leagues and ladders, including an Americano/Mexicano generator.
10. QR check-in and a kiosk mode.
11. Door PIN/QR and lights via Shelly relays.
12. Marketplace across clubs; Multisport acceptance.

### 3.2 Ticketing

**Croatia**
- **Entrio:** charges a per-ticket platform fee on top of the organiser's price, and the amount depends on its deal with the organiser ([terms](https://canary.entrio.hr/en/sales-terms), [example event](https://www.entrio.hr/en/event/fim-croatian-speedway-grand-prix-10508)). Zrinjski Mostar moved its single tickets and season passes to Entrio ([24 Jul 2026](https://www.insideworldfootball.com/2026/07/24/herzegovinas-hsk-zrinjski-mostar-upgrades-to-croatian-ticketing-solution-entrio/)).
- **Market:** Entrio bought ulaznice.hr in early 2025, and Eventim Croatia remains a major player ([IQ 2026](https://www.iqmagazine.com/publications/international-ticketing-report-2026/croatia/); the page blocked me, so this is from the search snippet only).
- **Clubs tie tickets to membership:** NK Osijek membership includes [4 free tickets](https://nk-osijek.hr/vijesti/36851/clanstvo-donosi-i-cetiri-besplatne-ulaznice-u-sezoni). Dinamo sells [season tickets](https://gnkdinamo.hr/en/news/informacije-o-godisnjim-ulaznicama-za-sezonu-2026-2027).

| Product | Country | Model | Standout features |
|---|---|---|---|
| GoFan (PlayOn) | US | Free for schools. Fans pay $1 on tickets up to $10, or the school absorbs it ([site](https://gofan.playonsports.com/), [FAQ](https://gofan.playonsports.com/faq)) | 7,500+ high schools. Walk-up box office and gate scanning in the same system, concessions, donations. **This is the closest model for small clubs.** |
| HomeTown | US | 2024 fee sheet: $1 per ticket, $3 per digital season pass, $0.30 + up to 2.9% paid by the buyer ([PDF](https://www.hometownticketing.com/wp-content/uploads/2024/03/HomeTown-Payment-Processing-Fee-Structure-2.pdf)) | Digital passes for general admission or reserved seats, automated renewal ([blog](https://www.hometown.com/blog/the-ultimate-guide-to-season-pass-software-for-schools)) |
| Fanbase | UK | Free up to 250 active fans ([Nov 2022 page](https://fanbaseclub.com/home-new-nov-2022)) | Match tickets, season tickets, memberships, fan CRM, food and drink sales; Southern League partner covering [82 teams](https://fcbusiness.co.uk/news/fanbase-becomes-southern-league-ticketing-fan-engagement-partner) |
| TicketSource | UK | Free for organisers; the buyer pays a booking fee, which can be built into the price ([Capterra](https://www.capterra.co.uk/software/143073/ticketsource)) | Simple sell-and-scan |
| Tickts | UK | Advertises zero booking fees for non-league clubs ([site](https://tickts.co.uk/football-ticketing/)) | – |
| Clubforce | IE | Quote only | Tickets, kit and donations sold through one marketplace ([site](https://clubforce.com)) |

Not found: Tixly, and Ticketmaster for small clubs.

**Features we could build**
1. QR e-tickets with ticket types (adult, child, free, member price) and Apple/Google Wallet.
2. A scanner inside the app for several gates (offline mode is my suggestion, not something I saw verified).
3. Walk-up sales on a phone in the same system.
4. Club choice of who pays the fee: the fan or the club.
5. Season pass linked to membership, with auto-renewal.
6. Complimentary tickets and guest lists.
7. Capacity limits and sections (home/away).
8. Attendance report per fixture.
9. Seat maps.
10. Donations at checkout, and concessions pre-order.

### 3.3 Streaming and video

**Croatia**
- HT (MAXsport) holds exclusive rights to SHNL, **Prva NL**, the Cup, Supercup, 1st futsal league, women's 1st HNL and youth national teams, with the deal running to 2031 ([HT, 26 Jun 2025](https://www.t.ht.hr/en/Press/press-releases/7848/HNL-matches-on-MAXtv-until-2031.html)).
- Druga NL, 3. NL and county leagues are not mentioned, so that is open space. HNS and county-federation rules need the legal check.
- I found no Croatian platform streaming lower leagues.

| Product | Country | Price / model | Standout features |
|---|---|---|---|
| Veo | DK | Camera bought once, plus a mandatory plan ([support](https://support.veo.com/hc/en-us/articles/4450464075025)). A third party lists $119 / $199 / $239 per month, with Live as an extra add-on ([unverified](https://fluxnote.io/guides/veo-pricing-guide-2026)). | Auto-follow; streams to YouTube ([guide](https://support.veo.com/hc/en-us/articles/26783279685265-How-to-livestream-to-YouTube-with-your-Veo-Cam)); scoreboard and sponsor overlays ([guide](https://support.veo.com/hc/en-us/articles/17712585052177)). No pay-per-view found. |
| Pixellot | IL | Air camera about $849 at a [retailer](https://kellards.com/products/pixellot-air-portable-tracking-camera-for-soccer-hockey-basketball-and-football), subscription required | Pay-per-view, season/monthly passes, ads and sponsorship built in ([clubs page](https://pixellotyou.wpengine.com/clubs/)); auto highlights; graphics via [LIGR](https://docs.pixellot.tv/portal/en/kb/articles/ligr); works with [six German state FAs](https://www.sportsvideo.org/2022/02/22/pixellot-inks-multi-year-partnership-with-german-football-associations/) |
| Spiideo | SE | From $3,125/year ([SourceForge, unverified](https://sourceforge.net/software/product/Spiideo/)) | Pay-per-view: the club sets the price and takes a revenue share ([support](https://support.spiideo.com/en/articles/4706921-scheduling-a-broadcast)) |
| Trace | US | Parents pay $15/month ([help](https://trace.helpcenter.io/content/how-to-subscribe-to-trace-highlights-playerfocus)); some associations give cameras free ([FYSA](https://www.fysa.com/?p=13334)) | Highlights for each individual player (PlayerFocus) |
| Hudl Focus Flex | US | Packages from $2,000 ([Hudl](https://www.hudl.com/soccer-camera)) | Annual subscription, livestream |
| GameChanger | US | Free for coaches; fan plans about $40/year (prices vary by page) ([pricing](https://gc.com/pricing/perfect-plan-finder)) | Free scoring and phone streaming ([features](https://gc.com/app-features/scorekeeping)) |
| TeamLinkt | CA | Free, funded by ads ([2019](https://teamlinkt.com/why-teamlinkt-is-free)) | Phone livestreaming; up to 3 sponsors shown in the app ([2024](https://teamlinkt.com/blog/unlocking-revenue-potential-for-sports-organizations-with-teamlinkt-s-all-in-one-platform)) |
| XbotGo | CN/US | Falcon $699–849; Chameleon phone mount about $330; **no subscription** ([Mar 2026](https://technode.global/prnasia/say-goodbye-to-expensive-subscriptions-hello-to-4k-the-all-in-one-xbotgo-falcon-ai-sports-camera-now-available-for-global-public-sale)) | AI tracking, jersey-number recognition, livestream |

Not found: "Sportscam". A German precedent: Sporttotal fixed cameras for the 4th tier and below ([2017](https://www.sportsvideo.org/2017/08/07/sporttotal-tv-heralds-new-era-for-german-amateur-football/)).

**Features we could build**
1. Match page with a stream link (YouTube, Veo, phone) plus a live score and events entered from the app.
2. Video archive and manual goal tagging that produces clips.
3. Sponsor logo or pre-roll on the match page and stream.
4. Pay-per-view or a season video pass, through a partner video platform.
5. Clips for each player for parents.
6. RTMP ingest from Veo, Pixellot or XbotGo, and our own score overlay.

### 3.4 Fan engagement and club commercial

| Product | Country | What it does |
|---|---|---|
| Pitchero | UK | Club website and app, membership, payments, lottery, ticketing. Standard about £38–€44/month; third-party figures conflict ([fitgap](https://us.fitgap.com/products/024559/pitchero)). Player-of-the-match votes are implied only by a [competitor's comparison](https://tidyhq.com/compare/pitchero). |
| Clubforce | IE | Lotto and 50/50 draws with auto-renewal, guest checkout and Tap to Pay ([site](https://clubforce.com)) |
| Naš Hajduk (HR) | HR | Members-only ticket buying ([index.hr](https://www.index.hr/sport/clanak/zatvaranje-poljuda-neclanovima-je-dobra-odluka-hajduka/2432313.aspx)); 50,000 members in 12 days ([TCN](https://total-croatia-news.com/?p=192518)). Shows Croatian fans will pay for supporter membership. |
| Merch | – | [Brikl](https://www.brikl.com/branded-stores/sports-clubs): no inventory, 3.5% commission. [Printify](https://printify.com/pop-up-store/custom-team-store/): print-on-demand team store. |
| Crowdfunding | UK | Crowdfunder with Sport England: up to £10k match funding, 0% platform fee for sport ([Crowdfunder](https://crowdfunder.co.uk/sports)) |
| Sponsor tools | – | [SNAP](https://grassroots.snapsponsorship.com): grassroots packages, proposal builder, reporting. [WeHave](https://www.rfp.wiki/vendors/wehave): sponsor portal. [SportsPlus](https://centralsaints.sportsplus.app/shop/sponsorships): package tiers with payment. |
| Gamification | UK | Leicester's [Match Predictor](https://casestudies.yinzcam.com/p/leicester-match-predictor) points system; Norwich's [man-of-the-match poll](https://www.footballbusinessinside.com/how-club-mobile-apps-can-increase-fan-engagement) |

Not found: Kiosk, Hello Fan/Sportfive, Fanatix, Raise.com, a Laget.se sales module, and a dedicated product for local-business discount cards. Swedish clubs sell products from Gutz or Ravelli and keep a margin ([example](https://www.mynewsdesk.com/se/springhill/news/tjaena-pengar-till-foereningen-433789)).

**Features we could build**
1. Sponsor module: tiered packages, logos on the app, match pages and streams, invoices, tracking what was delivered.
2. Sponsor report as a PDF: app views, stream views, attendance.
3. Paid supporter membership with a digital card and perks (ticket discount or priority).
4. Local partner discounts, validated by QR from the member card.
5. Donation campaigns for a named project, with a progress bar.
6. Print-on-demand shop and kit pre-order windows.
7. Sponsor-branded man-of-the-match vote, and free-to-play predictions with a leaderboard.
8. Club lotto/50-50 draws (needs a legal check for Croatia).
9. Fantasy game for the local league.

### 3.5 Performance and coaching (brief)

- **Catapult One:** $180 per player per year for teams ([Catapult](https://one.catapultsports.com/us/overview-us)).
- **PlayerData EDGE:** £10 per unit per month or £108 per year; minimum 5 units for 12 months ([PlayerData](https://playerdata.com/en-gb/new-pages/product-teams)).
- **TeamBuildr:** $90–280/month, with wellness questionnaires in every tier ([pricing](https://www.teambuildr.com/pricing)).
- **Video review apps:** Coach's Eye was retired in 2022 ([source](https://coachway.io/articles/coachs-eye-alternatives/)). Hudl Technique was sold to OnForm in 2021 ([PR](https://www.prweb.com/releases/onform-acquires-the-hudl-technique-application-from-hudl-879040023.html)).
- **XPS Network:** not found.

**Features we could build:** a post-training effort (RPE) and load survey → a wellness questionnaire with traffic-light flags → a team training planner and drill library → video clips with comments → minutes and stats → CSV import from GPS devices → AI-generated training plans.

### 3.6 Cost and realism for a small Croatian startup

**Software only, no hardware:**
- booking with pricing rules, split payment, open matches and Americano
- QR ticketing with in-app scanning and walk-up sales
- memberships and supporter cards
- sponsor module and reports
- voting, predictions and donations
- wellness surveys

What these need is a payment provider and fiscalisation (that is with the legal agent).

**Needs hardware or partners:**
- **Lights and doors:** Shelly or smart-lock relays plus an electrician at each venue. MATCHi, ClubSpark and anny show it works.
- **Cameras:** XbotGo costs about $330–849 once with no subscription. Veo, Pixellot and Hudl cost roughly $2k+ per year.
- **Pay-per-view:** needs an OTT or video partner. I did not research those costs.
- **GPS vests:** about £108 per unit per year.

**Competition in Croatia:** Playtomic (Zagreb padel), MATCHi (Split padel), Sliceer (free tennis booking) and Entrio (ticketing).

**Pricing models to choose from:**
- SaaS, like CourtReserve from $199/month or Eversports from €49/month
- commission per booking, like Playtomic
- a fee paid by fans, which keeps it free for clubs (GoFan's $1)

The GoFan model fits small Croatian clubs best.

---

## 4. Croatian rules that shape the features

_Original title: mojKlub: Croatian rules that shape the features (research of 11.11.2026)_

**This is not legal advice.** Every fact has a link. Items marked "Concl." are my own conclusions.

**Limits of this research:**
- The shared web-search budget (200 searches) ran out partway through. After that I could only open official pages I already knew, so some "not found" items may exist.
- I re-read these key sources myself: PU opinions 2651, 2720 and 2741; ZPDV čl. 38, 39 and 90; Pravilnik NN 27/2026; PU's list of tax-free amounts.
- I did not redo the fiscalization mechanics, MER, CorvusPay or cash rules; they are in RESEARCH-mojaRunda.md.

**Summary**
- **Most udruge are outside both fiscalization systems:**
  - They are not profit-tax payers, so they don't fiscalize receipts (F1).
  - If they are also outside VAT, they don't issue or receive eRačuni.
  - **Concl.:** the fiscal module matters for a minority: udruge that Porezna has declared profit-tax payers, plus the s.d.d., d.o.o. and obrt clients.
- **Every club needs the same compliance core:**
  - books for single-entry bookkeeping;
  - the annual G-PR-IZ-NPF report;
  - the members list (popis članova);
  - athlete data for NISuS;
  - medical certificates, coach qualifications and criminal-record certificates;
  - grant reporting.
  - **Concl.:** that core is the product. Fiscalization is an add-on.

### 4.1 Zakon o sportu

**The law**
- The only text is NN 141/22, in force since 1.1.2023. zakon.hr lists no amendments ([zakon.hr](https://www.zakon.hr/z/300/)).
- The Zakon o sportskoj inspekciji (NN 72/2025) lets inspectors check staff qualifications, the čl. 111 bans, medical fitness and NISuS entries (čl. 5). Clubs must hand over data when asked (čl. 11) ([NN](https://narodne-novine.nn.hr/clanci/sluzbeni/full/2025_04_72_933.html)).

**NISuS** (Nacionalni informacijski sustav u sportu, čl. 65–66). It replaced the Registar sportskih djelatnosti.
- It has 16 parts, including Evidencija sportaša, Registar stručnih kadrova, Evidencija pravnih osoba u sportu and Evidencija sportskih natjecanja i rezultata.
- Clubs and national federations enter the athletes (čl. 66/1).
- A club may not start work before it is entered in the Evidencija pravnih osoba u sportu (čl. 42/3).
- [Pravilnik NN 138/2023](https://narodne-novine.nn.hr/clanci/sluzbeni/2023_11_138_1879.html) sets the details:
  - athlete fields: OIB, name, sex, date and place of birth, residence, club OIB, registration number, registration and end dates, sport, photo (čl. 6);
  - changes are entered within 30 days (čl. 4/7);
  - users get an account on request, and NIAS login works;
  - data-access services are set up "na njihov zahtjev" (čl. 22/2).
- It is live at [sport.gov.hr](https://sport.gov.hr/), with an admin side at iss.gov.hr ([MINT](https://mint.gov.hr/sport-21680/nacionalni-informacijski-sustav-u-sportu/23337), undated).
- **Not found:** a public API.

**Coaches** (čl. 17–20, 29)
- Five levels. Level 1 needs at least 180 hours of training.
- A level 1 coach may train only athletes over 16, unless they have pedagogical competences or work with a mentor of level 3 or higher.
- Only people in the Registar stručnih kadrova may run training (čl. 29/3).
- Where a federation requires a licence, it is renewed with 20 hours of training every 3 years (čl. 20/6).
- **Not found:** a deadline for coaches who are not yet qualified.

**Criminal records**
- Čl. 111 bans people convicted of listed offences from expert work and office. After the club learns of a conviction:
  - the person is removed within 3 days;
  - the contract ends within 8 days, or the person leaves office within 30 days.
- While a case for an offence against a minor is open, the person is kept away from children (čl. 111/5).
- ZPPOKER čl. 14(2): when hiring or entrusting work with "redovite kontakte s djecom", the employer must, with the person's consent, request a "posebno uvjerenje" ([zakon.hr](https://www.zakon.hr/z/554/zakon-o-pravnim-posljedicama-osude,-kaznenoj-evidenciji-i-rehabilitaciji)).
- **Not found:** how often to re-check, and whether volunteers are named.
- **Concl.:** check volunteer coaches too, since "povjeravanje poslova" covers more than employment.

**Medical checks**
- Source: ZoS čl. 15 and [Pravilnik NN 27/2026](https://narodne-novine.nn.hr/clanci/sluzbeni/2026_03_27_316.html), published 18.3.2026.
- A valid certificate is needed within 1 month of starting training.
- Repeat every 12 months for classes IB–IIIC, every 24 months for class IA. A federation may set a shorter interval (čl. 6).
- The exam is done by a specialist in medicine rada i sporta (čl. 7).
- For minors, a parent is present and/or signs a consent form (čl. 9). The certificate is issued within 8 days (čl. 11).
- A facility must have an AED (AVD) and a first-aid kit, and a BLS-trained person must be present at training. Both have a 2-year transition (čl. 13–14, 17); **Concl.:** about 26.3.2028.
- Fine: €700–3,000 for the club (ZoS čl. 116).
- **Not stated:** who pays.

**Insurance:** a general duty for clubs to insure amateur athletes was **not found**.

**Contracts**
- A professional athlete has an employment contract or an ugovor o profesionalnom igranju (čl. 10/2).
- An amateur may have a stipend contract up to age 24, up to €24,000 net a year (čl. 12/2).
- Contracts are registered with the national federation (čl. 11/3).
- No transfer fee for an athlete who stays amateur (čl. 11/8).
- **Not found:** rules on minors' contracts.

**Other duties:** publish the annual financial report (čl. 106/1) and the club's general acts (čl. 37/6).

**What the app should do because of this**
- Keep athlete records with exactly the NISuS fields, export them as CSV, and remind 30 days after any change. Ask the Ministry for API access under čl. 22/2.
- Track medical certificates: expiry from the sport's class, a 1-month grace period for new members, block selection for matches when expired, and store the parent's consent form.
- Keep a coach register: level, licence expiry, training hours, and a warning when a level 1 coach is assigned to under-16s.
- Child-safety module: store the posebno uvjerenje (date and result only), run the 3/8/30-day steps, and a "pending case" flag that removes the person from children's groups.
- Facility checklist (AED, first-aid kit, BLS person) for bookings and trainings.
- Check stipend contracts against the age-24 and €24,000 limits.
- Publish the annual report and the statute on a public page.

### 4.2 Udruge finances (ZFPRNO, NN 121/14 and 114/22, [zakon.hr](https://www.zakon.hr/z/746/zakon-o-financijskom-poslovanju-i-racunovodstvu-neprofitnih-organizacija))

**Single-entry bookkeeping (jednostavno knjigovodstvo)**
- Allowed when both assets and annual revenue were under **€30,526.25** in each of the last 3 years (čl. 9(2)).
- The zastupnik adopts an Odluka (čl. 9(3)), and the switch is reported on form RNO-P.
- The first 3 years after founding must be double-entry ([PNR čl. 52(5)](https://www.zakon.hr/c/podzakonski-propis/35101/pravilnik-o-neprofitnom-ra%C4%8Dunovodstvu-i-ra%C4%8Dunskom-planu-%E2%80%93-pro%C4%8Di%C5%A1%C4%87eni-tekst-v2-2018)).

**The books** (čl. 13; PNR čl. 54 sets minimum columns, not a form)
- knjiga blagajne;
- knjiga primitaka i izdataka;
- knjige ulaznih i izlaznih računa (with the partner's OIB);
- popis dugotrajne imovine.
- Each has a header with OIB, RNO number and activity code. Records follow the cash basis.

**Electronic books** are allowed if electronically signed and protected from change after year-end. Otherwise they are printed and signed within 120 days. The knjiga blagajne is kept 7 years (čl. 16).

**Annual reports** ([Pravilnik o izvještavanju](https://www.zakon.hr/c/podzakonski-propis/37723/pravilnik-o-izvje%C5%A1tavanju-u-neprofitnom-ra%C4%8Dunovodstvu-i-registru-neprofitnih-organizacija-%E2%80%93))
- Single-entry: **G-PR-IZ-NPF** plus notes (bilješke).
- Double-entry: BIL-NPF and PR-RAS-NPF, plus a half-year PR-RAS-NPF.
- An organisation with no activity files IZJAVA-NPF.
- Deadline: 60 days after year-end; it was 2.3.2026 for 2025 ([TEB](https://teb.hr/novosti/2026/godisnji-financijski-i-drugi-izvjestaji-neprofitnih-organizacija-za-2025-godinu/), 2.1.2026).
- Format: the Excel file Neprof701.xls ([mfin.gov.hr](https://mfin.gov.hr/istaknute-teme/neprofitne-organizacije/financijsko-izvjestavanje/116)).
- An online upload channel for non-profits was **not verified**.

**Audit:** above €398,168.43 of revenue a revizijski uvid, above €1,327,228.08 a full audit (čl. 32).

**RNO (Registar neprofitnih organizacija)** ([mfin.gov.hr](https://mfin.gov.hr/istaknute-teme/neprofitne-organizacije/registar-neprofitnih-organizacija/118))
- Run by the Ministry of Finance.
- Changes are reported on RNO-P within 7 working days.
- Public search and a CSV download at banovac.mfin.hr/rnoprt.

**Zakon o udrugama** ([zakon.hr](https://www.zakon.hr/z/64/zakon-o-udrugama))
- The popis članova is mandatory and may be electronic: name, OIB, date of birth, joining date, category, end date (čl. 12).
- Changes go to the Registar udruga within 60 days (čl. 27).

**Cash:** no blagajnički maksimum is set in ZFPRNO.

**What the app should do because of this**
- Generate the books from transactions with the required columns, lock each year, and produce a signed PDF.
- Track the 3-year threshold test; draft the Odluka and RNO-P.
- Pre-fill G-PR-IZ-NPF and export it to Excel for Neprof701 and the accountant.
- Keep the popis članova with the čl. 12 fields.
- Look the club up by OIB in RNO during onboarding.
- Remind: 1 March, register changes, assembly minutes.

### 4.3 Fiscalization and VAT for udruge

**Who must fiscalize**
- Udruge and sports clubs "nisu obveznici poreza na dobit", unless Porezna rules that their economic activity distorts the market (ZPD čl. 2(6)–(7); [zakon.hr](https://www.zakon.hr/z/99/zakon-o-porezu-na-dobit)).
- The fiscalization law defines the obveznik as an income-tax or profit-tax payer (ZF čl. 2(1) t. 21).
- PU, 2.10.2025: "Ako udruge nisu u sustavu PDV-a, niti su obveznici poreza na dobit, iste nisu u obvezi izdavanja niti primanja eRačuna" ([opinion](https://porezna-uprava.gov.hr/Misljenja/Detaljno/2651)).
- A profit-tax payer outside VAT receives eRačuni from 1.1.2026 and issues them from 1.1.2027 (same opinion).
- Occasional economic activity triggers fiscalization for that part only (PU 24.2.2026, [rrif.hr](https://www.rrif.hr/primjena_fiskalizacije_na_udruge_koje_povremeno_ob-4201-misljenje/)).
- **Not verified:** F1 duties of a VAT-registered udruga that is not a profit-tax payer. Ask Porezna.

**Članarine and kotizacije**
- A članarina "utvrđuje po određenom kriteriju jednako za sve članove". But if the udruga gives services for it, it "predstavlja naknadu", i.e. payment for a supply ([PU 20.5.2026](https://porezna-uprava.gov.hr/Misljenja/Detaljno/2720)).
- A kotizacija (event fee) is a service. Each payer gets an individual invoice; internal lists and bank statements can't replace it; there is "no exception" for udruge ([PU 19.6.2026](https://porezna-uprava.gov.hr/Misljenja/Detaljno/2741)).

**VAT** ([ZPDV, consolidated to NN 48/26](https://www.zakon.hr/z/1455/Zakon-o-porezu-na-dodanu-vrijednost))
- Threshold: **€60,000** (čl. 90(1)).
- Exemptions (čl. 39(1)):
  - (m) "usluge usko povezane uz sport ili tjelesni odgoj što ih obavljaju neprofitne pravne osobe";
  - (l) member services for a članarina.
  - Neither applies where the main purpose is extra income competing with VAT payers (čl. 39(2)).
- Tickets to sports events are taxed at **5%** (čl. 38(2)(f)).
- **Concl.:** a d.o.o., s.d.d. or obrt cannot use (m), so court rental by them carries VAT once they are above the threshold.
- Donations: no eRačun and no fiscalization (PU FAQ Q16, via the research agent).
- Invoices to public bodies (B2G) stay on FINA's platform ([PU Q&A](https://porezna-uprava.gov.hr/hr/izdavanje-i-primanje-eracuna-i-fiskalizacija-eracuna-azurirano-30-01-2026/8047)).
- Guidance from HOO or federations: **not found**.

**What the app should do because of this**
- Keep a tax profile per club: VAT yes/no, profit tax yes/no (with Porezna's rješenje), legal form. It switches F1, eRačun and the exemption text on or off.
- Give every income line a type: članarina (same for all members), training/camp, ticket, bar, rental, sponsorship, donation. Only taxable types produce receipts.
- One invoice per payer, never a combined one.
- Print the exemption article on the document; use 5% for tickets.
- Track turnover against €60,000.
- Warn about the 8-day registration duty when the club starts selling.

### 4.4 Payments

**HUB-3A uplatnica**
- Spec: PDF417 barcode, **v6, rujan 2022** ([HUB PDF](https://www.hub.hr/sites/default/files/inline-files/2DBK_EUR_Uputa_1.pdf)).
- Header `HRVHUB30`, 14 fields separated by LF. The amount is in cents; the IBAN field is 21 characters; the payment model field is 4; poziv na broj up to 22; description up to 35.
- Only a restricted character set is allowed.
- A Croatian QR standard: **not found**.

**Poziv na broj models** ([FINA list](https://www.fina.hr/ngsite/content/download/13714/208442/1), in use from 1.4.2022)
- HR00: no control digit. HR01: one MOD11INI control digit. HR99: no reference. At most 12 digits per part.
- **Concl.:** for članarine, HR01 with member number plus YYYYMM.
- RF references on HUB-3A: **not verified**.

**SEPA Direct Debit:** live in Croatia since 2017. The Creditor ID comes through the creditor's bank ([FINA](https://www.fina.hr/en/sepa)). Costs, whether udruge can sign up, and any club platform using it: **not found**.

**Instant payments:** EuroNKSInst runs 24/7 ([FINA](https://www.fina.hr/en/nksinst)). SCT Inst and Verification of Payee have been at banks since 9.10.2025 ([Imex](https://www.imexbanka.hr/Portals/0/Obavijest%20u%20uvodenju%20SCTInst%20placanja%20i%20VOP%20usluge_1.pdf)). Request-to-pay: **not found**.

**Wallets and gateways**
- [KEKS Pay for webshops](https://www.kekspay.hr/poslovni-korisnici/keks-pay-za-webshop/): payout the next working day; fee not published; whether udruge can sign up isn't stated.
- Stripe supports Croatia ([stripe.com/global](https://stripe.com/global)).
- Competitors:
  - SAITO, piloted by the Rijeka sports federation ([Novi list](https://www.novilist.hr/?p=1748118));
  - Prvi Tim;
  - Spond.

**Surcharges:** "Primatelj plaćanja ne smije… naplaćivati nikakvu naknadu za korištenje određenoga platnog instrumenta" (ZPP čl. 32(5)). A discount is allowed (čl. 32(4)) ([zakon.hr](https://www.zakon.hr/z/86/Zakon-o-platnom-prometu)).

**What the app should do because of this**
- Generate HUB-3A PDF417 exactly to v6.
- Build HR01 references with the MOD11INI check digit.
- Match bank statements (camt.053 or CSV) on the reference.
- Never add a card fee.
- Store the account holder name exactly, because Verification of Payee checks it.
- Offer KEKS Pay next to card payments. Direct debit later.

### 4.5 Public funding

**National and county level**
- Programmes of javne potrebe are funded from the state budget and gambling revenue; recipients must enter their data in NISuS (čl. 69).
- The city programme is proposed and carried out by the sportska zajednica (čl. 75).
- State co-funding through county sports communities goes to work with children under 18, weighted by the number of clubs and of children (čl. 74).
- [Pravilnik NN 82/2026](https://www.zakon.hr/c/podzakonski-propis/1058185/nn-82-2026-%2827.7.2026.%29%2C-pravilnik-o-programu-javnih-potreba-u-sportu-na-drzavnoj-razini) (27.7.2026):
  - applications go through NISuS;
  - reported: children under 18 per sport and the number of qualified staff;
  - the local programme covers children and young people only;
  - invoices and payment proofs are uploaded to NISuS.

**Udruge rules** ([Uredba NN 26/2015](https://narodne-novine.nn.hr/clanci/sluzbeni/2015_03_26_546.html))
- Minimum conditions: entered in the Registar udruga, taxes paid, a public programme and financial report.
- Final report within 3 months; records kept 7 years.
- A club that doesn't report can be banned from public money for up to 2 years.

**Zagreb and other cities**
- Zagreb's body is SSGZ at [zgsport.hr](https://www.zgsport.hr/obavijesti). (szgz.hr is Zadar's.)
- Zagreb's call for 2027 closed 8.10.2026 and used Word forms. An online application system: **not found**.
- Zadar has a club register app at registar.szgz.hr ([szgz.hr](https://www.szgz.hr/)).

**Ministry and EU**
- Ministry calls ([MINT](https://mint.gov.hr/sport-21680/poticanje-lokalnog-sporta-21685/21685)): local sport, "Hrvatska pliva".
- Erasmus+ small-scale partnerships: €30,000 or €60,000, deadline 5 March ([EC](https://erasmus-plus.ec.europa.eu/programme-guide/part-b/key-action-2/small-scale-partnerships)).
- Approved support is listed on [udruge.gov.hr](https://udruge.gov.hr/).

**What the app should do because of this**
- Grant tracker per funder.
- Reports built from the app's own data:
  - children under 18 per sport and age group;
  - coaches and their hours, from attendance;
  - competitions and results;
  - spending per budget line with invoices attached.
- Tag each expense with its funding source, and warn when money is spent outside its purpose.
- Pre-application checklist: registers up to date, report published, medical certificates, licences, criminal-record certificates.

### 4.6 People

**Volunteers** ([Zakon o volonterstvu](https://www.zakon.hr/z/258/zakon-o-volonterstvu))
- A written contract is mandatory (čl. 26(3)) for:
  - work with children;
  - long-term volunteering;
  - foreign volunteers;
  - risky work;
  - whenever the volunteer asks.
- Ages 15–18: the parent's written consent (čl. 12). Under 15: educational volunteering only, not 23:00–06:00 (čl. 13).
- The potvrda o volontiranju may be electronic (čl. 34).
- Reimbursements are allowed, with dnevnice at state-service rates (čl. 15).
- The annual report is filed electronically with the Ministry of Labour by **31 March**. It covers counts, sex, age bands, hours and costs ([Pravilnik NN 109/2021](https://narodne-novine.nn.hr/clanci/sluzbeni/2021_10_109_1920.html)).

**Tax-free amounts** ([PU](https://porezna-uprava.gov.hr/hr/neoporezivi-primici-od-1-sijecnja-2025/7509), 14.1.2025)
- naknade sportašima amaterima: **€600 a month**;
- sports stipends: €600 a month;
- awards for sporting results: €3,000 a year.

**Travel** ([RRiF table 2026](https://www.rrif.hr/I_SVOTE_NAKNADA_TROSKOVA_POTPORA_I_NAGRADA_KOJE_SE-24441C.pdf))
- Domestic dnevnica: €30 over 12 hours, €15 for 8–12 hours. Private car: €0.50 per km.
- An udruga may pay these tax-free to unpaid people (volunteers, unpaid athletes and referees).
- The JOPPD codes are 17, 18, 29, 52 and 56.

**Coaches on ugovor o djelu:** pension contributions of 7.5% + 2.5% come out of the gross, plus 7.5% health contribution on top (secondary source, [fiskai](https://www.fiskai.hr/alati/kalkulator-ugovor-djelu/)). **Not verified.**

**Referees:** only a 1995 opinion, calling the fee self-employment income ([informator](https://informator.hr/doks/25905)). Current treatment: **not found**.

**JOPPD XSD:** [porezna-uprava.gov.hr/en/joppd/3956](https://porezna-uprava.gov.hr/en/joppd/3956).

**What the app should do because of this**
- Volunteer contracts, age gates, hour logs, an electronic potvrda, and an export for the 31 March report.
- Typed payouts with running caps against €600 a month and €3,000 a year.
- An e-putni nalog that calculates dnevnice and km.
- JOPPD XML export, with an "accountant confirms" step.

### 4.7 GDPR and children

**Age**
- Croatia set **16** for consent to online services offered directly to a child (Zakon o provedbi GDPR, čl. 19; [NN 42/2018](https://narodne-novine.nn.hr/clanci/sluzbeni/2018_05_42_805.html), 9.5.2018).
- Under 16 needs parental consent ([AZOP FAQ Q21](https://azop.hr/najcesce-postavljena-pitanja/)).
- For photo and publication consent, AZOP's school opinions say the parent signs for a minor, and an adult signs personally ([AZOP](https://azop.hr/obrada-osobnih-podataka-u-odgojno-obrazovnom-sektoru/)).

**Photos and video** (same AZOP page)
- A photo that singles out a child "ne može temeljiti na legitimnom interesu". The basis is the parent's consent, and parents must know "za što točno daju privolu" (28.11.2023).
- Consent is specific to each purpose; AZOP's examples are web photos and competition results in local papers as separate purposes (6.6.2019).
- AZOP found "no lawful purpose" for publishing a video of pupils on a city website (6.6.2019).
- AZOP guidance specifically about sport or streaming: **not found**.

**Members list:** keeping it is a legal obligation (GDPR čl. 6(1)(c)); publishing it online needs consent ([AZOP, 12.12.2022](https://azop.hr/obrada-osobnih-podataka-clanova-udruge-i-javno-objavljivanje-popisa-clanova-na-internetskoj-stranici-udruge/)).

**Video surveillance** at the club: footage is kept at most 6 months (Zakon o provedbi GDPR čl. 29).

**Child safeguarding**
- Everyone in sport has a duty to protect children and report abuse (ZoS čl. 29/2).
- The national campaign "Start to Talk" ran from 2019 ([dijete.hr](http://dijete.hr/progovorimo-o-seksualnom-nasilju-u-sportu-nacionalna-kampanja-start-to-talk/), 15.1.2020).

**Concl.:**
- Medical fitness is health data (GDPR Art. 9), and criminal records fall under Art. 10. Store only "fit until" dates and "checked on" dates, not documents' contents.
- mojKlub is each club's data processor, so it needs a data processing agreement (GDPR Art. 28) with every club.
- Streaming a youth match also shows the away team's children, so the club needs consent covering both teams, or the stream must be restricted.

**What the app should do because of this**
- Consent per purpose, per child, signed by the parent and revocable: internal photos, public web, social media, live stream, recording archive, results with names.
- An app account on its own only from age 16.
- Youth streams private by default: only logged-in parents of the two teams, no public archive, deletion after a set time, and blurring or framing out of children without consent.
- Health and criminal-record data stored minimally, with access only for named roles and an audit log.
- A data processing agreement template, a safeguarding contact per club, and a way to report concerns.

**Open, to confirm with Porezna, AZOP or a lawyer:**
- F1 duties of a VAT-registered udruga that is not a profit-tax payer.
- Whether members' training fees count as članarina or as a payment for services.
- How referees are taxed today.
- AZOP's view on streaming youth matches.
- A NISuS API.

---

## 5. Voting and club governance (Glas kluba)

_Original title: mojKlub voting module: research (as of 2026-11-11, not legal advice)_

### 5.1 Precedents and lessons

| Case | Facts | Lesson |
|---|---|---|
| **MyFootballClub / Ebbsfleet** | Launched in April 2007. In January 2008 members approved the takeover, 17,368 of 18,112 votes. Members were promised they would pick the lineup, but a later members' vote left selection to coach Liam Daish. Membership peaked at about 32,000 (September 2008), fell to about 9,500 (February 2009), about 4,000 (2010) and under 1,000 (May 2013). Fewer and less important decisions went to members. Losses were about £800k a year. Sold to KEH Sports in May 2013. ([Wikipedia](https://en.wikipedia.org/wiki/MyFootballClub)) | Members themselves gave the lineup back to the coach. Turnout falls apart when votes stop mattering. |
| **Fan Controlled Football** | Fans called plays through an app or Twitch in 2021–22. The 2023 season was postponed in February 2023 after crypto-linked funding dried up. It never came back. ([Wikipedia](https://en.wikipedia.org/wiki/Fan_Controlled_Football)) | In-game voting is entertainment, not governance. |
| **Socios / Chiliz** | Juventus's first poll (December 2019) chose the goal song; later polls covered things like the team bus design. ([Cointelegraph](https://cointelegraph.com/news/juventus-soccer-clubs-fans-choose-new-goal-song-via-tokenized-platform), [Medium](https://medium.com/socios/juventus-fans-to-choose-first-team-bus-design-on-socios-com-cb92483fe01d)) Each token is a vote, so buying 10 tokens gives 10 votes. The Football Supporters' Association called these "inconsequential 'engagement' polls". ([CoinMarketCap](https://coinmarketcap.com/academy/article/fan-tokens-are-everywhere-in-football-right-now-but-are-fans-happy)) The UK advertising regulator banned Arsenal's fan-token ads in December 2021 and upheld the ban in August 2022. ([Euronews](https://www.euronews.com/2021/12/22/arsenal-socios-fan-token-advert-broke-rules-by-trivialising-financial-risk-of-crypto)) | Never let money buy votes. Trivial polls look like token gestures. |
| **Naš Hajduk** | Online election of candidates for the Hajduk supervisory board, 15 July 2022: 4,781 of 5,951 registered members voted (80.3%), 8 candidates for 5 seats. Members had **1–3 votes depending on years of continuous membership**. Vote checks link to bigpulse.com, but the provider is not named. ([nashajduk.hr](https://nashajduk.hr/izabran-novi-nadzorni-odbor-hajduka/)) On 30 June 2025: 4,613 of 6,196 voted, one list, the third electronic election. ([Index](https://www.index.hr/sport/clanak/izabran-je-novi-nadzorni-odbor-hajduka/2685687.aspx)) | Registering for each election in advance gives a small roll and high turnout. Weighting by seniority has a Croatian precedent. |
| **FC Barcelona / Real Madrid** | Barça's binding Espai Barça referendum on 19 December 2021 was held by mobile. 110,159 members could vote. The decryption key was split among 5 custodians and a notary held it. ([FCB](https://www.fcbarcelona.es/es/noticias/2421957/empieza-el-referendum-telematico-con-la-apertura-de-las-urnas-electronicas)) Result: 87.8% yes on 44.14% turnout. ([FCB](https://www.fcbarcelona.es/es/noticias/2423464/si-rotundo-a-la-financiacion-del-espai-barca-con-un-8780-de-los-votos-y-un-4414-de-participacion)) Barça's presidential election on 15 March 2026 was still in person. ([FCB](https://www.fcbarcelona.es/es/noticias/4465897/el-minuto-a-minuto-de-las-elecciones-a-la-presidencia-del-fc-barcelona-2026)) Real Madrid's 7 June 2026 election was in person plus postal, 31.37% turnout, and about 1,000 postal votes were disputed over a notary stamp error. ([The Objective](https://theobjective.com/deportes/futbol/2026-06-08/florentino-perez-reelegido-presidente-real-madrid/)) | Binding remote votes work when there is visible ceremony around them. Postal and paper steps attract disputes. |
| **German e.V. clubs** | Since 21 March 2023, BGB §32(2) allows hybrid meetings without a statute clause. Fully virtual meetings need a members' resolution. Decisions outside a meeting must be unanimous unless the statute says otherwise. ([CMS](https://cms.law/de/deu/legal-updates/neue-rechtsgrundlage-fuer-hybride-und-virtuelle-mitgliederversammlungen-in-vereinen)) Borussia Dortmund's 2025 meeting used an encrypted voting module with time-limited voting windows. ([BVB](https://www.bvb.de/hmv25); taken from the search snippet, I couldn't open the FAQ PDF) The league's investor vote used paper because clubs feared electronic votes could be traced. ([diefalsche9](https://www.diefalsche9.de/dfl-investoren-abstimmung-diese-klubs-haben-sich-fuer-einen-investor-ausgesprochen/)) | Get the legal basis in place first. Secrecy has to be credible to voters. |
| **Supporters' trusts** | Dons Trust, November 2024: a decision needed more than 50% turnout, more than 75% in favour, and more than 40% of all members in favour. The proposal to sell shares failed at 71.17% in favour. ([Dons Trust](https://thedonstrust.org/2024/11/19/restricted-action-votes-2024-vote-one-results/)) FC United of Manchester votes online plus postal: 762 of 2,113 members (36.1%) voted on 28 May 2026, and one item was re-balloted because of wording errors. ([FCUM](https://fc-utd.co.uk/resolutions)) Exeter's trust used Election Runner, and its 2023 election was re-run after "an error in the transfer of data". ([Exeter trust](https://weownexetercityfc.co.uk/news/re-run-election-faqs/)) | Use supermajority plus turnout thresholds for decisions that can't be undone. Plan for re-runs. |

**Voting software:**
- **POLYAS** holds a BSI Common Criteria certificate under the online-voting protection profile PP-0037. ([POLYAS](https://support.polyas.com/en/faqs/security/certificates))
- **OpenSlides** is MIT-licensed and handles agendas, motions and elections. ([OpenSlides](https://openslides.com/en))
- **Loomio** has consent proposals, ranked choice and delegated voting, and is open source. ([Loomio](https://next.loomio.com/features))
- **OpaVote** supports STV, IRV, Condorcet and approval voting. ([OpaVote](https://opavote.com/))
- **ElectionBuddy** gives one key per voter and says votes are anonymous and auditable. ([ElectionBuddy](https://electionbuddy.com/))
- **Decidim** ran Barcelona's €30M participatory budget. ([Decidim](https://decidim.org/blog/2026-04-07-case-study-participatory-budget-2020-2023-in-barcelona))
- **Simply Voting:** only its anonymity claim seen. **VOTEMO, Lumi AGM, Vevox:** not verified.

**Club apps:**
- **Spond:** anonymous polls, deadlines, reminders, up to 30 options. ([Spond](https://help.spond.com/en/articles/25855-spond-app-how-to-create-text-and-time-date-polls))
- **SpielerPlus:** anonymous polls, hidden results, PDF export on premium. ([SpielerPlus](https://support.spielerplus.de/hc/en-us/articles/4415733785361-How-do-I-create-polls))
- **easyVerein:** secret, semi-secret or open polls, limited to groups. ([easyVerein](https://easyverein.com/vereinssoftware/abstimmungen/))
- **ClubDesk:** no native voting; clubs use forms, which allow duplicate votes. ([forum](https://forum.clubdesk.com/topic/1653-online-generalversammlung/))
- **TeamSnap:** chat reactions only. ([TeamSnap](https://helpme.teamsnap.com/article/1475-using-chat-reactions-for-team-polls))
- **Heja:** polls on the Pro plan, up to 10 options. ([Heja](https://help.heja.io/en/articles/9615388-how-to-create-a-poll-on-heja))
- **SportEasy:** players vote for best player and rate each other 1–10. ([SportEasy](https://www.sporteasy.net/en/presentation/))
- **None of these has quorum, proxies, minutes or a decision register. That is the gap mojKlub can fill.**
- **Participatory budgeting inside a club:** not found. Only city budgets that funded clubs ([South Lanarkshire](https://www.southlanarkshire.gov.uk/view/news/article/2130/Soccer_school_scores_with_new_kits_and_training_gear)) and a vendor's claim ([Vocdoni](https://vocdoni-app-dev.netlify.app/use-cases/en/sports-clubs)).

### 5.2 Croatian law

**Facts:**
- **Zakon o udrugama** (NN 74/14, 70/17, 98/19, 151/22). The zakon.hr text has been in force since 1 January 2023 and the database is updated to NN 128/26, so there are no newer amendments. ([zakon.hr](https://www.zakon.hr/z/64/zakon-o-udrugama))
  - **čl. 13(3):** the statute must set out how bodies call sessions, are elected and recalled, their powers and **"način odlučivanja"** (how they decide), plus how disputes and **conflicts of interest** are resolved.
  - **čl. 16–18:** the skupština is the highest body. It adopts the statute, elects and dismisses the zastupnik (unless the statute says otherwise), adopts plans and the financial report, and decides anything the statute doesn't give to another body.
  - **čl. 17(3)–(4):** minors take part as the statute provides. Those **aged 14+ may vote only if the statute allows it, with written parental consent**. For under-14s, a parent signs the membership (čl. 12(2)).
  - **čl. 19(1):** the zastupnik sends the minutes (zapisnik) of the regular skupština to the county registry office.
  - **čl. 12(4)–(5):** the membership list may be kept electronically and must be open to all members.
- **What the law does not cover:** quorum, majorities, proxies, secret ballot, electronic sessions. All of these are left to the statute. **No Ministry guidance or model statute on electronic sessions was found.**
- **A real club statute:** HAVK Mladost, 28 March 2024 ([PDF](https://www.mladost.hr/Uploads/1/2/3/2792/Statut_HAVK_Mladost_20240328.pdf)):
  - Quorum is more than half of all members; decisions need a majority of those present.
  - Property, statute changes and dissolution need **2/3 of all members**.
  - Voting is open unless the skupština decides on a secret ballot.
  - Remote sessions are allowed **only "u izvanrednim situacijama"** (in extraordinary situations), via Zoom or similar.
  - The **board (upravni odbor) appoints coaches**.
  - Members who haven't paid dues can't vote, and only "izvršni" (executive) members vote.
- **Zakon o sportu** (NN 141/22) ([zakon.hr](https://www.zakon.hr/z/300/)):
  - čl. 30(2): a club is either an udruga or a sportsko dioničko društvo.
  - čl. 43: the associations law or the companies law applies unless this law says otherwise.
  - čl. 19(7): a coach must be 18+, qualified, and have a contract with the club.
  - The part of the text I could read had no rules on members' governance.
- **Zakon o trgovačkim društvima, čl. 274(3)–(5) and (8)**, for sportska dionička društva: remote participation, a fully virtual meeting, and postal or electronic voting are allowed **only if the company statute provides for it**. The meeting must then be fully streamed with two-way video, electronic voting and shareholder identification. ([zakon.hr](https://www.zakon.hr/z/546/zakon-o-trgovačkim-društvima))
- **Dismissing an employed coach:** under Zakon o radu čl. 120, notice must be written, reasoned and delivered to the person. ([RRiF](https://www.rrif.hr/clanak-23968/))
- **Lineups:** match reports are filed in COMET and certified by licensed club representatives before kick-off. ([ZNS rules](https://zns-bpz.hr/wp-content/uploads/2026/08/Propozicije-1_-ZNL-2026-27.pdf)) The national HNS rule was not verified.
- **Data protection:** a child's consent counts only from **age 16** (Zakon o provedbi Opće uredbe o zaštiti podataka, čl. 19). ([NN 42/18](https://narodne-novine.nn.hr/clanci/sluzbeni/2018_05_42_805.html))

**Conclusions:**
- **Conclusion:** An app vote is binding only when the statute (or a poslovnik under it) explicitly allows asynchronous electronic voting of the body that holds that power. The clause must define the voting window, identification, quorum basis, majority and minutes. Without such a clause, every vote is a **consultation** and must be ratified at a proper session.
- **Conclusion:** The **lineup is advisory only.** It is the licensed coach's professional call, licensed representatives submit it, and MyFootballClub's members dropped this power themselves.
- **Conclusion:** **Renovation and works** can be binding if the statute allows it. Watch for "2/3 of *all* members" thresholds, which an online vote with low turnout can easily miss.
- **Conclusion:** **Hiring or firing a coach:** a vote by the competent body (usually the board) can be binding internally. The legal act is still signed by the zastupnik and must follow the Zakon o radu or the contract. A members' vote is advisory unless the statute moves this power to them.
- **Conclusion:** **Minors:** 14–17-year-olds vote only if the statute allows it and a parent consents. A parent voting for an under-14 is possible only if the statute creates that. **Fans** vote only if they hold a membership category with voting rights; otherwise their polls are advisory.
- **Statute must contain:** electronic sessions and asynchronous voting for the skupština and the board; the minimum voting window; how members are identified; quorum counted as participants versus all members; majorities by decision type; secret ballot for electing people; proxy rules if any; voting rights by member category and age; recusal for conflicts of interest; emergency board decisions with later ratification; how minutes are produced and verified.

### 5.3 Feature list

**Must-have**
1. A catalogue of decision types, each with: competent body; **binding or advisory label**; quorum basis; majority (simple, absolute, 2/3); minimum turnout; voting window; open or secret ballot.
2. Voter roll built from the membership register: categories, dues-paid check, age and parental-consent flags, **frozen when the vote is called** (so no one can join late to swing it).
3. One person, one vote: login plus a one-time code; OIB stored only as a hash to catch duplicates; no shared family accounts.
4. Vote types: yes/no/abstain, single or multiple choice, election of N seats by secret ballot.
5. Proposals: from the board, or from members by petition once a threshold set in the statute is reached. Discussion thread, attachments (quotes; candidate CVs visible only to voters), and the text is locked once voting opens.
6. Conflict-of-interest declaration with recusal.
7. Reminders as the deadline approaches.
8. Automatic quorum and threshold checks, then publication of the result.
9. A **numbered decision register (odluke)** and **automatic zapisnik PDF**: agenda, participation, results, verifiers' sign-off.
10. Append-only, hash-chained audit log; voter receipts; identity stored separately from secret ballots.
11. Emergency board decisions flagged for later ratification.
12. Advisory polls (lineup ideas, kit, MVP) shown clearly apart from binding votes.

**Should-have:** proxies (only if the statute allows them; upload of the written authorisation; a cap per proxy holder); live hybrid-meeting mode with time-limited votes; ranked or STV voting for multi-seat elections; admin entry of paper ballots; re-ballot and correction workflow; a generator for the statute clauses above.

**Nice-to-have:** budget allocation (participatory budgeting); player votes for MVP or captain; weighted votes (for example by seniority, as at Naš Hajduk), off by default; a hand-off to a certified provider such as POLYAS for elections where the stakes are high; turnout analytics.

### 5.4 Risks
- **Legal:** decisions without a statute basis can be challenged. Remote clauses limited to "extraordinary situations" (as in the Mladost statute) don't cover routine asynchronous voting.
- **Coach authority and labour law:** member votes on employees can amount to harassment, and dismissals must follow the Zakon o radu.
- **Turnout collapse:** MyFootballClub's membership fell from about 32,000 to under 1,000.
- **Capture:** factions, people joining just before a vote, pay-to-vote.
- **Secrecy versus auditability:** you can guarantee anonymity or tamper-proofing, not both fully. ([netzpolitik](https://netzpolitik.org/2026/trotz-sicherheitsbedenken-duesseldorfer-stadtrat-will-anonyme-digitale-abstimmungen/))
- **Data and wording errors:** both Exeter and FC United had to re-run votes.
- **Data protection:** OIB handling, and consent for under-16s.

**Not found or not verified:** Ministry guidance or a model statute on electronic sessions; the national HNS lineup rule; VOTEMO, Lumi AGM, Vevox; Naš Hajduk's provider (only a bigpulse.com link seen); any participatory budget run inside a club.

---

## 6. Name candidates: domains and App Store

Checked on 2026-11-11 from this machine. Searches only; nothing was registered.

**How**
- .com: Verisign whois.
- .app: Google Registry RDAP (404 = free).
- .hr: CARNET whois (`whois.dns.hr`) until it started refusing connections after about 30 queries,
  then a DNS NS lookup. "No DNS record" means probably free; confirm at domene.hr.
- App Store: iTunes Search API, HR and US stores, top 5 results.
- Not checked: trademarks (TMview: DZIV + EUIPO), Google Play, company names (sudreg).

| Name | .hr | .app | .com | App Store |
|---|---|---|---|---|
| mojklub | **taken** (whois) | taken | taken | see §1.6 |
| klubas (Klubaš) | **free** (whois "No entries found"), no DNS record | free | taken | nothing with this name ("Vilniaus Klubas" is Lithuanian) |
| kluboteka | no DNS record | free | free | nothing |
| sastav | no DNS record | free | taken | nothing |
| nasklub (Naš Klub) | no DNS record | free | free | **"Náš Klub"** (AK STAR s.r.o., CZ): an app for fans of amateur football clubs |
| svlacionica | no DNS record | free | taken | nothing |
| glaskluba | no DNS record | free | free | nothing |
| klubnica | no DNS record | free | free | nothing |
| klubaski | no DNS record | ? | free | – |
| dres | **free** (whois) | taken | taken | dress-up games only |
| momcad | no DNS record | free | taken | – |
| klubski | no DNS record | ? | free | – |
| klubomat | **taken** (has NS) | free | free | – |
| klupko | taken | free | taken | – |
| klubko, klupa, ekipa, tribina, postava, klubhub, klubify, mojaekipa, klubnet, klubplus | taken (.hr whois before the block, or NS) | mostly taken | taken | Tribina and Clubify are competitors (§1.2) |
| klubuprava, sportblagajna, prvapostava, nasaekipa | **free** (whois, rechecked later the same day) | free / ? | free | – |
| svizaklub | unknown (whois blocked) | ? | free | – |
