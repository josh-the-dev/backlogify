import { GameSearchResult } from "@backlogify/types";
import { CacheModule } from "@nestjs/cache-manager";
import {
	Logger,
	NotFoundException,
	ServiceUnavailableException,
} from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import { noBoxArt } from "../../test/no-box-art";
import { noTimes } from "../../test/no-times";
import { CoversService } from "../covers/covers.service";
import { GameTimesService } from "../times/game-times.service";
import { RawgService } from "../rawg/rawg.service";
import { GamesService } from "./games.service";

describe("GamesService", () => {
	let service: GamesService;

	// Create a spy/mock for Logger methods
	const loggerLogSpy = vi
		.spyOn(Logger.prototype, "log")
		.mockImplementation(() => {});
	const loggerErrorSpy = vi
		.spyOn(Logger.prototype, "error")
		.mockImplementation(() => {});
	vi.spyOn(Logger.prototype, "warn").mockImplementation(() => {});

	const mockRawgService = {
		searchGames: vi.fn(),
		getGameDetails: vi.fn(),
		getPopularGames: vi.fn(),
		getScreenshots: vi.fn(),
		getStores: vi.fn(),
		getSuggestedGames: vi.fn(),
	};

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			imports: [CacheModule.register()],
			providers: [
				GamesService,
				{ provide: CoversService, useValue: noBoxArt },
				{ provide: GameTimesService, useValue: noTimes },
				{
					provide: RawgService,
					useValue: mockRawgService,
				},
			],
		}).compile();

		service = module.get<GamesService>(GamesService);

		vi.clearAllMocks();
	});

	describe("search", () => {
		it("should log and return mapped game results", async () => {
			const query = "witcher";
			const rawgResponse = {
				results: [
					{
						id: 1,
						name: "The Witcher 3: Wild Hunt",
						background_image: "https://example.com/witcher3.jpg",
						released: "2015-05-18",
						metacritic: 92,
					},
					{
						id: 2,
						name: "The Witcher 2",
						background_image: null,
					},
				],
			};

			mockRawgService.searchGames.mockResolvedValue(rawgResponse);

			const result = await service.search(query);

			expect(result).toEqual<GameSearchResult[]>([
				{
					id: 1,
					name: "The Witcher 3: Wild Hunt",
					coverUrl: "https://example.com/witcher3.jpg",
					boxArtUrl: null,
					releaseDate: "2015-05-18",
					metacritic: 92,
				},
				{
					id: 2,
					name: "The Witcher 2",
					coverUrl: null,
					boxArtUrl: null,
					releaseDate: null,
					metacritic: null,
				},
			]);

			expect(mockRawgService.searchGames).toHaveBeenCalledWith(query, 1);
			expect(loggerLogSpy).toHaveBeenCalledWith("Searching games (page 1)");
		});

		it("should forward the requested page to RawgService", async () => {
			mockRawgService.searchGames.mockResolvedValue({ results: [] });

			await service.search("witcher", 4);

			expect(mockRawgService.searchGames).toHaveBeenCalledWith("witcher", 4);
		});

		it("should convert undefined or empty background_image to null", async () => {
			const query = "test-game";
			const rawgResponse = {
				results: [
					{ id: 3, name: "Game A", background_image: undefined },
					{ id: 4, name: "Game B", background_image: "" },
				],
			};

			mockRawgService.searchGames.mockResolvedValue(rawgResponse);

			const result = await service.search(query);

			expect(result).toEqual([
				{
					id: 3,
					name: "Game A",
					coverUrl: null,
					boxArtUrl: null,
					releaseDate: null,
					metacritic: null,
				},
				{
					id: 4,
					name: "Game B",
					coverUrl: null,
					boxArtUrl: null,
					releaseDate: null,
					metacritic: null,
				},
			]);
		});

		it("should return empty array for no results", async () => {
			const query = "empty-search";
			const rawgResponse = { results: [] };
			mockRawgService.searchGames.mockResolvedValue(rawgResponse);

			const result = await service.search(query);

			expect(result).toEqual([]);
			expect(loggerLogSpy).toHaveBeenCalledWith("Searching games (page 1)");
		});

		it("should log error and re-throw if rawgService.searchGames fails", async () => {
			const query = "fail-test";
			const error = new Error("RAWG API failure");
			mockRawgService.searchGames.mockRejectedValue(error);

			await expect(service.search(query)).rejects.toThrow(error);

			expect(loggerLogSpy).toHaveBeenCalledWith("Searching games (page 1)");
			expect(loggerErrorSpy).toHaveBeenCalledWith(
				"Failed to search games",
				error.stack,
			);
		});
	});

	describe("getPopularGames", () => {
		it("should log and return mapped popular games", async () => {
			const rawgResponse = {
				results: [
					{
						id: 3328,
						name: "The Witcher 3: Wild Hunt",
						background_image: "https://example.com/witcher3.jpg",
						released: "2015-05-18",
						metacritic: 92,
					},
				],
			};

			mockRawgService.getPopularGames.mockResolvedValue(rawgResponse);

			const result = await service.getPopularGames();

			expect(result).toEqual([
				{
					id: 3328,
					name: "The Witcher 3: Wild Hunt",
					coverUrl: "https://example.com/witcher3.jpg",
					boxArtUrl: null,
					releaseDate: "2015-05-18",
					metacritic: 92,
				},
			]);
			expect(loggerLogSpy).toHaveBeenCalledWith(
				"Fetching popular games (page 1)",
			);
		});

		it("should forward the requested page to RawgService", async () => {
			mockRawgService.getPopularGames.mockResolvedValue({ results: [] });

			await service.getPopularGames(2);

			expect(mockRawgService.getPopularGames).toHaveBeenCalledWith(2);
		});

		it("should log error and re-throw if rawgService.getPopularGames fails", async () => {
			const error = new Error("RAWG API failure");
			mockRawgService.getPopularGames.mockRejectedValue(error);

			await expect(service.getPopularGames()).rejects.toThrow(error);

			expect(loggerErrorSpy).toHaveBeenCalledWith(
				"Failed to fetch popular games",
				error.stack,
			);
		});
	});

	describe("getGameDetails", () => {
		it("should log and return mapped game details correctly", async () => {
			const id = "123";
			const rawgGame = {
				id: 123,
				name: "Elden Ring",
				description: "<p>An epic open-world RPG</p>",
				released: "2022-02-25",
				background_image: "https://example.com/eldenring.jpg",
				genres: [
					{ id: 1, name: "RPG" },
					{ id: 2, name: "Action" },
				],
				platforms: [
					{ platform: { id: 1, name: "PC" } },
					{ platform: { id: 2, name: "PlayStation 5" } },
				],
			};

			mockRawgService.getGameDetails = vi.fn().mockResolvedValue(rawgGame);

			const result = await service.getGameDetails(id);

			expect(mockRawgService.getGameDetails).toHaveBeenCalledWith(id);

			expect(result).toEqual({
				id: 123,
				name: "Elden Ring",
				description: "<p>An epic open-world RPG</p>",
				releaseDate: "2022-02-25",
				coverUrl: "https://example.com/eldenring.jpg",
				boxArtUrl: null,
				genres: ["RPG", "Action"],
				platforms: ["PC", "PlayStation 5"],
				hoursToBeat: null,
			});

			expect(loggerLogSpy).toHaveBeenCalledWith(
				`Fetching game details for ID: "${id}"`,
			);
		});
		it("should handle missing fields gracefully", async () => {
			const id = "456";
			const rawgGame = {
				id: 456,
				name: "Mystery Game",
				description: null,
				released: null,
				background_image: undefined,
				genres: [],
				platforms: [],
			};

			mockRawgService.getGameDetails = vi.fn().mockResolvedValue(rawgGame);

			const result = await service.getGameDetails(id);

			expect(result).toEqual({
				id: 456,
				name: "Mystery Game",
				description: "",
				releaseDate: null,
				coverUrl: null,
				boxArtUrl: null,
				genres: [],
				platforms: [],
				hoursToBeat: null,
			});
		});

		it("should log error and re-throw when RawgService fails", async () => {
			const id = "999";
			const error = new Error("RAWG details fetch failed");

			mockRawgService.getGameDetails = vi.fn().mockRejectedValue(error);

			await expect(service.getGameDetails(id)).rejects.toThrow(error);

			expect(loggerLogSpy).toHaveBeenCalledWith(
				`Fetching game details for ID: "${id}"`,
			);
			expect(loggerErrorSpy).toHaveBeenCalledWith(
				"Failed to fetch game details",
				error.stack,
			);
		});
	});

	describe("getGameExtras", () => {
		it("should map screenshots, stores and similar games", async () => {
			mockRawgService.getScreenshots.mockResolvedValue({
				results: [
					{ id: 1, image: "https://example.com/a.jpg" },
					{ id: 2, image: "https://example.com/b.jpg", is_deleted: true },
					{ id: 3, image: "" },
				],
			});
			mockRawgService.getStores.mockResolvedValue({
				results: [
					{ id: 10, store_id: 1, url: "https://store.steampowered.com/app/1" },
					{ id: 11, store_id: 999, url: "https://unknown.example/buy" },
					{ id: 12, store_id: 5, url: "" },
				],
			});
			mockRawgService.getSuggestedGames.mockResolvedValue({
				results: [
					{
						id: 7,
						name: "The Sequel",
						background_image: "https://example.com/seq.jpg",
						released: "2024-01-01",
						metacritic: 88,
					},
				],
			});

			const result = await service.getGameExtras("123");

			expect(result).toEqual({
				screenshots: ["https://example.com/a.jpg"],
				stores: [
					{
						storeId: 1,
						name: "Steam",
						url: "https://store.steampowered.com/app/1",
					},
					{
						storeId: 999,
						name: "Store",
						url: "https://unknown.example/buy",
					},
				],
				similar: [
					{
						id: 7,
						name: "The Sequel",
						coverUrl: "https://example.com/seq.jpg",
						boxArtUrl: null,
						releaseDate: "2024-01-01",
						metacritic: 88,
					},
				],
			});
		});

		it("should degrade each sub-resource to empty when its RAWG call fails", async () => {
			mockRawgService.getScreenshots.mockRejectedValue(new Error("boom"));
			mockRawgService.getStores.mockResolvedValue({
				results: [{ id: 1, store_id: 1, url: "https://steam" }],
			});
			mockRawgService.getSuggestedGames.mockRejectedValue(new Error("boom"));

			const result = await service.getGameExtras("123");

			expect(result).toEqual({
				screenshots: [],
				stores: [{ storeId: 1, name: "Steam", url: "https://steam" }],
				similar: [],
			});
		});
	});

	describe("caching", () => {
		const rawgGame = { id: 1, name: "Doom", description: "Rip and tear." };

		it("asks RAWG for a game once, however often it is viewed", async () => {
			mockRawgService.getGameDetails.mockResolvedValue(rawgGame);

			const first = await service.getGameDetails("1");
			const second = await service.getGameDetails("1");

			expect(second).toEqual(first);
			expect(mockRawgService.getGameDetails).toHaveBeenCalledTimes(1);
		});

		it("shares one RAWG request between simultaneous views", async () => {
			mockRawgService.getGameDetails.mockResolvedValue(rawgGame);

			await Promise.all([
				service.getGameDetails("1"),
				service.getGameDetails("1"),
			]);

			expect(mockRawgService.getGameDetails).toHaveBeenCalledTimes(1);
		});

		it("keeps different games, searches and pages apart", async () => {
			mockRawgService.getGameDetails.mockImplementation(async (id) => ({
				...rawgGame,
				id: Number(id),
			}));
			mockRawgService.searchGames.mockResolvedValue({ results: [] });

			expect((await service.getGameDetails("1")).id).toBe(1);
			expect((await service.getGameDetails("2")).id).toBe(2);

			await service.search("doom", 1);
			await service.search("doom", 2);
			await service.search("quake", 1);
			expect(mockRawgService.searchGames).toHaveBeenCalledTimes(3);
		});

		it("treats searches that differ only in case as the same", async () => {
			mockRawgService.searchGames.mockResolvedValue({ results: [rawgGame] });

			await service.search("Doom");
			await service.search("doom");

			expect(mockRawgService.searchGames).toHaveBeenCalledTimes(1);
		});

		it("caches popular games", async () => {
			mockRawgService.getPopularGames.mockResolvedValue({
				results: [rawgGame],
			});

			await service.getPopularGames();
			await service.getPopularGames();

			expect(mockRawgService.getPopularGames).toHaveBeenCalledTimes(1);
		});

		it("remembers that a game does not exist", async () => {
			mockRawgService.getGameDetails.mockRejectedValue(new NotFoundException());

			await expect(service.getGameDetails("9")).rejects.toThrow(
				NotFoundException,
			);
			await expect(service.getGameDetails("9")).rejects.toThrow(
				NotFoundException,
			);
			expect(mockRawgService.getGameDetails).toHaveBeenCalledTimes(1);
		});

		it("does not cache an outage", async () => {
			mockRawgService.getGameDetails
				.mockRejectedValueOnce(new ServiceUnavailableException())
				.mockResolvedValueOnce(rawgGame);

			await expect(service.getGameDetails("1")).rejects.toThrow(
				ServiceUnavailableException,
			);
			expect((await service.getGameDetails("1")).name).toBe("Doom");
		});

		it("only refetches the extras that failed", async () => {
			mockRawgService.getScreenshots
				.mockRejectedValueOnce(new ServiceUnavailableException())
				.mockResolvedValueOnce({ results: [{ id: 1, image: "a.jpg" }] });
			mockRawgService.getStores.mockResolvedValue({ results: [] });
			mockRawgService.getSuggestedGames.mockResolvedValue({ results: [] });

			await service.getGameExtras("1");
			const second = await service.getGameExtras("1");

			expect(second.screenshots).toEqual(["a.jpg"]);
			expect(mockRawgService.getScreenshots).toHaveBeenCalledTimes(2);
			expect(mockRawgService.getStores).toHaveBeenCalledTimes(1);
			expect(mockRawgService.getSuggestedGames).toHaveBeenCalledTimes(1);
		});
	});

	// RAWG answers 404 past the last page, which "Load more" reaches when the
	// last full page has exactly 20 games
	it("returns no games past the last page", async () => {
		mockRawgService.searchGames.mockRejectedValue(new NotFoundException());

		await expect(service.search("doom", 2)).resolves.toEqual([]);
	});
});
