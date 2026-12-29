-- Templates the user saved with their own text, style and timing, to reuse in other video projects.
-- `settings` is a graphic from shared/template-presets.ts, without its place on a timeline.
CREATE TABLE "video_template_presets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" varchar(60) NOT NULL,
  "settings" jsonb NOT NULL,
  "created_by_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamptz DEFAULT now() NOT NULL
);
