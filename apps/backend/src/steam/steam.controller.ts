import {
	Body,
	Controller,
	Get,
	HttpCode,
	NotFoundException,
	Post,
	UseGuards,
} from "@nestjs/common";
import {
	ApiBearerAuth,
	ApiOperation,
	ApiResponse,
	ApiSecurity,
	ApiTags,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import {
	importGamesSchema,
	importResultSchema,
	steamLibrarySchema,
	steamProfileSchema,
	steamStatusSchema,
	type ImportGames,
	type ImportResult,
} from "@backlogify/types";
import { ClerkAuthGuard, UserId } from "../auth";
import { ApiSchemaResponse } from "../common/api-schema-response.decorator";
import { SteamLibraryService } from "./steam-library.service";

@ApiTags("steam")
@ApiSecurity("api-key")
@Controller("steam")
export class SteamController {
	constructor(private readonly library: SteamLibraryService) {}

	@Get()
	@ApiOperation({ summary: "Whether Steam import is on" })
	@ApiSchemaResponse(steamStatusSchema, { status: 200, description: "Status" })
	getStatus() {
		return { enabled: this.library.enabled };
	}

	// A POST, so the profile stays out of URLs, which servers log
	@Post("library")
	@HttpCode(200)
	@UseGuards(ClerkAuthGuard)
	@ApiBearerAuth("clerk-jwt")
	@Throttle({ default: { limit: 10, ttl: 60_000 } })
	@ApiOperation({
		summary: "List the games on a Steam profile, matched to RAWG",
		description: "Nothing about the profile is saved.",
	})
	@ApiSchemaResponse(steamLibrarySchema, {
		status: 200,
		description: "The games, or why there are none",
	})
	@ApiResponse({ status: 400, description: "Not a Steam profile" })
	@ApiResponse({ status: 404, description: "Steam import is off" })
	@ApiResponse({ status: 503, description: "Steam didn't answer" })
	getLibrary(@Body({ schema: steamProfileSchema }) body: { profile: string }) {
		this.assertEnabled();
		return this.library.getLibrary(body.profile);
	}

	@Post("import")
	@HttpCode(200)
	@UseGuards(ClerkAuthGuard)
	@ApiBearerAuth("clerk-jwt")
	@ApiOperation({
		summary: "Add several games to the authenticated user's library",
		description:
			"Names and covers come from our own records. Safe to repeat: games the user already has are left unchanged.",
	})
	@ApiSchemaResponse(importResultSchema, {
		status: 200,
		description: "How many games were added",
	})
	@ApiResponse({ status: 400, description: "Invalid request body" })
	@ApiResponse({ status: 404, description: "Steam import is off" })
	importGames(
		@UserId() userId: string,
		@Body({ schema: importGamesSchema }) { games }: ImportGames,
	): Promise<ImportResult> {
		this.assertEnabled();
		return this.library.importGames(userId, games);
	}

	private assertEnabled(): void {
		if (!this.library.enabled) throw new NotFoundException();
	}
}
