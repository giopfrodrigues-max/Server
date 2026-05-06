import { pgTable, serial, text, timestamp, integer, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { sessionsTable } from "./sessions";

export const mapsTable = pgTable("maps", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id").notNull().unique().references(() => sessionsTable.id, { onDelete: "cascade" }),
  imageUrl: text("image_url"),
  pins: jsonb("pins").notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertMapSchema = createInsertSchema(mapsTable).omit({ id: true, updatedAt: true });
export type InsertMap = z.infer<typeof insertMapSchema>;
export type MapRecord = typeof mapsTable.$inferSelect;
