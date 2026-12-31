import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { useRequestLog } from "./common/request-log";

async function bootstrap() {
	const app = await NestFactory.create(AppModule, {
		// Webhook signatures cover the exact bytes that were sent
		rawBody: true,
	});

	useRequestLog(app);

	// Railway sends SIGTERM to the old deployment once the new one is live
	app.enableShutdownHooks();

	app.use(helmet());

	app.enableCors({
		origin: process.env.FRONTEND_URL || "http://localhost:3000",
	});

	const swaggerConfig = new DocumentBuilder()
		.setTitle("Backlogify API")
		.setDescription("REST API for the Backlogify video game backlog tracker")
		.setVersion("1.0")
		.addApiKey({ type: "apiKey", in: "header", name: "x-api-key" }, "api-key")
		.addBearerAuth(
			{ type: "http", scheme: "bearer", bearerFormat: "JWT" },
			"clerk-jwt",
		)
		.build();

	const document = SwaggerModule.createDocument(app, swaggerConfig);
	SwaggerModule.setup("api", app, document);

	const port = process.env.PORT ?? 3001;
	await app.listen(port, "0.0.0.0");
	console.log(`Server listening on port ${port}`);
}
bootstrap();
