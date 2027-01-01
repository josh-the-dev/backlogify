import { Module } from "@nestjs/common";
import { RawgModule } from "../rawg/rawg.module";
import { CoverMatcher } from "./cover-matcher";
import { CoversService } from "./covers.service";
import { IgdbService } from "./igdb.service";
import { WikidataService } from "./wikidata.service";

@Module({
	imports: [RawgModule],
	providers: [CoverMatcher, CoversService, IgdbService, WikidataService],
	exports: [CoversService, IgdbService, WikidataService],
})
export class CoversModule {}
