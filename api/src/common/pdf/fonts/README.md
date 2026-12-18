# Fonts embedded in the API's PDFs

**Noto Sans** Regular and Bold, version 2.015 (Copyright 2022 The Noto Project Authors,
<https://github.com/notofonts/latin-greek-cyrillic>), licensed under the **SIL Open Font License 1.1** (`OFL.txt`,
<https://openfontlicense.org>). Taken on 2026-11-04 from the npm package `@expo-google-fonts/noto-sans` 0.4.2 (its
`LICENSE_FONT` is the OFL text here), unchanged. The OFL allows embedding the font in documents; pdfkit embeds only the
glyphs a PDF uses (a subset), which the licence also allows.

Why this font: it has every Croatian letter (Č č Ć ć Đ đ Š š Ž ž), the euro sign and the typographic quotes and dashes;
the standard PDF fonts (Helvetica, WinAnsi) have none of č ć đ š ž. `common/pdf/pdf.service.ts` loads both files;
`nest-cli.json` copies them into `dist/common/pdf/fonts/`, so the server's build has them.
