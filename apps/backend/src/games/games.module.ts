import { CacheModule } from "@nestjs/cache-manager";
import { Module } from "@nestjs/common";
import { CoversModule } from "../covers/covers.module";
import { TimesModule } from "../times/times.module";
import { RawgModule } from "../rawg/rawg.module";
import { CommunityService } from "./community.service";
import { GamesController } from "./games.controller";
import { GamesService } from "./games.service";

@Module({
	// In memory. The default cap of 5,000 entries is low for lists that also
	// cache each of their games.
	imports: [
		CacheModule.register({ max: 10_000 }),
		CoversModule,
		RawgModule,
		TimesModule,
	],
	controllers: [GamesController],
	providers: [GamesService, CommunityService],
	exports: [GamesService],
})
export class GamesModule {}
