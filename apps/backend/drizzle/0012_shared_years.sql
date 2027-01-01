CREATE TABLE "shared_years" (
	"user_id" varchar(255) NOT NULL,
	"year" integer NOT NULL,
	"shared_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "shared_years_user_id_year_pk" PRIMARY KEY("user_id","year")
);
