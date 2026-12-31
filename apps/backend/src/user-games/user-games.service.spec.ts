import type { Mock } from "vitest";
import { NotFoundException } from "@nestjs/common";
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
						limit: vi.fn().mockReturnValue({
							offset: vi.fn().mockResolvedValue([]),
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
						limit: vi.fn().mockReturnValue({
							offset: vi.fn().mockResolvedValue(mockGames),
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

	describe("update", () => {
		function mockUpdateChain(result: unknown[]) {
			const setMock = vi.fn().mockReturnValue({
				where: vi.fn().mockReturnValue({
					returning: vi.fn().mockResolvedValue(result),
				}),
			});
			mockDb.update.mockReturnValue({ set: setMock });
			return setMock;
		}

		const updatedGame = {
			id: "game-1",
			userId: "user-1",
			externalServiceId: "ext-1",
			name: "Game",
			coverUrl: null,
			status: "playing",
			addedAt: new Date(),
			finishedAt: null,
			note: null,
		};

		it("should update the status of an existing game", async () => {
			mockUpdateChain([updatedGame]);

			const result = await service.update("user-1", "game-1", {
				status: "playing",
			});

			expect(result.status).toBe("playing");
		});

		it("should stamp finishedAt when status moves to played", async () => {
			const setMock = mockUpdateChain([
				{ ...updatedGame, status: "played", finishedAt: new Date() },
			]);

			await service.update("user-1", "game-1", { status: "played" });

			expect(setMock).toHaveBeenCalledWith({
				status: "played",
				finishedAt: expect.any(Date),
				pinnedAt: null,
			});
		});

		it("should clear finishedAt when status moves away from played", async () => {
			const setMock = mockUpdateChain([updatedGame]);

			await service.update("user-1", "game-1", { status: "abandoned" });

			expect(setMock).toHaveBeenCalledWith({
				status: "abandoned",
				finishedAt: null,
				pinnedAt: null,
			});
		});

		it("should use an explicitly provided finishedAt over the stamp", async () => {
			const setMock = mockUpdateChain([updatedGame]);

			await service.update("user-1", "game-1", {
				status: "played",
				finishedAt: "2026-01-05T00:00:00.000Z",
			});

			expect(setMock).toHaveBeenCalledWith({
				status: "played",
				finishedAt: new Date("2026-01-05T00:00:00.000Z"),
				pinnedAt: null,
			});
		});

		it("should update note alone without touching status or finishedAt", async () => {
			const setMock = mockUpdateChain([
				{ ...updatedGame, note: "Great so far" },
			]);

			const result = await service.update("user-1", "game-1", {
				note: "Great so far",
			});

			expect(setMock).toHaveBeenCalledWith({ note: "Great so far" });
			expect(result.note).toBe("Great so far");
		});

		it("should clear note when null is provided", async () => {
			const setMock = mockUpdateChain([updatedGame]);

			await service.update("user-1", "game-1", { note: null });

			expect(setMock).toHaveBeenCalledWith({ note: null });
		});

		it("should unpin every other game before pinning", async () => {
			const setMock = mockUpdateChain([
				{ ...updatedGame, pinnedAt: new Date() },
			]);

			const result = await service.update("user-1", "game-1", {
				pinned: true,
			});

			// First statement clears the user's existing pin, second sets the
			// new one - the slot only ever holds one game
			expect(setMock).toHaveBeenCalledTimes(2);
			expect(setMock).toHaveBeenNthCalledWith(1, { pinnedAt: null });
			expect(setMock).toHaveBeenNthCalledWith(2, {
				pinnedAt: expect.any(Date),
			});
			expect(result.pinnedAt).toBeInstanceOf(Date);
		});

		it("should clear the pin when false is provided", async () => {
			const setMock = mockUpdateChain([updatedGame]);

			await service.update("user-1", "game-1", { pinned: false });

			expect(setMock).toHaveBeenCalledTimes(1);
			expect(setMock).toHaveBeenCalledWith({ pinnedAt: null });
		});

		it("should not touch other games when only unpinning", async () => {
			mockUpdateChain([updatedGame]);

			await service.update("user-1", "game-1", { pinned: false });

			expect(mockDb.update).toHaveBeenCalledTimes(1);
		});

		it("should throw NotFoundException when game does not exist", async () => {
			mockUpdateChain([]);

			await expect(
				service.update("user-1", "non-existent-id", { status: "playing" }),
			).rejects.toThrow(NotFoundException);
			await expect(
				service.update("user-1", "non-existent-id", { status: "playing" }),
			).rejects.toThrow("Game not found for this user");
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
