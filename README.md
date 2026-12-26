# sm00Z website

The pages of sm00z.org and scanner.sm00z.org, in 12 languages. `node build.mjs` makes `dist/front` (sm00z.org) and `dist/scanner` (scanner.sm00z.org).

| File | Holds |
|---|---|
| `projects.json` | Every sm00Z version. The front page lists the public ones |
| `site.json` | Names, addresses, and `released`: false keeps every download and tool button switched off |
| `updates.json` | What the programs read to learn of a newer version |
| `pages/` | The texts, in English |
| `texts/<language>.json` | Their translations: each English text and its own. A changed English text needs new ones: the build names what is missing and stops |
| `languages.json` | The 12 languages |
| `site.css` | The look, with the colors of the CPS (sm00z/cps: `static/css/tokens.css`) |

The build puts sm00Z CPS on the site too (`dist/scanner/cps`), from the repository sm00z/cps beside this one. Delete `dist` before a build.
`dist/scanner` is served from this repository's branch `gh-pages`, `dist/front` from the repository sm00z/sm00z.github.io.

GPL-3.0-or-later. The font is Figtree (SIL OFL, `fonts/OFL-Figtree.txt`).

## The update file

`updates.json` tells sm00Z CPS and the Android app which version is the newest. The build puts it on scanner.sm00z.org once `released` in `site.json` is true,
and refuses one that isn't complete. With each release set both versions, and the APK's address, size and SHA-256. To withdraw a harmful version,
add its number to `withdrawn` and set `version` to the one people should use: the programs then warn whoever still has the harmful one.
Its address is in sm00z/cps `electron/package.json` (`updates`) and sm00z/android `app/build.gradle.kts` (`UPDATES`).

sm00Z is developed with the help of AI coding tools.
