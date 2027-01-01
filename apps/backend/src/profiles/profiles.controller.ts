import {
	Body,
	Controller,
	Delete,
	Get,
	Param,
	Put,
	Query,
	UseGuards,
} from "@nestjs/common";
import {
	ApiBearerAuth,
	ApiOperation,
	ApiResponse,
	ApiSecurity,
	ApiTags,
} from "@nestjs/swagger";
import {
	paginationSchema,
	publicBacklogSchema,
	sharedYearsSchema,
	updateProfileSchema,
	userProfileSchema,
	yearReviewSchema,
	yearSchema,
	type Pagination,
	type UpdateProfile,
} from "@backlogify/types";
import { ClerkAuthGuard, UserId } from "../auth";
import { ApiSchemaResponse } from "../common/api-schema-response.decorator";
import { ProfilesService } from "./profiles.service";
import { YearReviewsService } from "./year-reviews.service";

@ApiTags("profiles")
@ApiSecurity("api-key")
@Controller("profiles")
export class ProfilesController {
	constructor(
		private readonly profilesService: ProfilesService,
		private readonly yearReviews: YearReviewsService,
	) {}

	@Get("me")
	@UseGuards(ClerkAuthGuard)
	@ApiBearerAuth("clerk-jwt")
	@ApiOperation({ summary: "Get the authenticated user's share profile" })
	@ApiSchemaResponse(userProfileSchema, {
		status: 200,
		description: "The user's profile, or null if they haven't claimed one",
	})
	@ApiResponse({ status: 401, description: "Invalid or missing API key / JWT" })
	getMine(@UserId() userId: string) {
		return this.profilesService.getMine(userId);
	}

	@Put("me")
	@UseGuards(ClerkAuthGuard)
	@ApiBearerAuth("clerk-jwt")
	@ApiOperation({
		summary: "Claim or update the user's username and visibility",
	})
	@ApiSchemaResponse(userProfileSchema, {
		status: 200,
		description: "Profile saved",
	})
	@ApiResponse({ status: 400, description: "Invalid username" })
	@ApiResponse({ status: 401, description: "Invalid or missing API key / JWT" })
	@ApiResponse({ status: 409, description: "Username already taken" })
	upsert(
		@UserId() userId: string,
		@Body({ schema: updateProfileSchema }) body: UpdateProfile,
	) {
		return this.profilesService.upsert(userId, body);
	}

	@Get("me/years")
	@UseGuards(ClerkAuthGuard)
	@ApiBearerAuth("clerk-jwt")
	@ApiOperation({ summary: "List the years in review the user shares" })
	@ApiSchemaResponse(sharedYearsSchema, {
		status: 200,
		description: "The shared years, oldest first",
	})
	@ApiResponse({ status: 401, description: "Invalid or missing API key / JWT" })
	getSharedYears(@UserId() userId: string) {
		return this.yearReviews.getShared(userId);
	}

	@Get("me/years/:year")
	@UseGuards(ClerkAuthGuard)
	@ApiBearerAuth("clerk-jwt")
	@ApiOperation({ summary: "Get the user's own year in review" })
	@ApiSchemaResponse(yearReviewSchema, {
		status: 200,
		description: "The games the user finished that year",
	})
	@ApiResponse({ status: 401, description: "Invalid or missing API key / JWT" })
	@ApiResponse({ status: 404, description: "No games finished that year" })
	getMyYear(
		@UserId() userId: string,
		@Param("year", { schema: yearSchema }) year: number,
	) {
		return this.yearReviews.getMine(userId, year);
	}

	@Put("me/years/:year")
	@UseGuards(ClerkAuthGuard)
	@ApiBearerAuth("clerk-jwt")
	@ApiOperation({
		summary: "Share a year in review at the user's username",
		description:
			"Safe to repeat. Works whether or not the backlog is public, and doesn't change that.",
	})
	@ApiSchemaResponse(sharedYearsSchema, {
		status: 200,
		description: "The shared years, oldest first",
	})
	@ApiResponse({ status: 400, description: "No username, or not a year" })
	@ApiResponse({ status: 401, description: "Invalid or missing API key / JWT" })
	shareYear(
		@UserId() userId: string,
		@Param("year", { schema: yearSchema }) year: number,
	) {
		return this.yearReviews.share(userId, year);
	}

	@Delete("me/years/:year")
	@UseGuards(ClerkAuthGuard)
	@ApiBearerAuth("clerk-jwt")
	@ApiOperation({ summary: "Stop sharing a year in review" })
	@ApiSchemaResponse(sharedYearsSchema, {
		status: 200,
		description: "The years still shared, oldest first",
	})
	@ApiResponse({ status: 401, description: "Invalid or missing API key / JWT" })
	unshareYear(
		@UserId() userId: string,
		@Param("year", { schema: yearSchema }) year: number,
	) {
		return this.yearReviews.unshare(userId, year);
	}

	// Public, like the backlog below
	@Get(":username/years/:year")
	@ApiOperation({ summary: "Get a shared year in review by username" })
	@ApiSchemaResponse(yearReviewSchema, {
		status: 200,
		description: "The games finished that year",
	})
	@ApiResponse({ status: 404, description: "No shared year here" })
	getPublicYear(
		@Param("username") username: string,
		@Param("year", { schema: yearSchema }) year: number,
	) {
		return this.yearReviews.getPublic(username, year);
	}

	// Public: no Clerk JWT, but still behind the global ApiKeyGuard for
	// server-to-server. Returns 404 for missing or private profiles alike.
	@Get(":username/backlog")
	@ApiOperation({ summary: "Get a user's public backlog by username" })
	@ApiSchemaResponse(publicBacklogSchema, {
		status: 200,
		description: "The public backlog",
	})
	@ApiResponse({
		status: 404,
		description: "No public backlog at this username",
	})
	getPublicBacklog(
		@Param("username") username: string,
		@Query({ schema: paginationSchema }) pagination: Pagination,
	) {
		return this.profilesService.getPublicBacklog(username, pagination);
	}
}
