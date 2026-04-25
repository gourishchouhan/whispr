ALTER TABLE "servers" ADD COLUMN "invite_code" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "servers" ADD CONSTRAINT "servers_invite_code_unique" UNIQUE("invite_code");