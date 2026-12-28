import * as fs from 'node:fs';
import * as path from 'node:path';
import * as crypto from 'node:crypto';

// Universal SQLite Engine Selector:
// 1. Native node:sqlite on Node 22+ (only in pure Node.js environments, never in Electron)
// 2. sql-wasm (WebAssembly SQLite) bundled directly in dist/database/engine
// 3. sql-asm (Pure JavaScript asm.js SQLite) bundled as bulletproof universal fallback
let NativeDatabaseSync: any = null;

const isElectron = Boolean(
  (typeof process !== 'undefined' && process.versions && process.versions.electron) ||
  (typeof process !== 'undefined' && process.env && process.env.ELECTRON_RUN_AS_NODE)
);

if (!isElectron && typeof process !== 'undefined' && process.versions) {
  const major = parseInt((process.versions.node || '0').split('.')[0], 10);
  if (major >= 22) {
    try {
      // Dynamic require string concatenation prevents static bundler / AST interception
      const sqliteModuleName = 'node' + ':sqlite';
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const nodeSqlite = module.require ? module.require(sqliteModuleName) : require(sqliteModuleName);
      if (nodeSqlite && nodeSqlite.DatabaseSync) {
        NativeDatabaseSync = nodeSqlite.DatabaseSync;
      }
    } catch {
      // Fall through to embedded engine
    }
  }
}

class SqlJsAdapter {
  private db: any;
  private dbPath: string;
  private transactionDepth = 0;

  constructor(SQL: any, dbPath: string) {
    this.dbPath = dbPath;
    if (dbPath !== ':memory:' && fs.existsSync(dbPath)) {
      const buf = fs.readFileSync(dbPath);
      this.db = new SQL.Database(buf);
    } else {
      this.db = new SQL.Database();
    }
  }

  public resetTransactionDepth(): void {
    this.transactionDepth = 0;
  }

  public persist(): void {
    if (this.dbPath !== ':memory:' && this.transactionDepth === 0) {
      try {
        const data = this.db.export();
        fs.writeFileSync(this.dbPath, Buffer.from(data));
      } catch (err: any) {
        console.error('Failed to persist SQLite database:', err?.message || err);
      }
    }
  }

  public prepare(sql: string) {
    const self = this;
    const db = this.db;
    return {
      all(...params: any[]) {
        const stmt = db.prepare(sql);
        try {
          const cleanParams = params.map((p) => (p === undefined ? null : p));
          if (cleanParams.length > 0) stmt.bind(cleanParams);
          const rows: any[] = [];
          while (stmt.step()) {
            rows.push(stmt.getAsObject());
          }
          return rows;
        } finally {
          stmt.free();
        }
      },
      get(...params: any[]) {
        const stmt = db.prepare(sql);
        try {
          const cleanParams = params.map((p) => (p === undefined ? null : p));
          if (cleanParams.length > 0) stmt.bind(cleanParams);
          let row = null;
          if (stmt.step()) {
            row = stmt.getAsObject();
          }
          return row;
        } finally {
          stmt.free();
        }
      },
      run(...params: any[]) {
        const stmt = db.prepare(sql);
        try {
          const cleanParams = params.map((p) => (p === undefined ? null : p));
          if (cleanParams.length > 0) stmt.bind(cleanParams);
          stmt.step();
          const changes = db.getRowsModified();
          if (self.transactionDepth === 0) {
            self.persist();
          }
          return { changes, lastInsertRowid: 0 };
        } finally {
          stmt.free();
        }
      },
    };
  }

  public exec(sql: string) {
    const trimmed = sql.trim().toUpperCase();
    if (trimmed.startsWith('BEGIN')) {
      this.transactionDepth++;
      this.db.exec(sql);
      return;
    }
    if (trimmed.startsWith('COMMIT') || trimmed.startsWith('END TRANSACTION')) {
      this.db.exec(sql);
      this.transactionDepth = Math.max(0, this.transactionDepth - 1);
      if (this.transactionDepth === 0) {
        this.persist();
      }
      return;
    }
    if (trimmed.startsWith('ROLLBACK')) {
      try {
        this.db.exec(sql);
      } finally {
        this.transactionDepth = 0;
      }
      return;
    }

    this.db.exec(sql);
    if (this.transactionDepth === 0) {
      this.persist();
    }
  }

  public close() {
    if (this.transactionDepth === 0) {
      this.persist();
    }
    this.db.close();
  }
}

export class PosDatabase {
  private static instance: PosDatabase | null = null;
  private static sqlJsModule: any = null;
  public db: any;
  private dbPath: string;
  private inTransaction = false;

  constructor(dbPath: string = ':memory:') {
    this.dbPath = dbPath;
    if (dbPath !== ':memory:') {
      const dir = path.dirname(dbPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }

    if (NativeDatabaseSync) {
      this.db = new NativeDatabaseSync(this.dbPath);
    } else if (PosDatabase.sqlJsModule) {
      this.db = new SqlJsAdapter(PosDatabase.sqlJsModule, this.dbPath);
    } else {
      // Synchronous attempt: try loading bundled sql.js or asm.js
      try {
        const engineDir = path.join(__dirname, 'engine');
        const asmPath = path.join(engineDir, 'sql-asm.js');
        if (fs.existsSync(asmPath)) {
          // eslint-disable-next-line @typescript-eslint/no-var-requires
          const initAsm = require(asmPath);
          // sql-asm export is synchronous if not awaited in some builds, or returns a promise
          throw new Error('SQLite engine not initialized. Please call await PosDatabase.initializeEngine() at startup.');
        }
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const initSqlJs = require('sql.js');
        throw new Error('SQLite engine not initialized. Please call await PosDatabase.initializeEngine() at startup.');
      } catch (err: any) {
        throw new Error(`Fatal: SQLite engine unavailable (${err.message}).`);
      }
    }

    this.initSchema();
  }

  public static async initializeEngine(): Promise<void> {
    if (NativeDatabaseSync) return;
    if (PosDatabase.sqlJsModule) return;

    // Search paths for engine files (supports both unpacked dev and app.asar.unpacked prod)
    const resourcesPath = (process as any).resourcesPath || '';
    const possibleEngineDirs = [
      path.join(__dirname, 'engine'),
      path.join(__dirname, '..', 'database', 'engine'),
      ...(resourcesPath
        ? [path.join(resourcesPath, 'app.asar.unpacked', 'dist', 'database', 'engine')]
        : []),
      path.join(process.cwd(), 'dist', 'database', 'engine'),
      path.join(process.cwd(), 'src', 'database', 'engine'),
      path.join(process.cwd(), 'apps', 'pos-client', 'src', 'database', 'engine'),
      path.join(process.cwd(), 'apps', 'pos-client', 'dist', 'database', 'engine'),
    ];

    let foundEngineDir: string | null = null;
    for (const d of possibleEngineDirs) {
      if (fs.existsSync(d) && (fs.existsSync(path.join(d, 'sql-wasm.js')) || fs.existsSync(path.join(d, 'sql-asm.js')))) {
        foundEngineDir = d;
        break;
      }
    }

    // Strategy 1: Load bundled WebAssembly SQLite (sql-wasm.js + sql-wasm.wasm)
    if (foundEngineDir) {
      const wasmJsPath = path.join(foundEngineDir, 'sql-wasm.js');
      const wasmBinaryPath = path.join(foundEngineDir, 'sql-wasm.wasm');

      if (fs.existsSync(wasmJsPath)) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-var-requires
          const initWasm = require(wasmJsPath);
          PosDatabase.sqlJsModule = await initWasm({
            locateFile: (file: string) => {
              if (file === 'sql-wasm.wasm') return wasmBinaryPath;
              return path.join(foundEngineDir!, file);
            },
          });
          console.log('✅ [SQLite] Loaded bundled WebAssembly SQLite engine');
          return;
        } catch (err: any) {
          console.warn('⚠️ [SQLite] WebAssembly engine init failed, falling back to ASM.js:', err.message);
        }
      }

      // Strategy 2: Load bundled pure-JavaScript SQLite (sql-asm.js)
      const asmJsPath = path.join(foundEngineDir, 'sql-asm.js');
      if (fs.existsSync(asmJsPath)) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-var-requires
          const initAsm = require(asmJsPath);
          PosDatabase.sqlJsModule = await initAsm();
          console.log('✅ [SQLite] Loaded bundled pure-JS SQLite engine (sql-asm.js)');
          return;
        } catch (err: any) {
          console.warn('⚠️ [SQLite] Bundled ASM.js engine init failed:', err.message);
        }
      }
    }

    // Strategy 3: Standard npm module fallback
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const initSqlJs = require('sql.js');
      PosDatabase.sqlJsModule = await initSqlJs();
      console.log('✅ [SQLite] Loaded npm sql.js engine');
      return;
    } catch (err: any) {
      console.error('❌ [SQLite] All SQLite engines unavailable:', err.message);
      throw new Error(`Fatal: SQLite engine unavailable (${err.message})`);
    }
  }

  public static getInstance(dbPath?: string): PosDatabase {
    if (!PosDatabase.instance) {
      const defaultPath = dbPath || path.join(process.env.USERPROFILE || process.env.HOME || '.', '.quazlink', 'pos_local.db');
      PosDatabase.instance = new PosDatabase(defaultPath);
    }
    return PosDatabase.instance;
  }

  public static createInMemory(): PosDatabase {
    return new PosDatabase(':memory:');
  }

  public static resetInstance(): void {
    if (PosDatabase.instance) {
      try {
        PosDatabase.instance.db.close();
      } catch {
        // Ignore close errors
      }
      PosDatabase.instance = null;
    }
  }

  private initSchema(): void {
    const resourcesPath = (process as any).resourcesPath || '';
    const possibleSchemaPaths = [
      path.join(__dirname, 'schema.sql'),
      path.join(__dirname, '..', 'database', 'schema.sql'),
      ...(resourcesPath
        ? [path.join(resourcesPath, 'app.asar.unpacked', 'dist', 'database', 'schema.sql')]
        : []),
      path.join(process.cwd(), 'src', 'database', 'schema.sql'),
      path.join(process.cwd(), 'dist', 'database', 'schema.sql'),
      path.join(process.cwd(), 'apps', 'pos-client', 'src', 'database', 'schema.sql'),
      path.join(process.cwd(), 'apps', 'pos-client', 'dist', 'database', 'schema.sql'),
    ];

    let schemaSql: string | null = null;
    for (const p of possibleSchemaPaths) {
      if (fs.existsSync(p)) {
        schemaSql = fs.readFileSync(p, 'utf-8');
        break;
      }
    }

    if (schemaSql) {
      this.db.exec(schemaSql);
    }
    this.runMigrations();
  }

  private runMigrations(): void {
    try {
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS _migrations (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT UNIQUE NOT NULL,
          applied_at TEXT NOT NULL
        );
      `);
    } catch {
      // Schema may already exist
    }

    // Migration: add is_service & multi-unit wholesale/retail columns to existing products tables (zero data loss)
    try {
      const cols = this.queryAll<{ name: string }>('PRAGMA table_info(products)');
      if (cols.length > 0) {
        const colNames = new Set(cols.map((c) => c.name));
        const productMigrations: [string, string][] = [
          ['is_service', 'INTEGER NOT NULL DEFAULT 0'],
          ['enable_multi_unit', 'INTEGER NOT NULL DEFAULT 0'],
          ['carton_unit_mode', "TEXT NOT NULL DEFAULT 'dozen'"],
          ['carton_unit_count', 'REAL NOT NULL DEFAULT 1.0'],
          ['carton_total_pieces', 'REAL NOT NULL DEFAULT 12.0'],
          ['carton_buy_price', 'REAL NOT NULL DEFAULT 0.0'],
          ['carton_sell_price', 'REAL NOT NULL DEFAULT 0.0'],
          ['pack_name', "TEXT NOT NULL DEFAULT 'عبوة'"],
          ['pack_pieces', 'REAL NOT NULL DEFAULT 1.0'],
          ['packs_per_carton', 'REAL NOT NULL DEFAULT 12.0'],
          ['retail_markup_pct', 'REAL NOT NULL DEFAULT 10.0'],
          ['service_discount_type', "TEXT NOT NULL DEFAULT 'amount'"],
          ['service_discount_value', 'REAL NOT NULL DEFAULT 0.0'],
        ];
        for (const [col, def] of productMigrations) {
          if (!colNames.has(col)) {
            this.db.exec(`ALTER TABLE products ADD COLUMN ${col} ${def}`);
            console.log(`✅ [SQLite Migration] Added ${col} column to products table.`);
          }
        }
      }
    } catch (err: any) {
      console.warn('⚠️ [SQLite Migration] products columns check skipped:', err?.message || err);
    }

    // Migration: add unit_label & stock_factor to invoice_items (zero data loss)
    try {
      const itemCols = this.queryAll<{ name: string }>('PRAGMA table_info(invoice_items)');
      if (itemCols.length > 0) {
        const itemColNames = new Set(itemCols.map((c) => c.name));
        if (!itemColNames.has('unit_label')) {
          this.db.exec('ALTER TABLE invoice_items ADD COLUMN unit_label TEXT');
          console.log('✅ [SQLite Migration] Added unit_label column to invoice_items table.');
        }
        if (!itemColNames.has('stock_factor')) {
          this.db.exec('ALTER TABLE invoice_items ADD COLUMN stock_factor REAL NOT NULL DEFAULT 1.0');
          console.log('✅ [SQLite Migration] Added stock_factor column to invoice_items table.');
        }
      }
    } catch (err: any) {
      console.warn('⚠️ [SQLite Migration] invoice_items columns check skipped:', err?.message || err);
    }
  }

  public prepare(sql: string): any {
    return this.db.prepare(sql);
  }

  public exec(sql: string): void {
    this.db.exec(sql);
  }

  public queryAll<T = any>(sql: string, params: any[] = []): T[] {
    const stmt = this.db.prepare(sql);
    return stmt.all(...params) as T[];
  }

  public queryOne<T = any>(sql: string, params: any[] = []): T | null {
    const stmt = this.db.prepare(sql);
    const result = stmt.get(...params);
    return (result as T) || null;
  }

  public run(sql: string, params: any[] = []): { changes: number | bigint; lastInsertRowid: number | bigint } {
    const stmt = this.db.prepare(sql);
    return stmt.run(...params);
  }

  public transaction<T>(callback: () => T): T {
    if (this.inTransaction) {
      return callback();
    }

    this.inTransaction = true;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = callback();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // SQLite may have automatically aborted/rolled back upon constraint error
      }
      throw error;
    } finally {
      this.inTransaction = false;
      if (this.db && typeof this.db.resetTransactionDepth === 'function') {
        this.db.resetTransactionDepth();
      }
    }
  }

  public generateId(): string {
    return crypto.randomUUID();
  }

  public close(): void {
    this.db.close();
  }
}
