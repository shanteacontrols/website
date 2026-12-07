# Shantea Controls website

Jekyll website using the shared OpenDeck design for the homepage, gallery, and blog.

## Setup

Launch the container from VSCode.

## Development

This will give you file watching, browser synchronisation, auto-rebuild, CSS injecting etc (run in repository root):

```shell
$ make
```

## Build for production

```shell
$ make prod
```

Production files will be located in `_site/deploy`.

## Cloudflare Pages

Run `make deploy` in the dev container to build and upload the site to the `shanteacontrols` Pages project. Use `master` as the Pages production branch. Wrangler reads `.env.local` from the repository root. This file is ignored by Git. Set `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` there once, using a token with **Account → Cloudflare Pages → Edit** for your account.

## Official sources

The site tracks the [OpenDeck wiki](https://github.com/shanteacontrols/OpenDeck/wiki) in `OpenDeck.wiki/` and the [configurator](https://github.com/shanteacontrols/OpenDeckUI) in `OpenDeckUI/` as Git submodules.

`make`, `make prod`, and `make deploy` initialize the submodules on a new clone and fetch their configured upstream branches before building. Run `make sources` (or `make boards`) for the refresh alone. A fetch or import failure stops the build before deployment.

The importer reads the wiki board index, board overviews and wiring tables to build the catalog and finder capacities, and reads the sensor list from the supported-components guide. The configurator supplies the demo field labels, bounds and choices, block icons, and shared theme colors. Demo interactions and presets are maintained in this website.

The importer also compiles OpenDeckUI’s `FormSelect.vue` and its dark-theme field rules for the explorer. The build generates the dropdown bundle in `js/generated/` and reads the configurator’s font family, size, and font stylesheet from the same revision.

The build copies board photos from the wiki directly into `_site/images/boards/` for the gallery and finder. The touchscreen demo uses five Bergamot layouts from a pinned OpenDeck firmware revision. The first build downloads and converts the original bitmaps, then caches the PNGs in `.jekyll-cache/`. Both sets of images ship with the site.

The importer prints both source revisions. Following an upstream change, commit the updated submodule pointers together with changed generated files to record that snapshot. To regenerate from the checked-out revisions without fetching, run `node scripts/import-sources.js` after installing dependencies and initializing both submodules. Uncommitted edits inside the submodules are excluded from imports.

Run the importer tests with `node --test scripts/*.test.js`.

## Design and assets

All pages use `_layouts/platform.html` and `_scss/landing/platform.scss`.
Gallery sections are shared includes, and the blog uses the same navigation, typography, and colors.
Full builds clear `_site` before generating pages and assets. Production builds write the finished site to `_site/deploy`.
