/**
 * Başlangıç derslerini subjects tablosuna ekler.
 * Kullanım: node backend/scripts/seed-subjects.js
 *
 * Zaten var olan dersler atlanır (INSERT OR IGNORE mantığı).
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const DEFAULT_SUBJECTS = [
  'Matematik',
  'Türkçe',
  'Fizik',
  'Kimya',
  'Biyoloji',
  'Tarih',
  'Coğrafya',
  'İngilizce',
  'Almanca',
  'Beden Eğitimi',
  'Müzik',
  'Görsel Sanatlar',
  'Bilişim Teknolojileri',
  'Atölye',
  'Felsefe',
  'Din Kültürü',
];

async function seed() {
  const client = await pool.connect();
  try {
    let added = 0;
    let skipped = 0;

    for (const name of DEFAULT_SUBJECTS) {
      const result = await client.query(
        `INSERT INTO subjects (name)
         VALUES ($1)
         ON CONFLICT (name) DO NOTHING
         RETURNING id`,
        [name]
      );
      if (result.rowCount > 0) {
        console.log(`  ✓ Eklendi: ${name}`);
        added++;
      } else {
        console.log(`  – Zaten var: ${name}`);
        skipped++;
      }
    }

    console.log(`\nTamamlandı: ${added} eklendi, ${skipped} atlandı.`);
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((err) => {
  console.error('Seed hatası:', err.message);
  process.exit(1);
});
