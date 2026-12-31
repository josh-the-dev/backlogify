/**
 * Stands in for RawgService where a test needs games to add but doesn't care
 * which: every ID is a real game.
 */
export const fakeRawg = {
	getGameDetails: async (id: string) => ({
		id: Number(id),
		name: `Game ${id}`,
		background_image: `https://media.rawg.io/media/games/${id}.jpg`,
	}),
};
