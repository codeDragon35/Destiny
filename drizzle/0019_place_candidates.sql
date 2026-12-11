CREATE TYPE "public"."candidate_status" AS ENUM('pending', 'promoted', 'rejected');--> statement-breakpoint
CREATE TABLE "place_candidates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"country_id" uuid,
	"trip_id" uuid,
	"name" text NOT NULL,
	"note" text,
	"collectible_hint" text,
	"location" geometry(point),
	"image_path" text,
	"status" "candidate_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "place_candidates" ADD CONSTRAINT "place_candidates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "place_candidates" ADD CONSTRAINT "place_candidates_country_id_countries_id_fk" FOREIGN KEY ("country_id") REFERENCES "public"."countries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "place_candidates" ADD CONSTRAINT "place_candidates_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "place_candidates_location_idx" ON "place_candidates" USING gist ("location");--> statement-breakpoint
CREATE INDEX "place_candidates_status_idx" ON "place_candidates" USING btree ("status");