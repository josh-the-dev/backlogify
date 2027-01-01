import { Controller, Get, Header, UseGuards } from "@nestjs/common";
import {
	ApiBearerAuth,
	ApiOperation,
	ApiResponse,
	ApiSecurity,
	ApiTags,
} from "@nestjs/swagger";
import { libraryExportSchema } from "@backlogify/types";
import { ClerkAuthGuard, UserId } from "../auth";
import { ApiSchemaResponse } from "../common/api-schema-response.decorator";
import { LibraryExportService } from "./library-export.service";

@ApiTags("user-games")
@ApiSecurity("api-key")
@ApiBearerAuth("clerk-jwt")
@Controller("user-games/export")
@UseGuards(ClerkAuthGuard)
export class LibraryExportController {
	constructor(private readonly libraryExport: LibraryExportService) {}

	@Get()
	@Header("Cache-Control", "no-store")
	@ApiOperation({
		summary: "Get everything the authenticated user has saved",
		description:
			"The whole library at one moment, in one answer. It holds private notes and dates, so it is only for its owner.",
	})
	@ApiSchemaResponse(libraryExportSchema, {
		status: 200,
		description: "The library, username and shared years",
	})
	@ApiResponse({ status: 401, description: "Invalid or missing API key / JWT" })
	getAll(@UserId() userId: string) {
		return this.libraryExport.getAll(userId);
	}
}
