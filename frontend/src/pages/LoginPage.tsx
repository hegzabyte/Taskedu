import React, { useState } from 'react';
import { useNavigate, Navigate, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import type { UserRole } from '../types';

function getRedirectPath(role: UserRole | null): string {
  return role === 'student' ? '/student' : '/dashboard';
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f5f5f5',
  },
  card: {
    backgroundColor: '#ffffff',
    padding: '2rem',
    borderRadius: '8px',
    boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
    width: '100%',
    maxWidth: '380px',
  },
  title: {
    margin: '0 0 1.5rem',
    fontSize: '1.5rem',
    fontWeight: 600,
    color: '#1a1a1a',
    textAlign: 'center',
  },
  formGroup: {
    marginBottom: '1rem',
  },
  label: {
    display: 'block',
    marginBottom: '0.4rem',
    fontSize: '0.875rem',
    fontWeight: 500,
    color: '#333',
  },
  input: {
    width: '100%',
    padding: '0.6rem 0.75rem',
    fontSize: '1rem',
    border: '1px solid #ccc',
    borderRadius: '4px',
    boxSizing: 'border-box',
    outline: 'none',
    transition: 'border-color 0.15s',
  },
  errorBox: {
    backgroundColor: '#fff0f0',
    border: '1px solid #f5c0c0',
    borderRadius: '4px',
    padding: '0.6rem 0.75rem',
    marginBottom: '1rem',
    color: '#c0392b',
    fontSize: '0.875rem',
  },
  button: {
    width: '100%',
    padding: '0.7rem',
    fontSize: '1rem',
    fontWeight: 500,
    color: '#fff',
    backgroundColor: '#2563eb',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    transition: 'background-color 0.15s',
    marginTop: '0.5rem',
  },
  buttonDisabled: {
    backgroundColor: '#93b4f0',
    cursor: 'not-allowed',
  },
};

const LoginPage: React.FC = () => {
  const { login, isAuthenticated, isLoading, error, role } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  // Zaten giriş yapmışsa rolüne göre yönlendir
  if (isAuthenticated) {
    return <Navigate to={getRedirectPath(role)} replace />;
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    try {
      const loggedInUser = await login(username, password);
      navigate(getRedirectPath(loggedInUser.role), { replace: true });
    } catch {
      // Hata useAuth'tan error state'ine yazılır, burada ek işlem gerekmez
    }
  };

  const buttonStyle: React.CSSProperties = {
    ...styles.button,
    ...(isLoading ? styles.buttonDisabled : {}),
  };

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <h1 style={styles.title}>Giriş Yap</h1>
        <form onSubmit={handleSubmit} noValidate>
          <div style={styles.formGroup}>
            <label htmlFor="username" style={styles.label}>
              Ad Soyad veya Kullanıcı Adı
            </label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              style={styles.input}
              autoComplete="username"
              placeholder="Kullanıcı adınızı girin"
              required
              disabled={isLoading}
            />
          </div>
          <div style={styles.formGroup}>
            <label htmlFor="password" style={styles.label}>
              Şifre
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={styles.input}
              autoComplete="current-password"
              required
              disabled={isLoading}
            />
          </div>
          {error && (
            <div style={styles.errorBox} role="alert">
              Kullanıcı adı veya şifre hatalı
            </div>
          )}
          <button type="submit" disabled={isLoading} style={buttonStyle}>
            {isLoading ? 'Giriş yapılıyor...' : 'Giriş Yap'}
          </button>
        </form>
        <p style={{ textAlign: 'center', marginTop: '1.25rem', fontSize: '0.875rem', color: '#555' }}>
          Hesabınız yok mu?{' '}
          <Link to="/register" style={{ color: '#2563eb', textDecoration: 'none' }}>
            Kayıt Olun
          </Link>
        </p>
      </div>
    </div>
  );
};

export default LoginPage;
