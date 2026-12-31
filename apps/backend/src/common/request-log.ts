import { randomUUID } from "node:crypto";
import { type INestApplication, Logger } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";

type LoggedRequest = Request & { correlationId?: string };

// Anyone can send this header, and it ends up in the logs
const CORRELATION_ID = /^[\w-]{1,64}$/;

/**
 * The route's pattern, such as /profiles/:username/backlog. The real address
 * can hold usernames and searches, so it stays out of the logs.
 */
export function routeOf(request: Request): string {
	const path: unknown = request.route?.path;
	return typeof path === "string" ? path : "(no route)";
}

/**
 * Gives each request an ID, echoed in X-Request-ID, and logs one line when it
 * ends: [id] METHOD /route status - Xms.
 *
 * Call before the app is initialised. Nest adds its body parser then, and
 * requests with a body it can't read never reach a module's middleware or an
 * interceptor. Guards also run before interceptors.
 */
export function useRequestLog(app: INestApplication) {
	const logger = new Logger("HTTP");

	app.use((req: LoggedRequest, res: Response, next: NextFunction) => {
		const start = Date.now();
		const sent = req.get("x-request-id");
		const correlationId =
			sent && CORRELATION_ID.test(sent) ? sent : randomUUID();
		req.correlationId = correlationId;
		res.setHeader("X-Request-ID", correlationId);

		const log = (outcome: string | number) =>
			logger.log(
				`[${correlationId}] ${req.method} ${routeOf(req)} ${outcome} - ${Date.now() - start}ms`,
			);
		res.once("finish", () => log(res.statusCode));
		res.once("close", () => {
			if (!res.writableFinished) log("aborted");
		});
		next();
	});
}
