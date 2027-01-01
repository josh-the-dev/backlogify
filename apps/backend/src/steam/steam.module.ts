import { Module } from "@nestjs/common";
import { AuthModule } from "../auth";
import { CoversModule } from "../covers/covers.module";
import { RawgModule } from "../rawg/rawg.module";
import { UserGamesModule } from "../user-games/user-games.module";
import { SteamController } from "./steam.controller";
import { SteamLibraryService } from "./steam-library.service";
import { SteamLinksService } from "./steam-links.service";
import { SteamService } from "./steam.service";

@Module({
	imports: [AuthModule, CoversModule, RawgModule, UserGamesModule],
	controllers: [SteamController],
	providers: [SteamLibraryService, SteamLinksService, SteamService],
})
export class SteamModule {}
