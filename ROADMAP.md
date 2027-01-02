# Roadmap

Audit and plan for 2027, from 31 December 2026. Work top to bottom, ticking items off as they land. "(confirmed)" means reproduced or seen live; other findings come from reading the code, so verify each before fixing it. The original roadmap (all shipped) is in this file's git history.

## Phase 1: Broken now
- [x] (confirmed) **Deploys cause a brief blip.** The live backend had no health check, so Railway sent it traffic before it was up, and its start command recompiled the app on boot. Both services now have health checks (backend `/health`, frontend `/`) and the backend starts with `start:prod`, all set in the Railway dashboard: Railway never read our `railway.toml` files and drops support for them on 1 January 2027.
- [x] (confirmed) **Game pages don't server-render.** The live `/games/3498` HTML has an empty body, so crawlers get only the meta tags. Cause: `DOMPurify.sanitize` doesn't exist without a DOM (`GameDetailsContent.tsx`). Sanitize on the server with a library that needs no DOM.
- [x] (confirmed) **A taken username returns a 500, not "taken".** Drizzle now wraps errors, so the code is at `error.cause.code` (`profiles.service.ts:79`). The unit test mocks the old shape; add a real-DB e2e test.
- [x] **The rate limit is shared by every user.** It counts by IP, but all traffic comes from the frontend server, so the whole site gets 100 requests a minute. Key it by user, or by a forwarded client IP trusted only from the frontend.
- [x] **Dropped database connections can crash the API.** The `pg` pool has no `error` listener. Add one, plus shutdown hooks.
- [x] **Docker Compose can't start the backend.** `API_KEY` is required but not passed to either app.

## Phase 1b: Stack and vulnerabilities (keep the stack, update it)
- [x] In-range security updates, matching NestJS 12.8 packages, stale `srvx` override removed. Production audit is at 0.
- [x] `npm run check` gate plus a pre-push hook for `main`; CI audit now fails on high-severity production issues.
- [x] **TanStack Start 1.0:** on 1.170 with Vite 8, router and devtools moved together. The `cookie` alias is gone; `srvx` stays, because the dev server still needs it.
- [x] **Node 24:** CI, both Dockerfiles, `engines` and `@types/node`. Railway needs no setting: its backend builder reads `engines`, and the frontend builds from its Dockerfile. Supported until April 2028.
- [x] **Dev tools:** Storybook is removed: its only real story was for a component nothing used. Don't take npm's suggested `drizzle-kit` "fix": it is a downgrade to 0.18.
- [x] **Stay clean:** Dependabot with weekly grouped updates, and a weekly scheduled audit.
- **Hold for now:** TypeScript 7, ESLint 10 and Drizzle 1.0 beta. None is needed for security.

## Phase 2: Make the implicit rules explicit
- [x] (confirmed) **One entry per game per user:** nothing enforced it, and production had 1 duplicate. A unique index on user + game now does, and adding a game you already have returns your entry unchanged.
- [x] (confirmed) **One pinned game:** unpin and pin were separate queries, so a bad game ID cleared your pin and then returned a 404. They now share a transaction, and a partial unique index allows one pin per user.
- [x] (confirmed) **Status rules were written twice** (`user-games.service.ts` and the optimistic update in `queries/user-games.ts`), and the API allowed a pinned played game or a finish date on a backlog game. Both now use one pure `applyGameUpdate` in `packages/types`, backed by two DB check constraints.
- [x] (confirmed) **Finish dates were lost:** moving a game off Played erased the date for good. It is now kept aside, privately, and comes back with the game. There is a date editor on My Games and game pages, and finish dates are calendar days that read the same in every timezone.
- [x] (confirmed) **Library paging had no sort order,** so pinning a game while the pages loaded could skip one and repeat another. My Games and public backlogs now list by `addedAt, id`. No new index: the largest library has 289 games, and sorting 5,000 takes about a millisecond.
- [x] (confirmed) **The library cache wasn't tied to a user,** so switching account or signing in through the modal showed the wrong library. The user ID is now in the query key. The share dialog's username, unsaved drafts and recently viewed games had the same problem and are per user too.
- [x] (confirmed) **Saved game data was trusted from the browser:** any name, cover or ID was accepted. The backend now looks the game up by RAWG ID, using what searches already cached, and saves nothing if RAWG has no such game or can't be reached. Production had no bad IDs or cover hosts, so nothing was repaired.
- [x] (confirmed) **Stop sending names and covers when adding a game.** The frontend now sends only the ID and status. The backend can no longer be rolled back past `48c13a9` on its own: roll the frontend back first, or adding a game fails.

## Phase 3: Privacy, resilience and cleanup
- [x] **Private notes are published.** Sharing exposes every "Your note" at `/u/name` with no warning. Hide them by default. I'd ship this one alongside Phase 1.
- [x] (confirmed) **Deleted accounts stay public.** Nothing handled Clerk's user deletion. A signed webhook on the backend now removes their games and profile, Clerk retries it if it fails, and a session that outlives its account can't save anything new.
- [x] (confirmed) **RAWG has no cache.** Merely hovering a game card triggered a lookup. The backend now caches games for a week and lists for a day, in memory, so a deploy empties it. Missing games return 404 (was 503).
- [x] **Dates can be a day early** west of UTC. Already fixed along with server rendering; now tested from UTC-12 to UTC+14 everywhere a full release date or its year is shown.
- [x] (confirmed) **The year could differ between server and browser** around New Year, in the footer and the public backlog's stats, which made React report a hydration error. Both now start from the UTC year, then show the visitor's own.
- [x] (confirmed) **Failed requests skip the request log,** since the interceptor only logged successes. Every request now gets one line, even one refused before it reaches a route. The logs also held usernames, searches and, when a save failed, private notes; they now name the route and leave out all values.
- [x] **Dead weight:** removed 28 tracked coverage files, `Sidebar`, `ExpandableNavGroup`, `NavLink`, unused `badge` and `card` components and template leftovers. The manifest is named Backlogify and linked, and grid and status constants are shared. The Playwright specs mocked `/api` routes that no longer exist; they now test the real builds against a throwaway database, signed out and signed in, and run in CI and `npm run check`.

## Phase 3b: SEO and AEO (being found by search and AI answers)
Checked against the live site on 31 December 2026. Titles, descriptions, social cards and server-rendered game pages already work. Do the RAWG cache in Phase 3 first: every crawled game page costs a RAWG request, and the free plan allows 20,000 a month.
- [x] (confirmed) **Missing pages return 200.** Unknown URLs, missing games and private backlogs all looked like real pages to Google. They now return 404, and outages return 500 so real pages aren't dropped.
- [x] (confirmed) **Two copies of the site.** `www.backlogify.app` served everything without redirecting, and no page had a canonical URL. `www` pages now redirect (301), and every indexable page names its canonical URL.
- [x] (confirmed) **Crawlers can't find game pages.** `/` and `/games` had no game links in their HTML, because popular games loaded in the browser. They now load on the server, and `robots.txt` lists a sitemap (first the 100 most popular games, now the ones with our own data).
- [x] (confirmed) **`/games` and `/sign-in` reuse the home page's title and description.** Each now has its own, as does `/sign-up`, and search results and sign-in pages are marked `noindex`.
- [x] **Game pages have nothing original.** They republish RAWG's text, which [Google's spam policies](https://developers.google.com/search/docs/essentials/spam-policies) call scraping when nothing is added. Pages now show how many people have the game queued, playing, finished or abandoned, once at least 5 do. Each status needs 5 people too, and numbers are rounded down to a multiple of 5 and updated daily, so they can't point to anyone. Only those pages are indexed and in the sitemap: 2 of 452 games on 31 December 2026, growing with the user base. Time to beat came later (Phase 5), and doesn't decide what is indexed.
- [ ] **Pages that answer real questions,** such as how to tackle a backlog, and honest comparisons with other trackers. This is most of AEO: [Google says](https://developers.google.com/search/docs/appearance/ai-features) its AI results need no `llms.txt` or special markup, just original, indexable pages.
- [x] **Structured data:** `WebSite` and `Organization` on the home page, `VideoGame` and breadcrumbs on game pages. It helps machines read the page, but Google shows no rich result for `VideoGame` alone.
- [x] **Public backlogs in search:** decided, not indexed (`noindex`), since people share a link rather than ask to be on Google.
- [ ] **Search opt-in:** a separate "Let search engines find this" switch in the share dialog, for people who do want their backlog indexed.
- [ ] **Measure it:** Google Search Console is done (sitemap submitted 31 December 2026). Still open: set up Bing Webmaster Tools, check Core Web Vitals, and keep `OAI-SearchBot` allowed (it controls ChatGPT search; `GPTBot` is only for training).

## Phase 4: Design (evolve it, don't restart)
- Keep charcoal, ember and Bricolage. Trend pieces favour [calm palettes with one accent](https://siter.io/blog/web-design-trends) and [glass only on floating controls](https://www.orizon.co/blog/10-ui-ux-trends-that-will-shape-2027); you already have the first. These are mostly vendor opinion, so I'd skip bento grids, grain and generative UI.
- [x] **Biggest visual win: real box art.** RAWG images are mostly landscape and get cropped to 3:4. Games now show portrait covers from IGDB, matched through Wikidata, Steam links or an exact name and year. Anything unclear keeps RAWG's picture. In a trial of 107 games, all matched and none showed a different game. Everything else still comes from RAWG, and pages never wait for IGDB.
- [x] **Make My Games answer "what now?"** It now leads with Up next (or a suggestion: the game that has waited longest) and Currently playing, then opens on the backlog, with the stats in one line. List view, sort, search and filters are saved in the URL, and Back returns to the same place. With 289 games, the first screen loads 0.9 MB of covers instead of 46 MB, because tiles use RAWG's resized copies. The public page keeps its layout and full-size covers.
- [x] (confirmed) **Motion and access:** a game's cover now grows from its tile into its page and shrinks back, and people who prefer less motion get fades instead of movement everywhere. The mobile menu keeps keyboard focus inside and can't be reached when closed, and touch screens of any size show the buttons that otherwise wait for hover.

## Phase 5: Features, in the order I'd build them
1. [x] **Steam import.** Adding games by hand was the main barrier, and [Backloggd reportedly still lacks it](https://www.achriom.com/blog/best-backloggd-alternatives/). People paste their Steam profile link, pick games and add them in one go. Games are matched to RAWG through Wikidata, and left out when unsure: with a real library of 674, 521 matched and 152 were left out, many of them betas and demos. An import of any size costs few or no RAWG requests. Nothing about the profile is saved. It came with a privacy page, which Steam's terms require.
2. [x] **"Pick for me".** People choose one of eight moods, get a random game from their backlog that fits, and can pin it as Up next. Moods come from RAWG's tags, which cost 13 requests for a library of 500, once for everyone. In a trial, all 120 games from Steam and the Switch fitted a mood, but only 46 of 80 from the SNES and PS2 did, as older games have few tags; "Surprise me" covers the rest. RAWG's playtime isn't the time to finish a game (7 hours for Hollow Knight, where IGDB says 37), so available time uses IGDB's.
3. [x] **Time to beat.** Game pages and My Games show how long a game takes with some extras, My Games adds up the backlog, and "Pick for me" can keep to 10, 25 or 50 hours. Times come from IGDB, and cost 1 to 5 requests for a library of 500. Each needs at least 3 submissions, and ones over 200 hours or that contradict each other are left out. In a trial of 483 games, that left a time for 66% of newer games but 19% of older ones, so the total always says how many games it counts.
4. [x] **Year in review.** Each year shows how many games someone finished, month by month, with a card to save or share. It is built only from finish dates, so it never guesses: with one or two finishes it just names them, and played games without a date are listed for their owner to fix. Each year is shared on its own, off by default, even from a private backlog. The card has no covers, because RAWG bars redistribution and IGDB's rules are unclear. Moved ahead of the export on 1 January 2027, because people look back in January.
5. [x] **CSV/JSON export.** Anyone can download everything they've put in: a spreadsheet with a row per game, or a JSON file that also has their username and what they share. It has private notes and earlier finish dates, as it is only for its owner. Each file is the whole library at one moment, or nothing at all. Covers and times to beat are left out, as IGDB's data can't be passed on and covers aren't ours. RAWG's [terms](https://rawg.io/tos_api) bar "further distribution" but don't mention exports, so including game names and RAWG IDs is our own reading of them.
6. [x] **Platform owned.** People say which of ten platforms they have a game on, as many as they like, on its page or for many games at once. My Games can then be filtered by platform, and "Pick for me" can keep to one. It means the machine, not the store. It is never guessed: only new Steam imports are marked, as PC, and older games stay empty until their owner says. Only their owner sees it, and it is in the export.
7. [x] **A Paused status,** for games someone means to come back to. Pausing frees the Up next slot, and a paused game is never suggested or picked until it is back in the backlog or being played. It keeps its note, platforms and any earlier finish date. Once anyone has paused a game, the backend can't be rolled back to before this: the old one refuses to send a library with a status it doesn't know.
8. [x] **Replays.** "Play again" on a finished game keeps its finish and gives the next one its own date. Past finishes can be added too, with or without a date. A game finished twice in a year counts twice in Year in review ("19 finishes, 18 games"). Earlier finishes are private: visitors see a replayed game as Playing, so public stats can be lower than the owner's. They are in the export. The backend can still be rolled back: an older one hides earlier finishes but keeps them.

## Phase 6: Brand refresh (sharpen it, don't restart)
Done ahead of Paused and Replays, and before the search pages in Phase 3b, which will be many people's first look at the site. Charcoal, ember and Bricolage stay, as in Phase 4.
- [x] **One logo:** a small pile of cases with one pulled out, in `apps/frontend/brand/mark.svg`. Every icon is drawn from it, and the React logo left over from the template is gone from the old favicon and app icon.
- [x] **The home page** is a pile of games that picks one for you, then Steam import, "Pick for me", Year in review and a small My Games, with one still row of popular covers.
- [x] **The share image,** redrawn to match, with no statuses for Paused to date.
- [x] **One voice:** page titles, empty screens, errors and messages say what happened, then what to do next.
- [x] **A consistency pass:** every page shares one frame and header, pages reached from My Games lead back to it, and missing and broken pages share one layout.
- [x] **Paused's colour:** pale yellow, `oklch(0.88 0.11 95)`. Paused now uses it.
- [ ] **A pile view in My Games,** next to grid and list, with longer games thicker, so the home page's idea carries into the app.

## Decisions for you
- **RAWG or IGDB?** Decided: IGDB for covers and times to beat, RAWG for everything else. RAWG works today, but [one developer reported it unreachable from 6 Nov 2026](https://github.com/batman-nair/CriticApp/issues/66).
- **Is the site non-commercial?** Decided: yes, as Ko-fi is for donations. Nothing found in the [Twitch agreement](https://legal.twitch.com/en/legal/developer-agreement/) that covers IGDB says otherwise.
- **Storing IGDB's data:** the same agreement allows only 24 hours without written permission, while [IGDB's FAQ](https://api-docs.igdb.com/#faq) says storing it is fine and preferred. We go by the FAQ. Worth confirming with partner@igdb.com, as covers depend on it too.
- **Going commercial?** Settle the game data licence first. RAWG contradicts itself: its [API page](https://rawg.io/apidocs) says the free plan is non-commercial only, while its [terms](https://rawg.io/tos_api) allow small commercial projects. Both require a link back to RAWG on every page that uses its data. IGDB's free tier is non-commercial too, so ask either one in writing.
- **Notes on public pages:** decided, always hidden.
- **Start point:** I suggest Phase 1 plus the notes fix as the first PRs.

## Deliberately not doing (for now)

- Reviews and star ratings: Backloggd's turf, big moderation surface, dilutes the "just track your backlog" clarity
- Friends / activity feeds
