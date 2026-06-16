/**
 * Öğretmen hesabını siler ve yeniden oluşturur
 */
const bcrypt = require('bcrypt');
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

// .env dosyasını manuel oku
const envPath = path.join(__dirname, '..', '.env');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf-8');
  envContent.split('\n').forEach((line) => {
    const [key, ...rest] = line.split('=');
    if (key && key.trim() && !key.startsWith('#')) {
      process.env[key.trim()] = rest.join('=').trim();
    }
  });
}

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || 'ogretmen_dosya_yonetimi',
  user: process.env.DB_USER || 'postgres',
  password: String(process.env.DB_PASSWORD || ''),
});

async function resetTeacher() {
  const username = 'ogretmen1';
  const password = 'sifre123';
  const fullName = 'Örnek Öğretmen';

  // Önce sil
  await pool.query('DELETE FROM teachers WHERE username = $1', [username]);
  console.log(`✓ Eski öğretmen silindi: ${username}`);

  // Şifreyi hashle
  const hash = await bcrypt.hash(password, 12);

  // Yeniden oluştur
  const result = await pool.query(
    'INSERT INTO teachers (username, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id',
    [username, hash, fullName]
  );

  console.log(`✓ Yeni öğretmen oluşturuldu: ${username} / ${password}`);
  console.log(`✓ ID: ${result.rows[0].id}`);
  
  await pool.end();
}

resetTeacher().catch(console.error);
