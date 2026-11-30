# Gifts2Humanity

A public collection of free tools, books, games, music, design utilities, and printable sheets. The site runs on GitHub Pages using HTML, CSS, and browser JavaScript. It has no build step or server dependencies.

## Run locally

Run `python3 -m http.server 8000` from the repository root and open `http://localhost:8000/`. An HTTP server is needed for the site's JavaScript modules.

## Deploy

In GitHub, open **Settings → Pages** and choose **Deploy from a branch**, the **main** branch, and **/ (root)**. The site uses relative asset paths so it can run under the repository name. Changes pushed to that branch deploy through GitHub Pages.

## Add to the collection

Prefer entries that make a common task easier when other options require subscriptions, bundled software, or a complicated workflow. For games, check the controls on mobile and desktop and play through a round before listing it.

Edit `catalog.js`. Check that the specific linked resource can be used without payment, signups, ads, or service quotas. Include the creator and a source link. If redistribution is permitted, record the license and any attribution requirements before copying files. For public-domain books, link to the source edition and identify the jurisdiction. External providers may change their terms or availability.

Anything2PNG’s static browser edition is served from `apps/anything2png/` with its third-party notices. The copy is based on upstream revision `c1c0527` and decodes files inside the browser. Project Gutenberg book entries link to the online edition, EPUB, and source listing. The additional entries in `books-library.js` were selected from the [rOpenSci snapshot of Project Gutenberg metadata](https://github.com/ropensci/gutenbergr/blob/master/data/gutenberg_metadata.rda), using only titles that have text and are marked public domain in the U.S. Some Gutenberg editions include separate usage terms for the Project Gutenberg name or license.

## Music

Every track has a direct download on its card. The original loops are WAVs. The [classical recordings](music/classical/SOURCES.md) are MP3s synthesized from public-domain scores. All tracks are free of third-party samples, voice tags, and inserted watermarks. Before adding a track, verify its source and reuse terms and check the full audio for watermarks.

## Reuse

The original Gifts2Humanity games, browser tools, printable sheets, and WAV recordings are dedicated to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Linked works retain their own terms.

## Geography data and QR code

The site serves its geography data locally. See [Map and place data credits](map-data/SOURCES.md) for coverage and licences. To regenerate the projected maps and quiz data, install `geonamescache==3.0.2` for Python, run `npm ci --prefix scripts/maps`, then run `npm run --prefix scripts/maps build`. This is only needed when updating the datasets.

Text Comparison uses [jsdiff 8.0.3](https://github.com/kpdecker/jsdiff) under its [BSD license](vendor/JSDIFF-LICENSE.txt).

The Batch File Renamer packages files locally with [fflate 0.8.2](https://github.com/101arrowz/fflate) under the [MIT license](vendor/FFLATE-LICENSE.txt).

The QR generator uses Kazuhiko Arase’s [qrcode-generator 2.0.4](https://github.com/kazuhikoarase/qrcode-generator) under its [MIT license](vendor/QR-LICENSE.txt).

Keep personal GitHub profiles, repository links, and account-specific hosting URLs out of the visitor-facing site.

## Bible edition index

The Bible Library links to publisher-hosted readers. The edition metadata comes from the [eBible.org catalog snapshot](https://github.com/BibleNLP/ebible/blob/2bde52b4c2cfd7056cf4ed07c48969647df79744/metadata/translations.csv), reduced to language, title, reader URL, book counts and public-domain status. The New International Version (NIV) entry links directly to Biblica’s reader. The site shares edition links and metadata. Edition sites list applicable rights.

Each catalog entry has its own illustration, served as a local WebP in `assets/covers/`. Book and recording illustrations are organized by catalog identifier. Panels inside the collection use the matching cover as their header.

The File Metadata Viewer & Editor reads image tags with [ExifR 7.1.3](vendor/EXIFR-LICENSE.txt) and edits PDF document information with [pdf-lib 1.17.1](vendor/PDF-LIB-LICENSE.md).
