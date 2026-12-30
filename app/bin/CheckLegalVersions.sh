#!/bin/bash
# The legal texts' versions (= "last updated" dates) must agree, and each site page must show
# the shared one. Exit 1 on any problem. Run before a release.
#
#   1. privacy, terms (what an account ACCEPTS): the API's copy (what a consent row records)
#      and the library's (what the site and the sign-up forms show) are the same date.
#   2. cookies, dpa (notices, never accepted: the cookie notice and the public summary of the
#      data processing agreement): in the library only, a date.
#   3. The site's four pages (task 04) read the shared constant -- LEGAL_VERSIONS / NOTICE_VERSIONS
#      from @library/legal/legalVersions -- never a date literal of their own. A page without
#      the `draft` prop (the lawyer's text is in, PLAN §10 step 3) gets a NOTE, not a failure.
here="$(cd "$(dirname "$0")" && pwd)"
api="$here/../../api/src/common/legal/legalVersions.ts"
lib="$here/../src/library/legal/legalVersions.ts"
web="$here/../src/naTerenuWeb/src/screens/legal"
fail=0
isDate() { [[ "$1" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]]; }
for doc in privacy terms; do
    a=$(grep -E "^\s*$doc: '" "$api" | sed -E "s/.*'([^']*)'.*/\1/")
    l=$(grep -E "^\s*$doc: '" "$lib" | sed -E "s/.*'([^']*)'.*/\1/")
    if [ -z "$a" ] || [ -z "$l" ]; then echo "FAIL - $doc: not found (api='$a' library='$l')"; fail=1
    elif [ "$a" != "$l" ]; then echo "FAIL - $doc: api '$a' <> library '$l'"; fail=1
    elif ! isDate "$l"; then echo "FAIL - $doc: '$l' is not a date"; fail=1
    else echo "OK   - $doc: $a (api = library)"; fi
done
for doc in cookies dpa; do
    l=$(grep -E "^\s*$doc: '" "$lib" | sed -E "s/.*'([^']*)'.*/\1/")
    if [ -z "$l" ]; then echo "FAIL - $doc: not found in the library"; fail=1
    elif ! isDate "$l"; then echo "FAIL - $doc: '$l' is not a date"; fail=1
    else echo "OK   - $doc: $l (library; a notice, not accepted)"; fi
done
if [ -d "$web" ]; then
    for pair in PrivacyScreen:LEGAL_VERSIONS.privacy TermsScreen:LEGAL_VERSIONS.terms CookiesScreen:NOTICE_VERSIONS.cookies DpaScreen:NOTICE_VERSIONS.dpa; do
        page="${pair%%:*}"; want="${pair#*:}"; f="$web/$page.tsx"
        if [ ! -f "$f" ]; then echo "FAIL - $page.tsx is missing"; fail=1; continue; fi
        if grep -qE "['\"][0-9]{4}-[0-9]{2}-[0-9]{2}['\"]" "$f"; then echo "FAIL - $page.tsx has its own date literal"; fail=1
        elif ! grep -q "$want" "$f"; then echo "FAIL - $page.tsx does not show $want"; fail=1
        else echo "OK   - $page.tsx shows $want"; fi
        if ! grep -qE "\bdraft\b" "$f"; then echo "NOTE - $page.tsx carries no draft mark (the lawyer's text is in?)"; fi
    done
fi
# The consent purposes of a club's members (task 11): the API holds the texts and their versions
# (common/legal/consentTexts.ts), the library only the list. The two lists must be the same, every
# purpose must have a version that is a date, and a text in both languages. Task 80 added the vote's
# consent (VOTE_PURPOSES: minor_vote), task 83 volunteering's (VOLUNTEER_PURPOSES: volunteering), checked the same way.
ctexts="$here/../../api/src/common/legal/consentTexts.ts"
clib="$here/../src/library/legal/consentPurposes.ts"
if [ -f "$ctexts" ] && [ -f "$clib" ]; then
    list() { grep -E "^export const $1 = \[" "$2" | sed -E "s/.*\[(.*)\].*/\1/" | tr -d " '"; }
    for name in CONSENT_PURPOSES REQUIRED_PURPOSES VOTE_PURPOSES VOLUNTEER_PURPOSES; do
        a=$(list "$name" "$ctexts"); l=$(list "$name" "$clib")
        if [ -z "$a" ] || [ "$a" != "$l" ]; then echo "FAIL - $name: api '$a' <> library '$l'"; fail=1
        else echo "OK   - $name: $a (api = library)"; fi
    done
    for purpose in notice $(list CONSENT_PURPOSES "$ctexts" | tr ',' ' ') $(list VOTE_PURPOSES "$ctexts" | tr ',' ' ') $(list VOLUNTEER_PURPOSES "$ctexts" | tr ',' ' '); do
        v=$(sed -n '/^export const CONSENT_VERSIONS/,/^};/p' "$ctexts" | grep -E "^\s*$purpose: '" | sed -E "s/.*'([^']*)'.*/\1/")
        n=$(sed -n '/^const TEXTS/,/^};/p' "$ctexts" | grep -cE "^    $purpose: \{")
        langs=$(sed -n "/^    $purpose: {/,/^    },/p" "$ctexts" | grep -cE "^        (hr|en): \{")
        if ! isDate "$v"; then echo "FAIL - consent text $purpose: version '$v' is not a date"; fail=1
        elif [ "$n" != "1" ] || [ "$langs" != "2" ]; then echo "FAIL - consent text $purpose: no text in hr and en"; fail=1
        else echo "OK   - consent text $purpose: $v (hr, en)"; fi
    done
    if grep -qE "^export const CONSENT_TEXTS_DRAFT = true;" "$ctexts"; then echo "NOTE - the consent texts are DRAFTS (CONSENT_TEXTS_DRAFT): the lawyer's texts are not in yet"; fi
else
    echo "FAIL - the consent texts or the library's purposes are missing"; fail=1
fi
# The data processing agreement a club signs (task 27): the template in docs/legal/ is the source, the site's /dpa its public
# summary. The template carries "NACRT" and a "Verzija nacrta: <date>" line that must be the summary's date (NOTICE_VERSIONS.dpa),
# so the two cannot drift apart unnoticed. The places still to fill ([...]) are counted as a NOTE.
dpa="$here/../../docs/legal/DPA-nacrt.md"
if [ ! -f "$dpa" ]; then echo "FAIL - docs/legal/DPA-nacrt.md (the club's data processing agreement) is missing"; fail=1
else
    tv=$(grep -oE "Verzija nacrta: [0-9]{4}-[0-9]{2}-[0-9]{2}" "$dpa" | head -1 | sed 's/Verzija nacrta: //')
    sv=$(grep -E "^\s*dpa: '" "$lib" | sed -E "s/.*'([^']*)'.*/\1/")
    if [ -z "$tv" ]; then echo "FAIL - DPA-nacrt.md has no 'Verzija nacrta: <date>' line"; fail=1
    elif [ "$tv" != "$sv" ]; then echo "FAIL - DPA-nacrt.md is version $tv, the site's summary (NOTICE_VERSIONS.dpa) $sv"; fail=1
    else echo "OK   - DPA-nacrt.md: $tv (= the site's /dpa summary)"; fi
    if grep -q "NACRT" "$dpa"; then
        echo "NOTE - DPA-nacrt.md is a DRAFT: $(grep -oE '\[[^]]+\]' "$dpa" | wc -l | tr -d ' ') places [...] to fill, $(grep -oE '\[pravnik[^]]*\]' "$dpa" | wc -l | tr -d ' ') of them for the lawyer"
    fi
fi
exit $fail
