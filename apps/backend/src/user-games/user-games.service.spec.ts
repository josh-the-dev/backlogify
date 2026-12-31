import type { Mock } from "vitest";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import { DRIZZLE } from "../database";
import { UserGamesService } from "./user-games.service";

describe("UserGamesService", () => {
	let service: UserGamesService;
	let mockDb: {
		select: Mock;
		insert: Mock;
		update: Mock;
		delete: Mock;
		execute: Mock;
		transaction: Mock;
	};

	beforeEach(async () => {
		mockDb = {
			select: vi.fn(),
			insert: vi.fn(),
			update: vi.fn(),
			delete: vi.fn(),
			execute: vi.fn(),
			transaction: vi.fn((run) => run(mockDb)),
		};

		const module: TestingModule = await Test.createTestingModule({
			providers: [
				UserGamesService,
				{
					provide: DRIZZLE,
					useValue: mockDb,
				},
			],
		}).compile();

		service = module.get<UserGamesService>(UserGamesService);
	});

	describe("getAll", () => {
		it("should return empty array when user has no games", async () => {
			mockDb.select.mockReturnValue({
				from: vi.fn().mockReturnValue({
					where: vi.fn().mockReturnValue({
						orderBy: vi
							.fn()
							.mockReturnValue({
								limit: vi
									.fn()
									.mockReturnValue({ offset: vi.fn().mockResolvedValue([]) }),
							}),
					}),
				}),
			});

			const result = await service.getAll("user-1", { limit: 50, offset: 0 });

			expect(result).toEqual([]);
		});

		it("should return only games belonging to the specified user", async () => {
			const mockGames = [
				{
					id: "game-1",
					userId: "user-1",
					externalServiceId: "ext-1",
					name: "Game 1",
					coverUrl: null,
					status: "backlog",
					addedAt: new Date(),
				},
				{
					id: "game-2",
					userId: "user-1",
					externalServiceId: "ext-3",
					name: "Game 3",
					coverUrl: null,
					status: "played",
					addedAt: new Date(),
				},
			];

			mockDb.select.mockReturnValue({
				from: vi.fn().mockReturnValue({
					where: vi.fn().mockReturnValue({
						orderBy: vi
							.fn()
							.mockReturnValue({
								limit: vi
									.fn()
									.mockReturnValue({
										offset: vi.fn().mockResolvedValue(mockGames),
									}),
							}),
					}),
				}),
			});

			const result = await service.getAll("user-1", { limit: 50, offset: 0 });

			expect(result).toHaveLength(2);
			expect(result.every((g) => g.userId === "user-1")).toBe(true);
			expect(result.map((g) => g.name)).toEqual(["Game 1", "Game 3"]);
		});
	});

	describe("add", () => {
		it("should add a game with all required fields", async () => {
			const insertedGame = {
				id: "generated-id",
				userId: "user-1",
				externalServiceId: "ext-123",
				name: "The Witcher 3",
				coverUrl: null,
				status: "backlog",
				addedAt: new Date(),
			};

			mockDb.insert.mockReturnValue({
				values: vi.fn().mockReturnValue({
					onConflictDoNothing: vi.fn().mockReturnValue({
						returning: vi.fn().mockResolvedValue([insertedGame]),
					}),
				}),
			});

			const { game, created } = await service.add("user-1", {
				externalServiceId: "ext-123",
				name: "The Witcher 3",
				status: "backlog",
			});

			expect(created).toBe(true);
			expect(game).toMatchObject({
				userId: "user-1",
				externalServiceId: "ext-123",
				name: "The Witcher 3",
				status: "backlog",
				coverUrl: null,
			});
			expect(game.id).toBeDefined();
			expect(game.addedAt).toBeInstanceOf(Date);
		});

		it("should add a game with optional coverUrl", async () => {
			const insertedGame = {
				id: "generated-id",
				userId: "user-1",
				externalServiceId: "ext-456",
				name: "Elden Ring",
				coverUrl: "https://example.com/elden-ring.jpg",
				status: "playing",
				addedAt: new Date(),
			};

			mockDb.insert.mockReturnValue({
				values: vi.fn().mockReturnValue({
					onConflictDoNothing: vi.fn().mockReturnValue({
						returning: vi.fn().mockResolvedValue([insertedGame]),
					}),
				}),
			});

			const { game } = await service.add("user-1", {
				externalServiceId: "ext-456",
				name: "Elden Ring",
				coverUrl: "https://example.com/elden-ring.jpg",
				status: "playing",
			});

			expect(game.coverUrl).toBe("https://example.com/elden-ring.jpg");
		});
	});

	// The rules themselves are tested in packages/types, and against a real
	// database in test/library-rules.e2e-spec.ts
	describe("update", () => {
		const storedGame = {
			id: "game-1",
			userId: "user-1",
			externalServiceId: "ext-1",
			name: "Game",
			coverUrl: null,
			status: "played",
			addedAt: new Date(),
			finishedAt: new Date("2026-06-12T00:00:00.000Z"),
			previousFinishedAt: null,
			note: null,
			pinnedAt: null,
		};

		function mockGame(game?: typeof storedGame) {
			mockDb.select.mockReturnValue({
				from: vi.fn().mockReturnValue({
					where: vi.fn().mockReturnValue({
						for: vi.fn().mockResolvedValue(game ? [game] : []),
					}),
				}),
			});
			const setMock = vi.fn((changes: object) => ({
				where: vi.fn().mockReturnValue({
					returning: vi.fn().mockResolvedValue([{ ...game, ...changes }]),
				}),
			}));
			mockDb.update.mockReturnValue({ set: setMock });
			return setMock;
		}

		it("should save what the shared rules decide, as dates", async () => {
			const setMock = mockGame(storedGame);

			const result = await service.update("user-1", "game-1", {
				status: "playing",
			});

			expect(setMock).toHaveBeenCalledTimes(1);
			expect(setMock).toHaveBeenCalledWith({
				status: "playing",
				note: null,
				finishedAt: null,
				previousFinishedAt: storedGame.finishedAt,
				pinnedAt: null,
			});
			expect(result.status).toBe("playing");
		});

		it("should reject what the shared rules refuse", async () => {
			mockGame(storedGame);

			await expect(
				service.update("user-1", "game-1", { pinned: true }),
			).rejects.toThrow(BadRequestException);
		});

		it("should throw NotFoundException when game does not exist", async () => {
			mockGame();

			await expect(
				service.update("user-1", "non-existent-id", { status: "playing" }),
			).rejects.toThrow(new NotFoundException("Game not found for this user"));
		});
	});

	describe("remove", () => {
		it("should remove an existing game", async () => {
			mockDb.delete.mockReturnValue({
				where: vi.fn().mockReturnValue({
					returning: vi.fn().mockResolvedValue([{ id: "game-1" }]),
				}),
			});

			await expect(service.remove("user-1", "game-1")).resolves.not.toThrow();
		});

		it("should throw NotFoundException when game does not exist", async () => {
			mockDb.delete.mockReturnValue({
				where: vi.fn().mockReturnValue({
					returning: vi.fn().mockResolvedValue([]),
				}),
			});

			await expect(service.remove("user-1", "non-existent-id")).rejects.toThrow(
				NotFoundException,
			);
			await expect(service.remove("user-1", "non-existent-id")).rejects.toThrow(
				"Game not found for this user",
			);
		});
	});
});
