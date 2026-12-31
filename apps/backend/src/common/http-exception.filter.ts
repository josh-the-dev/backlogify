import {
	ArgumentsHost,
	Catch,
	ExceptionFilter,
	HttpException,
	HttpStatus,
	Logger,
} from "@nestjs/common";
import { Request, Response } from "express";
import { errorStack } from "./error-stack";
import { routeOf } from "./request-log";

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
	private readonly logger = new Logger(AllExceptionsFilter.name);

	catch(exception: unknown, host: ArgumentsHost) {
		const ctx = host.switchToHttp();
		const response = ctx.getResponse<Response>();
		const request = ctx.getRequest<Request & { correlationId?: string }>();
		const correlationId = request.correlationId;

		const status =
			exception instanceof HttpException
				? exception.getStatus()
				: HttpStatus.INTERNAL_SERVER_ERROR;

		const message =
			exception instanceof HttpException
				? exception.getResponse()
				: "Internal server error";

		if (status === HttpStatus.INTERNAL_SERVER_ERROR) {
			this.logger.error(
				`[${correlationId ?? "-"}] Unhandled exception on ${request.method} ${routeOf(request)}`,
				errorStack(exception),
			);
			response.status(status).json({ statusCode: status, message: "Internal server error", correlationId });
			return;
		}

		response.status(status).json(
			typeof message === "string" || Array.isArray(message)
				? { statusCode: status, message }
				: message,
		);
	}
}
