/**
 * PostgreSQL bağlantı katmanı
 * pg Pool kullanarak bağlantı havuzu yönetimi
 */

import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import * as fs from 'fs';
import * as path from 'path';

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || 'ogretmen_dosya_yonetimi',
  user: process.env.DB_USER || 'postgres',
  password: String(process.env.DB_PASSWORD || ''),
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle client', err);
  process.exit(-1);
});

/**
 * Parametreli sorgu çalıştırır
 */
export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  const start = Date.now();
  const res = await pool.query<T>(text, params);
  const duration = Date.now() - start;
  if (process.env.NODE_ENV !== 'test') {
    console.log('executed query', { text, duration, rows: res.rowCount });
  }
  return res;
}

/**
 * Transaction için client döndürür
 */
export async function getClient(): Promise<PoolClient> {
  const client = await pool.connect();
  return client;
}

/**
 * Transaction ile çalışmak için yardımcı fonksiyon
 */
export async function withTransaction<T>(
  callback: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Migration dosyalarının bulunduğu dizini döndürür (dev + prod uyumlu)
 */
function getMigrationsDir(): string {
  const candidates = [
    path.join(__dirname, 'migrations'),
    path.join(process.cwd(), 'src', 'db', 'migrations'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return candidates[0];
}

/**
 * Migration dosyalarını sırayla çalıştırır (schema_migrations ile takip edilir)
 */
export async function runMigrations(): Promise<void> {
  const migrationsDir = getMigrationsDir();

  if (!fs.existsSync(migrationsDir)) {
    console.log('Migration dizini bulunamadı, atlanıyor.');
    return;
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const appliedResult = await pool.query<{ filename: string }>(
    'SELECT filename FROM schema_migrations'
  );
  const appliedSet = new Set(appliedResult.rows.map((r) => r.filename));

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  // Mevcut veritabanı: eski migration'lar uygulanmış ama kayıt yok
  if (appliedSet.size === 0) {
    const existingDb = await pool.query<{ exists: boolean }>(
      `SELECT to_regclass('public.users') IS NOT NULL AS exists`
    );
    if (existingDb.rows[0]?.exists) {
      for (const file of files) {
        if (file === '014_section_subject_hierarchy.sql') continue;
        await pool.query(
          'INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT DO NOTHING',
          [file]
        );
        appliedSet.add(file);
      }
      console.log('Mevcut veritabanı algılandı; eski migration kayıtları işaretlendi.');
    }
  }

  for (const file of files) {
    if (appliedSet.has(file)) continue;

    const filePath = path.join(migrationsDir, file);
    const sql = fs.readFileSync(filePath, 'utf-8');
    console.log(`Migration çalıştırılıyor: ${file}`);
    await pool.query(sql);
    await pool.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
    console.log(`Migration tamamlandı: ${file}`);
  }
}

/**
 * Bağlantı havuzunu kapatır
 */
export async function closePool(): Promise<void> {
  await pool.end();
}

export { pool };
