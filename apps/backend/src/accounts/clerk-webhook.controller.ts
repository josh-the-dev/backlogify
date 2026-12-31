import { verifyWebhook } from "@clerk/backend/webhooks";
import {
	BadRequestException,
	Controller,
	HttpCode,
	Inject,
	Logger,
	Post,
	type RawBodyRequest,
	Req,
	ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Request as ExpressRequest } from "express";
import { Public } from "../auth";
import { DRIZZLE } from "../database";
import * as schema from "../database/schema";
import { deleteAccount } from "./deleted-accounts";

const SIGNATURE_HEADERS = ["svix-id", "svix-timestamp", "svix-signature"];

/**
 * Clerk calls this directly, so it has no API key: the signature proves who is
 * asking. Clerk retries anything but a 2xx for about a day, so only answer one
 * once the work is done. Not rate limited, or junk could crowd Clerk out.
 */
@ApiTags("webhooks")
@Controller("webhooks/clerk")
@Public()
@SkipThrottle()
export class ClerkWebhookController {
	private readonly logger = new Logger(ClerkWebhookController.name);
	private readonly signingSecret: string | undefined;

	constructor(
		config: ConfigService,
		@Inject(DRIZZLE) private readonly db: NodePgDatabase<typeof schema>,
	) {
		this.signingSecret = config.get<string>("CLERK_WEBHOOK_SIGNING_SECRET");
		if (!this.signingSecret) {
			this.logger.error(
				"CLERK_WEBHOOK_SIGNING_SECRET is not set, so deleted accounts keep their data",
			);
		}
	}

	@Post()
	@HttpCode(204)
	@ApiOperation({
		summary: "Receive Clerk events",
		description:
			"Removes the data of deleted users. Safe to repeat. Other events are accepted and ignored.",
	})
	@ApiResponse({ status: 204, description: "Event handled" })
	@ApiResponse({ status: 400, description: "Not a valid, signed Clerk event" })
	@ApiResponse({ status: 503, description: "No signing secret is configured" })
	async receive(@Req() request: RawBodyRequest<ExpressRequest>): Promise<void> {
		const event = await this.verify(request);
		if (event.type !== "user.deleted") return;
		if (!event.data.id) throw new BadRequestException("No user ID");

		const { games, profiles } = await deleteAccount(this.db, event.data.id);
		this.logger.log(
			`Removed a deleted account: ${games} games, ${profiles} profiles`,
		);
	}

	private async verify(request: RawBodyRequest<ExpressRequest>) {
		if (!this.signingSecret) {
			throw new ServiceUnavailableException("Webhooks are not configured");
		}
		const headers = new Headers();
		for (const name of SIGNATURE_HEADERS) {
			const value = request.get(name);
			if (value) headers.set(name, value);
		}
		try {
			return await verifyWebhook(
				new Request("http://localhost/webhooks/clerk", {
					method: "POST",
					headers,
					body: request.rawBody?.toString("utf8") ?? "",
				}),
				{ signingSecret: this.signingSecret },
			);
		} catch {
			throw new BadRequestException("Invalid webhook signature");
		}
	}
}
