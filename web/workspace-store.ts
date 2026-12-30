import type { Pool } from "pg";
import type { Choices } from "./workspace";

export async function workspaceStore(pool: Pool) {
  await pool.query(
    "CREATE TABLE IF NOT EXISTS account_workspaces (account TEXT PRIMARY KEY, choices JSONB NOT NULL)",
  );
  return {
    async read(account: string): Promise<Choices | undefined> {
      const { rows } = await pool.query(
        "SELECT choices FROM account_workspaces WHERE account=$1",
        [account],
      );
      return rows[0]?.choices;
    },
    async write(account: string, choices: Choices, onlyIfMissing = false) {
      await pool.query(
        "INSERT INTO account_workspaces(account,choices) VALUES ($1,$2) ON CONFLICT (account) DO " +
          (onlyIfMissing ? "NOTHING" : "UPDATE SET choices=excluded.choices"),
        [account, JSON.stringify(choices)],
      );
    },
  };
}
