import { isIP } from "node:net";
import { Injectable } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";
import type { Request } from "express";

/**
 * Every visitor's traffic arrives from the frontend server, so limiting by
 * socket address would give the whole site one shared allowance. The frontend
 * sends the visitor's address in X-Client-IP instead. It only counts alongside
 * the right API key: the backend has a public URL, and this guard runs before
 * ApiKeyGuard, so anyone else could pick a new address for every request.
 */
@Injectable()
export class ClientThrottlerGuard extends ThrottlerGuard {
	protected override async getTracker(req: Request): Promise<string> {
		const clientIp = req.headers["x-client-ip"];
		const trusted =
			req.headers["x-api-key"] === process.env.API_KEY &&
			typeof clientIp === "string" &&
			isIP(clientIp) !== 0;

		// The built-in tracker groups IPv6 addresses by /64
		return super.getTracker({ ip: trusted ? clientIp : req.ip });
	}
}
