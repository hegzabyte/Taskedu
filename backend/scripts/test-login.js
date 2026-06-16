/**
 * Login fonksiyonunu test eder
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

async function testLogin() {
  const username = 'ogretmen1';
  const password = 'sifre123';

  console.log('Testing login for:', username);
  
  // Kullanıcıyı bul
  const result = await pool.query(
    'SELECT id, username, password_hash FROM teachers WHERE username = $1',
    [username]
  );

  if (result.rows.length === 0) {
    console.log('❌ Kullanıcı bulunamadı!');
    await pool.end();
    return;
  }

  const user = result.rows[0];
  console.log('✓ Kullanıcı bulundu:', { id: user.id, username: user.username });
  console.log('Hash:', user.password_hash.substring(0, 20) + '...');

  // Şifreyi kontrol et
  const isValid = await bcrypt.compare(password, user.password_hash);
  console.log('Şifre kontrolü:', isValid ? '✓ Doğru' : '❌ Yanlış');

  await pool.end();
}

testLogin().catch(console.error);
