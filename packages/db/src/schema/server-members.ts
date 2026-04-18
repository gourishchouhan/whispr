import { pgEnum, pgTable, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { servers } from "./servers";
import { users } from "./users";

export const serverRoleEnum = pgEnum("server_role", ["owner", "admin", "member"]);

export const serverMembers = pgTable(
  "server_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    serverId: uuid("server_id")
      .notNull()
      .references(() => servers.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: serverRoleEnum("role").default("member").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => {
    return {
      uniqueServerMember: unique("server_members_server_id_user_id_unique").on(
        table.serverId,
        table.userId,
      ),
    };
  },
);
