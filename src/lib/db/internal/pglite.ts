import { PGlite } from "@electric-sql/pglite";

import { PG_OID, parseDate, parseInt8, parseNumeric, type Driver, type Queryable } from "./driver";

export interface PgliteOptions {
  /** Directory for a persistent database, or undefined for in-memory. */
  dataDir?: string;
  /** A gzipped data-dir dump to start from (tests restore a migrated, seeded snapshot). */
  loadDataDir?: Blob | File;
}

export async function createPgliteDriver(options: PgliteOptions = {}): Promise<PgliteDriver> {
  const db = await PGlite.create({
    dataDir: options.dataDir,
    loadDataDir: options.loadDataDir,
    parsers: {
      [PG_OID.int8]: parseInt8,
      [PG_OID.numeric]: parseNumeric,
      [PG_OID.date]: parseDate,
    },
  });
  return new PgliteDriver(db);
}

export class PgliteDriver implements Driver {
  readonly name = "pglite" as const;
  constructor(readonly db: PGlite) {}

  async transaction<T>(fn: (q: Queryable) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) =>
      fn({
        async query(text, params) {
          const result = await tx.query(text, params ? [...params] : []);
          return result.rows as never;
        },
      }),
    );
  }

  async exec(sql: string): Promise<void> {
    await this.db.exec(sql);
  }

  /** Gzipped dump of the whole database (used to snapshot a seeded test database). */
  async dump(): Promise<Blob> {
    return this.db.dumpDataDir("gzip");
  }

  async close(): Promise<void> {
    await this.db.close();
  }
}
