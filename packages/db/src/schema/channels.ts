import { pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { servers } from "./servers";

export const channelTypeEnum = pgEnum("channel_type", ["text", "voice", "video"]);

export const channels = pgTable("channels", {
  id: uuid("id").defaultRandom().primaryKey(),
  serverId: uuid("server_id")
    .notNull()
    .references(() => servers.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  type: channelTypeEnum("type").default("text").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
