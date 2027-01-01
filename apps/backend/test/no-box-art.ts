/** Stands in for CoversService, as it behaves without the IGDB keys. */
export const noBoxArt = {
	addToList: async (games: { slug?: string }[]) =>
		games.map(({ slug: _slug, ...game }) => ({ ...game, boxArtUrl: null })),
	addToLibrary: async (games: object[]) =>
		games.map((game) => ({ ...game, boxArtUrl: null })),
	requestForNewEntries: () => {},
};
