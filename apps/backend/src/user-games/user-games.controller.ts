import {
	BadRequestException,
	Body,
	Controller,
	Delete,
	Get,
	HttpCode,
	Param,
	ParseUUIDPipe,
	Patch,
	Post,
	Query,
	Res,
	UseGuards,
} from "@nestjs/common";
import {
	ApiBearerAuth,
	ApiOperation,
	ApiResponse,
	ApiSecurity,
	ApiTags,
} from "@nestjs/swagger";
import type { Response } from "express";
import {
	addUserGameSchema,
	backlogMoodsSchema,
	paginationSchema,
	setPlatformResultSchema,
	setPlatformSchema,
	updateUserGameSchema,
	userGameSchema,
	type AddUserGame,
	type Pagination,
	type SetPlatform,
	type UpdateUserGame,
} from "@backlogify/types";
import { ClerkAuthGuard, UserId } from "../auth";
import { ApiSchemaResponse } from "../common/api-schema-response.decorator";
import { UserGamesService } from "./user-games.service";

@ApiTags("user-games")
@ApiSecurity("api-key")
@ApiBearerAuth("clerk-jwt")
@Controller("user-games")
@UseGuards(ClerkAuthGuard)
export class UserGamesController {
	constructor(private readonly userGamesService: UserGamesService) {}

	@Get()
	@ApiOperation({ summary: "Get the authenticated user's game backlog" })
	@ApiSchemaResponse(userGameSchema, {
		status: 200,
		description: "Paginated list of user games",
		isArray: true,
	})
	@ApiResponse({ status: 401, description: "Invalid or missing API key / JWT" })
	getAll(
		@UserId() userId: string,
		@Query({ schema: paginationSchema }) pagination: Pagination,
	) {
		return this.userGamesService.getAll(userId, pagination);
	}

	@Get("moods")
	@ApiOperation({
		summary: "Get the moods each game in the backlog fits",
		description:
			"From RAWG's genres and tags. Games nobody has looked up yet are looked up in the background, so ask again while it is sorting.",
	})
	@ApiSchemaResponse(backlogMoodsSchema, {
		status: 200,
		description: "Moods by RAWG ID",
	})
	@ApiResponse({ status: 401, description: "Invalid or missing API key / JWT" })
	getMoods(@UserId() userId: string) {
		return this.userGamesService.getBacklogMoods(userId);
	}

	@Post()
	@ApiOperation({
		summary: "Add a game to the authenticated user's backlog",
		description:
			"The name and cover come from RAWG. Safe to repeat: a game the user already has is returned unchanged, with a 200.",
	})
	@ApiSchemaResponse(userGameSchema, {
		status: 201,
		description: "Game added to backlog",
	})
	@ApiSchemaResponse(userGameSchema, {
		status: 200,
		description: "Game was already in the library, returned unchanged",
	})
	@ApiResponse({ status: 400, description: "Invalid request body" })
	@ApiResponse({ status: 401, description: "Invalid or missing API key / JWT" })
	@ApiResponse({ status: 404, description: "No such game on RAWG" })
	@ApiResponse({
		status: 503,
		description: "RAWG could not be asked about the game, so nothing was saved",
	})
	async addGame(
		@UserId() userId: string,
		@Body({ schema: addUserGameSchema }) body: AddUserGame,
		@Res({ passthrough: true }) response: Response,
	) {
		const { game, created } = await this.userGamesService.add(userId, body);
		response.status(created ? 201 : 200);
		return game;
	}

	// A POST, so a backend without it answers 404. A PATCH would reach :gameId
	// there and answer 400, which looks like a mistake in the request.
	@Post("platforms")
	@HttpCode(200)
	@ApiOperation({
		summary: "Add a platform to several games, or take it off",
		description:
			"Their other platforms stay. Games that aren't the user's are ignored.",
	})
	@ApiSchemaResponse(setPlatformResultSchema, {
		status: 200,
		description: "Which games changed",
	})
	@ApiResponse({ status: 400, description: "Invalid request body" })
	@ApiResponse({ status: 401, description: "Invalid or missing API key / JWT" })
	setPlatform(
		@UserId() userId: string,
		@Body({ schema: setPlatformSchema }) body: SetPlatform,
	) {
		return this.userGamesService.setPlatform(userId, body);
	}

	@Patch(":gameId")
	@ApiOperation({
		summary:
			"Update a game's status, note, finish date, Up next pin, or platforms",
	})
	@ApiSchemaResponse(userGameSchema, {
		status: 200,
		description: "Game updated",
	})
	@ApiResponse({
		status: 400,
		description:
			"Invalid field value, empty body, or a pin or finish date the status doesn't allow",
	})
	@ApiResponse({ status: 401, description: "Invalid or missing API key / JWT" })
	@ApiResponse({ status: 404, description: "Game not found for this user" })
	update(
		@UserId() userId: string,
		@Param("gameId", ParseUUIDPipe) gameId: string,
		@Body({ schema: updateUserGameSchema }) body: UpdateUserGame,
	) {
		if (
			body.status === undefined &&
			body.note === undefined &&
			body.finishedAt === undefined &&
			body.pinned === undefined &&
			body.platforms === undefined
		) {
			throw new BadRequestException("Nothing to update");
		}

		return this.userGamesService.update(userId, gameId, body);
	}

	@Delete(":gameId")
	@HttpCode(204)
	@ApiOperation({ summary: "Remove a game from the backlog" })
	@ApiResponse({ status: 204, description: "Game removed" })
	@ApiResponse({ status: 401, description: "Invalid or missing API key / JWT" })
	@ApiResponse({ status: 404, description: "Game not found for this user" })
	remove(
		@UserId() userId: string,
		@Param("gameId", ParseUUIDPipe) gameId: string,
	): Promise<void> {
		return this.userGamesService.remove(userId, gameId);
	}
}
