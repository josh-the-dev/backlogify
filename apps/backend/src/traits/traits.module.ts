import { Module } from "@nestjs/common";
import { RawgModule } from "../rawg/rawg.module";
import { GameTraitsService } from "./game-traits.service";

@Module({
	imports: [RawgModule],
	providers: [GameTraitsService],
	exports: [GameTraitsService],
})
export class TraitsModule {}
