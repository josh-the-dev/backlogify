export const GAME_GRID_CLASSES =
	"grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 sm:gap-x-4 md:grid-cols-5 lg:grid-cols-6";

/* Motion variants: the grid staggers its tiles as they fade in */
export const gridVariants = {
	hidden: {},
	show: { transition: { staggerChildren: 0.03 } },
};

export const tileVariants = {
	hidden: { opacity: 0, y: 16 },
	show: {
		opacity: 1,
		y: 0,
		transition: { type: "spring" as const, stiffness: 300, damping: 24 },
	},
	exit: { opacity: 0, scale: 0.95, transition: { duration: 0.15 } },
};
