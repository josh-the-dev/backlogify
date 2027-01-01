import type { AnyRouter } from "@tanstack/react-router";

// Opening a game grows the cover that was clicked into the one on its page, and
// going back shrinks it into the same tile. The browser animates between two
// elements with the same view-transition-name, one on each page. Only those two
// are ever named, at the moment of navigating, so a library of hundreds costs
// no more than a small one.

const NAME = "game-cover";
const PAGE_COVER = '[data-cover="page"]';

let clicked: Element | null = null;
let named: HTMLElement | null = null;
let leavingGame: string | undefined;
/* Which of its covers was clicked, by game. Counted from the end, as Recently
   viewed adds one at the start. */
const clickedCovers = new Map<string, number>();

/**
 * The game whose page is being left, while the next page first renders. Lists
 * use it to show their tiles at once, so the cover has somewhere to land.
 */
export const getLeavingGame = () => leavingGame;

function nameCover(cover: HTMLElement | null | undefined) {
	named?.style.removeProperty("view-transition-name");
	named = cover ?? null;
	named?.style.setProperty("view-transition-name", NAME);
}

const gameIn = (pathname: string | undefined) =>
	/^\/games\/(\d+)$/.exec(pathname ?? "")?.[1];

const tileSelector = (id: string) => `a[href="/games/${id}"] [data-cover]`;

/** The cover in the clicked link, or beside it if the link was the name. */
function findClickedCover(id: string): HTMLElement | null {
	const link = clicked?.closest(`a[href="/games/${id}"]`);
	for (let el = link; el; el = el.parentElement) {
		const cover = el.querySelector<HTMLElement>(tileSelector(id));
		if (cover) return cover;
	}
	return null;
}

function isOnScreen(element: HTMLElement) {
	const { top, bottom, left, right } = element.getBoundingClientRect();
	return (
		bottom > top &&
		bottom > 0 &&
		right > 0 &&
		top < window.innerHeight &&
		left < window.innerWidth
	);
}

function findTile(id: string) {
	const tiles = [...document.querySelectorAll<HTMLElement>(tileSelector(id))];
	const same = tiles.at(-(clickedCovers.get(id) ?? 1));
	return same && isOnScreen(same) ? same : tiles.find(isOnScreen);
}

export function setupCoverMorph(router: AnyRouter) {
	if (typeof document === "undefined") return;
	const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
	let opening: HTMLElement | null = null;

	// Before the router handles the click
	window.addEventListener(
		"click",
		({ target }) => {
			clicked = target instanceof Element ? target : null;
		},
		true,
	);

	router.subscribe("onBeforeLoad", ({ fromLocation, toLocation }) => {
		const from = gameIn(fromLocation?.pathname);
		const to = gameIn(toLocation.pathname);
		nameCover(null);
		opening = null;
		leavingGame = undefined;
		if (from !== to && !reducedMotion.matches) {
			opening = to ? findClickedCover(to) : null;
			if (to && opening) {
				const tiles = [...document.querySelectorAll(tileSelector(to))];
				clickedCovers.set(to, tiles.length - tiles.indexOf(opening));
				nameCover(opening);
			} else if (from) {
				leavingGame = from;
				nameCover(document.querySelector<HTMLElement>(PAGE_COVER));
			}
		}
		clicked = null;
	});

	// Runs after the router has restored the scroll position, and before the
	// browser looks at where the new page's cover is
	router.subscribe("onRendered", () => {
		if (opening) {
			const cover = document.querySelector<HTMLElement>(PAGE_COVER);
			nameCover(cover);
			// Already loaded, so there is a picture to grow at once
			if (cover && opening instanceof HTMLImageElement && opening.currentSrc) {
				cover.style.backgroundImage = `url(${JSON.stringify(opening.currentSrc)})`;
			}
		} else if (leavingGame) {
			nameCover(findTile(leavingGame));
		}
		opening = null;
		leavingGame = undefined;
	});
}
