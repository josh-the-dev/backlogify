/** Stands in for GameTimesService, as it behaves without the IGDB keys. */
export const noTimes = { getHours: async () => new Map<string, number>() };
