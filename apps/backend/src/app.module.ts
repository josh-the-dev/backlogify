import {
	Module,
	StandardSchemaSerializerInterceptor,
	StandardSchemaValidationPipe,
} from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from "@nestjs/core";
import { ThrottlerModule } from "@nestjs/throttler";
import { z } from "zod";
import { ClientThrottlerGuard } from "./common/client-throttler.guard";
import { AllExceptionsFilter } from "./common/http-exception.filter";

import { AccountsModule } from "./accounts/accounts.module";
import { ApiKeyGuard, AuthModule } from "./auth";
import { DatabaseModule } from "./database";
import { GamesModule } from "./games/games.module";
import { HealthModule } from "./health/health.module";
import { LibraryExportModule } from "./library-export/library-export.module";
import { ProfilesModule } from "./profiles/profiles.module";
import { SteamModule } from "./steam/steam.module";
import { UserGamesModule } from "./user-games/user-games.module";

const envSchema = z.object({
	DATABASE_URL: z.string(),
	RAWG_API_KEY: z.string(),
	CLERK_SECRET_KEY: z.string(),
	CLERK_PUBLISHABLE_KEY: z.string(),
	// Only account deletion needs it, so its absence shouldn't stop the app
	CLERK_WEBHOOK_SIGNING_SECRET: z.string().optional(),
	// For box art. Without both, games keep RAWG's pictures.
	IGDB_CLIENT_ID: z.string().optional(),
	IGDB_CLIENT_SECRET: z.string().optional(),
	// For Steam import. Without it there is none.
	STEAM_API_KEY: z.string().optional(),
	API_KEY: z.string(),
	FRONTEND_URL: z.string().default("http://localhost:3000"),
	PORT: z.coerce.number().default(3001),
});

@Module({
	imports: [
		ConfigModule.forRoot({
			isGlobal: true,
			validate: (config) => {
				const result = envSchema.safeParse(config);
				if (!result.success) {
					throw new Error(`Config validation error:\n${result.error.message}`);
				}
				return result.data;
			},
		}),
		ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
		DatabaseModule,
		AccountsModule,
		AuthModule,
		GamesModule,
		HealthModule,
		LibraryExportModule,
		ProfilesModule,
		SteamModule,
		UserGamesModule,
	],
	providers: [
		{ provide: APP_GUARD, useClass: ClientThrottlerGuard },
		// ApiKeyGuard runs globally on every route, validating the x-api-key header.
		// User-games routes additionally require a valid Clerk JWT via ClerkAuthGuard,
		// which is applied at the controller level using @UseGuards(ClerkAuthGuard).
		{ provide: APP_GUARD, useClass: ApiKeyGuard },
		// Registered here rather than in main.ts so e2e tests, which build
		// the app from AppModule, run the same pipeline as production.
		// Bodies/queries validate against the schema passed to @Body/@Query,
		// and responses serialize through the one set by @ApiSchemaResponse
		{ provide: APP_FILTER, useClass: AllExceptionsFilter },
		{ provide: APP_INTERCEPTOR, useClass: StandardSchemaSerializerInterceptor },
		{
			provide: APP_PIPE,
			useValue: new StandardSchemaValidationPipe({ transform: true }),
		},
	],
})
export class AppModule {}
