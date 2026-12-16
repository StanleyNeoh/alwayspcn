import type { SavedItem } from "./saved";
import type { Pool } from "pg";

export async function accountDocuments(pool: Pool) {
  await pool.query(
    "CREATE TABLE IF NOT EXISTS account_documents (account TEXT NOT NULL, key TEXT NOT NULL, value JSONB NOT NULL, PRIMARY KEY(account,key))",
  );
  return {
    async listSaved(account: string): Promise<SavedItem[]> {
      const { rows } = await pool.query(
        "SELECT value FROM account_documents WHERE account=$1 AND key LIKE $2 ORDER BY value->>'name'",
        [account, "saved:%"],
      );
      return rows.map((row) => row.value);
    },
    async read(account: string, key: string): Promise<unknown> {
      const { rows } = await pool.query(
        "SELECT value FROM account_documents WHERE account=$1 AND key=$2",
        [account, key],
      );
      return rows[0]?.value;
    },
    async write(
      account: string,
      key: string,
      value: object,
      onlyIfMissing = false,
    ) {
      await pool.query(
        "INSERT INTO account_documents(account,key,value) VALUES ($1,$2,$3) ON CONFLICT (account,key) DO " +
          (onlyIfMissing ? "NOTHING" : "UPDATE SET value=excluded.value"),
        [account, key, JSON.stringify(value)],
      );
    },
  };
}
