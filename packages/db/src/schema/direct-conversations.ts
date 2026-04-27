import { pgTable, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { users } from "./users";

export const directConversations = pgTable(
  "direct_conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userOneId: uuid("user_one_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    userTwoId: uuid("user_two_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => {
    return {
      uniqueConversationPair: unique("direct_conversations_user_one_id_user_two_id_unique").on(
        table.userOneId,
        table.userTwoId,
      ),
    };
  },
);
