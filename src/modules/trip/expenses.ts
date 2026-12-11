import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import type { ExpenseInput } from "./expense-rules";

export type Expense = {
  id: string;
  dayNumber: number | null;
  category: string;
  amount: number;
  note: string | null;
  createdAt: string;
};

export async function listExpenses(tripId: string): Promise<Expense[]> {
  const rows = await db.execute<Expense>(sql`
    SELECT id, day_number AS "dayNumber", category, amount, note, created_at AS "createdAt"
    FROM expenses
    WHERE trip_id = ${tripId}
    ORDER BY created_at DESC
  `);
  return [...rows];
}

export async function addExpense(tripId: string, userId: string | null, input: ExpenseInput) {
  await db.execute(sql`
    INSERT INTO expenses (trip_id, user_id, day_number, category, amount, note)
    VALUES (${tripId}, ${userId}, ${input.dayNumber}, ${input.category}, ${input.amount}, ${input.note})
  `);
}

/** Scoped to the trip, so an id from another trip cannot be deleted through this one. */
export async function deleteExpense(tripId: string, id: string) {
  await db.execute(sql`DELETE FROM expenses WHERE id = ${id}::uuid AND trip_id = ${tripId}`);
}
