# Roadmap

Audit and plan for 2027, from 31 December 2026. Work top to bottom, ticking items off as they land. "(confirmed)" means reproduced or seen live; other findings come from reading the code, so verify each before fixing it. The original roadmap (all shipped) is in this file's git history.

## Phase 1: Broken now
- [ ] (confirmed) **Deploys cause a brief blip.** The live backend has no health check, so Railway sends it traffic before it is up. Its start command makes that slower: it repeats the pre-deploy migrations, then `nest start` recompiles the app. Railway never read `railway.toml` (whose `/` path was also wrong, now `/health`) and drops support for that file on 1 January 2027. **Still to do in the Railway dashboard:** set the backend's healthcheck to `/health` and its start command to `npm run start:prod --workspace=backend`.
- [x] (confirmed) **Game pages don't server-render.** The live `/games/3498` HTML has an empty body, so crawlers get only the meta tags. Cause: `DOMPurify.sanitize` doesn't exist without a DOM (`GameDetailsContent.tsx`). Sanitize on the server with a library that needs no DOM.
- [x] (confirmed) **A taken username returns a 500, not "taken".** Drizzle now wraps errors, so the code is at `error.cause.code` (`profiles.service.ts:79`). The unit test mocks the old shape; add a real-DB e2e test.
- [x] **The rate limit is shared by every user.** It counts by IP, but all traffic comes from the frontend server, so the whole site gets 100 requests a minute. Key it by user, or by a forwarded client IP trusted only from the frontend.
- [x] **Dropped database connections can crash the API.** The `pg` pool has no `error` listener. Add one, plus shutdown hooks.
- [x] **Docker Compose can't start the backend.** `API_KEY` is required but not passed to either app.

## Phase 1b: Stack and vulnerabilities (keep the stack, update it)
- [x] In-range security updates, matching NestJS 12.8 packages, stale `srvx` override removed. Production audit is at 0.
- [x] `npm run check` gate plus a pre-push hook for `main`; CI audit now fails on high-severity production issues.
- [ ] **TanStack Start 1.0:** move to 1.170 with Vite 8 (required), the matching router and devtools together. Then retest whether the `srvx` dependency and `cookie` alias are still needed.
- [ ] **Node 24:** Node 22 loses security support on 30 April 2027. Update CI, both Dockerfiles and Railway.
- [ ] **Dev tools:** Storybook 9 to 11, or remove it. Don't take npm's suggested `drizzle-kit` "fix": it is a downgrade to 0.18.
- [ ] **Stay clean:** Dependabot with weekly grouped updates, and a weekly scheduled audit.
- **Hold for now:** TypeScript 7, ESLint 10 and Drizzle 1.0 beta. None is needed for security.

## Phase 2: Make the implicit rules explicit
- [ ] **One entry per game per user:** nothing enforces it. Remove duplicates, then add a unique index on user + game and make "add" safe to repeat.
- [ ] **One pinned game:** unpin and pin are separate queries, so a bad game ID clears your pin and then 404s. Use a transaction and a partial unique index.
- [ ] **Status rules are written twice** (`user-games.service.ts` and the optimistic update in `queries/user-games.ts`), and the API still allows a pinned played game or a finish date on a backlog game. Put one pure `applyGameUpdate` function in `packages/types`, use it in both, and back it with DB check constraints.
- [ ] **Finish dates are lost:** moving a game off Played erases the date for good. Keep it or offer undo, and add the date editor that the API supports but the UI lacks.
- [ ] **Library paging has no sort order,** so large libraries can skip or repeat games. Order by `addedAt, id`.
- [ ] **The library cache isn't tied to a user,** so switching account or signing in through the modal can show stale data. Put the user ID in the query key.
- [ ] **Saved game data is trusted from the browser:** IDs, names and cover URLs are barely checked, and covers appear on public pages. Look them up server-side by ID.

## Phase 3: Privacy, resilience and cleanup
- [x] **Private notes are published.** Sharing exposes every "Your note" at `/u/name` with no warning. Hide them by default. I'd ship this one alongside Phase 1.
- [ ] **Deleted accounts stay public.** Nothing handles Clerk's user deletion; add a webhook that removes their data.
- [ ] **RAWG has no cache.** Merely hovering a game card triggers a lookup. Cache responses in the backend, and return 404 for missing games (currently 503).
- [ ] **Dates can be a day early** west of UTC, because release dates are parsed as UTC and shown in local time.
- [ ] **Failed requests skip the request log,** since the interceptor only logs successes.
- [ ] **Dead weight:** 28 tracked coverage files, `Sidebar`, `ExpandableNavGroup`, sample Storybook components, a manifest still named "TanStack App", and duplicated grid and status constants. Playwright specs mock `/api` routes that no longer exist and don't run in CI: rewrite them and add them.

## Phase 4: Design (evolve it, don't restart)
- Keep charcoal, ember and Bricolage. Trend pieces favour [calm palettes with one accent](https://siter.io/blog/web-design-trends) and [glass only on floating controls](https://www.orizon.co/blog/10-ui-ux-trends-that-will-shape-2027); you already have the first. These are mostly vendor opinion, so I'd skip bento grids, grain and generative UI.
- [ ] **Biggest visual win: real box art.** RAWG images are mostly landscape and get cropped to 3:4. Portrait covers would change the whole feel.
- [ ] **Make My Games answer "what now?"** Lead with Up next and Currently playing, then the backlog; shrink the stats. Add list view, sort, search, and filters saved in the URL.
- [ ] **Motion and access:** morph the cover from grid to detail page, honour reduced motion everywhere, trap focus in the mobile menu (its links stay tabbable when closed), and show hover-only buttons on tablets.

## Phase 5: Features, in the order I'd build them
1. **Steam import.** Adding games by hand is the main barrier, and [Backloggd reportedly still lacks it](https://www.achriom.com/blog/best-backloggd-alternatives/).
2. **"Pick for me":** choose by mood and available time, then pin the result. It builds on your Up next idea.
3. **Time to beat,** with total backlog hours, which [other trackers use as a selling point](https://nxto.app/blog/best-game-backlog-trackers). Needs a licensed data source.
4. **CSV/JSON export,** then platform owned, a Paused status and replays.
5. **Year in review:** a shareable card built from finish dates.

## Decisions for you
- **RAWG or IGDB?** RAWG works today, but [one developer reported it unreachable from 6 Nov 2026](https://github.com/batman-nair/CriticApp/issues/66). I'd put a provider interface in Phase 3 and trial IGDB for its covers. Its API is [free for non-commercial use](https://apis.io/providers/igdb/), so check whether your Ko-fi link matters. Existing games would need ID mapping.
- **Notes on public pages:** decided, always hidden.
- **Start point:** I suggest Phase 1 plus the notes fix as the first PRs.

## Deliberately not doing (for now)

- Reviews and star ratings: Backloggd's turf, big moderation surface, dilutes the "just track your backlog" clarity
- Friends / activity feeds
