import type { GameStatus } from "@backlogify/types";

export const STATUS_OPTIONS: { value: GameStatus; label: string }[] = [
	{ value: "backlog", label: "Backlog" },
	{ value: "playing", label: "Playing" },
	{ value: "paused", label: "Paused" },
	{ value: "played", label: "Played" },
	{ value: "abandoned", label: "Abandoned" },
];

/* Tailwind classes for the status dot, backed by the --status-* vars in styles.css */
export const STATUS_DOT_CLASSES: Record<GameStatus, string> = {
	backlog: "bg-status-backlog",
	playing: "bg-status-playing",
	paused: "bg-status-paused",
	played: "bg-status-played",
	abandoned: "bg-status-abandoned",
};

/* The order statuses are listed in when showing every game */
export const STATUS_ORDER: Record<GameStatus, number> = {
	playing: 0,
	paused: 1,
	backlog: 2,
	played: 3,
	abandoned: 4,
};
