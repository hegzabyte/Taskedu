import React, { useState, useEffect } from 'react';
import { useNavigate, Navigate, Link } from 'react-router-dom';
import { useAuthContext } from '../context/AuthContext';
import { getSubjectsApi } from '../api/auth.api';
import type { Subject } from '../api/auth.api';
import type { UserRole } from '../types';

function getRedirectPath(role: UserRole | null): string {
  return role === 'student' ? '/student' : '/dashboard';
}

type RoleTab = 'teacher' | 'student';

const GRADES = ['9', '10', '11', '12'];
const COMMON_BRANCHES = ['A', 'B', 'C', 'D', 'E', 'F'];

const ERROR_MESSAGES: Record<string, string> = {
  DUPLICATE_USERNAME: 'Bu kullanıcı adı zaten kullanılıyor.',
  WEAK_PASSWORD: 'Şifre en az 8 karakter olmalıdır.',
  INVALID_REGISTRATION_CODE: 'Öğretmen kayıt kodu hatalı.',
  CLASS_NOT_FOUND: 'Sınıf/şube bilgisi geçersiz.',
};

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    const msg = err.message.toUpperCase();
    for (const code of Object.keys(ERROR_MESSAGES)) {
      if (msg.includes(code)) return ERROR_MESSAGES[code];
    }
    return err.message;
  }
  return 'Kayıt sırasında bir hata oluştu.';
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f5f5f5',
    padding: '2rem 1rem',
  },
  card: {
    backgroundColor: '#ffffff',
    padding: '2rem',
    borderRadius: '8px',
    boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
    width: '100%',
    maxWidth: '480px',
  },
  title: {
    margin: '0 0 1.5rem',
    fontSize: '1.5rem',
    fontWeight: 600,
    color: '#1a1a1a',
    textAlign: 'center',
  },
  tabRow: {
    display: 'flex',
    borderRadius: '6px',
    overflow: 'hidden',
    border: '1px solid #ddd',
    marginBottom: '1.5rem',
  },
  tab: {
    flex: 1,
    padding: '0.6rem',
    fontSize: '0.9rem',
    fontWeight: 500,
    border: 'none',
    cursor: 'pointer',
    backgroundColor: '#f5f5f5',
    color: '#555',
  },
  tabActive: {
    backgroundColor: '#2563eb',
    color: '#fff',
  },
  formGroup: { marginBottom: '1rem' },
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
  },
  row: { display: 'flex', gap: '0.75rem' },
  subjectList: {
    border: '1px solid #ccc',
    borderRadius: '4px',
    maxHeight: '120px',
    overflowY: 'auto',
    padding: '0.4rem 0',
  },
  subjectItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    padding: '0.3rem 0.75rem',
    fontSize: '0.9rem',
    cursor: 'pointer',
  },
  chipRow: { display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.5rem' },
  chip: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.3rem',
    backgroundColor: '#eff6ff',
    border: '1px solid #bfdbfe',
    borderRadius: '12px',
    padding: '0.2rem 0.6rem',
    fontSize: '0.8rem',
    color: '#1d4ed8',
  },
  hint: { fontSize: '0.78rem', color: '#888', marginTop: '0.25rem' },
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
    marginTop: '0.5rem',
  },
  buttonDisabled: { backgroundColor: '#93b4f0', cursor: 'not-allowed' },
  footer: { textAlign: 'center', marginTop: '1.25rem', fontSize: '0.875rem', color: '#555' },
  link: { color: '#2563eb', textDecoration: 'none' },
};

const RegisterPage: React.FC = () => {
  const { register, isAuthenticated, isLoading, role: authRole } = useAuthContext();
  const navigate = useNavigate();

  const [role, setRole] = useState<RoleTab>('teacher');
  const [error, setError] = useState<string | null>(null);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [password, setPassword] = useState('');

  const [registrationCode, setRegistrationCode] = useState('');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [customSubject, setCustomSubject] = useState('');
  const [subjectsLoading, setSubjectsLoading] = useState(false);

  const [selectedSections, setSelectedSections] = useState<string[]>([]);
  const [customSection, setCustomSection] = useState('');

  const [grade, setGrade] = useState('');
  const [branch, setBranch] = useState('');

  useEffect(() => {
    if (role === 'teacher') {
      setSubjectsLoading(true);
      getSubjectsApi()
        .then(setSubjects)
        .catch(() => setSubjects([]))
        .finally(() => setSubjectsLoading(false));
    }
  }, [role]);

  if (isAuthenticated) {
    return <Navigate to={getRedirectPath(authRole)} replace />;
  }

  const toggleSubject = (name: string) => {
    setSelectedSubjects((prev) =>
      prev.includes(name) ? prev.filter((s) => s !== name) : [...prev, name]
    );
  };

  const addCustomSubject = () => {
    const trimmed = customSubject.trim();
    if (trimmed && !selectedSubjects.includes(trimmed)) {
      setSelectedSubjects((prev) => [...prev, trimmed]);
    }
    setCustomSubject('');
  };

  const toggleSection = (section: string) => {
    setSelectedSections((prev) =>
      prev.includes(section) ? prev.filter((s) => s !== section) : [...prev, section]
    );
  };

  const addCustomSection = () => {
    const trimmed = customSection.trim();
    if (trimmed && !selectedSections.includes(trimmed)) {
      setSelectedSections((prev) => [...prev, trimmed]);
    }
    setCustomSection('');
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    try {
      let registeredUser;
      if (role === 'teacher') {
        if (selectedSubjects.length === 0) {
          setError('En az bir ders seçmelisiniz.');
          return;
        }
        if (selectedSections.length === 0) {
          setError('En az bir şube seçmelisiniz.');
          return;
        }
        registeredUser = await register(
          {
            firstName,
            lastName,
            password,
            subjects: selectedSubjects,
            sections: selectedSections,
            registrationCode: registrationCode || undefined,
          },
          'teacher'
        );
      } else {
        if (!grade || !branch.trim()) {
          setError('Sınıf ve şube seçmelisiniz.');
          return;
        }
        registeredUser = await register(
          { firstName, lastName, password, grade, branch: branch.trim().toUpperCase() },
          'student'
        );
      }
      navigate(getRedirectPath(registeredUser.role), { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const busy = isLoading || subjectsLoading;

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <h1 style={styles.title}>Kayıt Ol</h1>

        <div style={styles.tabRow} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={role === 'teacher'}
            style={{ ...styles.tab, ...(role === 'teacher' ? styles.tabActive : {}) }}
            onClick={() => { setRole('teacher'); setError(null); }}
          >
            Öğretmen
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={role === 'student'}
            style={{ ...styles.tab, ...(role === 'student' ? styles.tabActive : {}) }}
            onClick={() => { setRole('student'); setError(null); }}
          >
            Öğrenci
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div style={styles.row}>
            <div style={{ ...styles.formGroup, flex: 1 }}>
              <label htmlFor="firstName" style={styles.label}>Ad</label>
              <input
                id="firstName"
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                style={styles.input}
                required
                disabled={busy}
                autoComplete="given-name"
              />
            </div>
            <div style={{ ...styles.formGroup, flex: 1 }}>
              <label htmlFor="lastName" style={styles.label}>Soyad</label>
              <input
                id="lastName"
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                style={styles.input}
                required
                disabled={busy}
                autoComplete="family-name"
              />
            </div>
          </div>

          <div style={styles.formGroup}>
            <label htmlFor="password" style={styles.label}>Şifre</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={styles.input}
              required
              disabled={busy}
              autoComplete="new-password"
            />
            <p style={styles.hint}>En az 8 karakter. Giriş için kullanıcı adınız otomatik oluşur (örn. ad.soyad).</p>
          </div>

          {role === 'teacher' && (
            <>
              <div style={styles.formGroup}>
                <label style={styles.label}>Ders(ler)</label>
                {subjectsLoading ? (
                  <p style={styles.hint}>Dersler yükleniyor...</p>
                ) : (
                  <>
                    {subjects.length > 0 && (
                      <div style={styles.subjectList}>
                        {subjects.map((s) => (
                          <label key={s.id} style={styles.subjectItem}>
                            <input
                              type="checkbox"
                              checked={selectedSubjects.includes(s.name)}
                              onChange={() => toggleSubject(s.name)}
                              disabled={busy}
                            />
                            {s.name}
                          </label>
                        ))}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.5rem' }}>
                      <input
                        type="text"
                        placeholder="Yeni ders adı..."
                        value={customSubject}
                        onChange={(e) => setCustomSubject(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustomSubject(); } }}
                        style={{ ...styles.input, flex: 1, padding: '0.45rem 0.6rem', fontSize: '0.875rem' }}
                        disabled={busy}
                      />
                      <button type="button" onClick={addCustomSubject} disabled={busy || !customSubject.trim()}
                        style={{ padding: '0.45rem 0.85rem', fontSize: '0.875rem', border: '1px solid #2563eb', borderRadius: '4px', backgroundColor: '#fff', color: '#2563eb', cursor: 'pointer' }}>
                        Ekle
                      </button>
                    </div>
                    {selectedSubjects.length > 0 && (
                      <div style={styles.chipRow}>
                        {selectedSubjects.map((name) => (
                          <span key={name} style={styles.chip}>
                            {name}
                            <button type="button" onClick={() => toggleSubject(name)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280' }}>×</button>
                          </span>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Şube(ler)</label>
                <p style={styles.hint}>Öğrettiğiniz sınıf/şubeleri seçin (örn. 11/D)</p>
                <div style={styles.chipRow}>
                  {GRADES.flatMap((g) =>
                    COMMON_BRANCHES.map((b) => {
                      const section = `${g}/${b}`;
                      const selected = selectedSections.includes(section);
                      return (
                        <button
                          key={section}
                          type="button"
                          onClick={() => toggleSection(section)}
                          style={{
                            padding: '0.3rem 0.65rem',
                            borderRadius: '12px',
                            border: selected ? '1px solid #2563eb' : '1px solid #ccc',
                            backgroundColor: selected ? '#eff6ff' : '#fff',
                            color: selected ? '#1d4ed8' : '#555',
                            fontSize: '0.8rem',
                            cursor: 'pointer',
                          }}
                        >
                          {section}
                        </button>
                      );
                    })
                  )}
                </div>
                <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.5rem' }}>
                  <input
                    type="text"
                    placeholder="Özel şube: 11/D"
                    value={customSection}
                    onChange={(e) => setCustomSection(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustomSection(); } }}
                    style={{ ...styles.input, flex: 1, padding: '0.45rem 0.6rem', fontSize: '0.875rem' }}
                    disabled={busy}
                  />
                  <button type="button" onClick={addCustomSection} disabled={busy || !customSection.trim()}
                    style={{ padding: '0.45rem 0.85rem', fontSize: '0.875rem', border: '1px solid #2563eb', borderRadius: '4px', backgroundColor: '#fff', color: '#2563eb', cursor: 'pointer' }}>
                    Ekle
                  </button>
                </div>
                {selectedSections.length > 0 && (
                  <div style={styles.chipRow}>
                    {selectedSections.map((s) => (
                      <span key={s} style={styles.chip}>
                        {s}
                        <button type="button" onClick={() => toggleSection(s)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280' }}>×</button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div style={styles.formGroup}>
                <label htmlFor="registrationCode" style={styles.label}>Öğretmen Kayıt Kodu (varsa)</label>
                <input
                  id="registrationCode"
                  type="password"
                  value={registrationCode}
                  onChange={(e) => setRegistrationCode(e.target.value)}
                  style={styles.input}
                  disabled={busy}
                  autoComplete="off"
                />
              </div>
            </>
          )}

          {role === 'student' && (
            <div style={styles.formGroup}>
              <label style={styles.label}>Sınıf ve Şube</label>
              <div style={styles.row}>
                <select
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  style={{ ...styles.input, flex: 1 }}
                  required
                  disabled={busy}
                >
                  <option value="">Sınıf</option>
                  {GRADES.map((g) => (
                    <option key={g} value={g}>{g}. Sınıf</option>
                  ))}
                </select>
                <select
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  style={{ ...styles.input, flex: 1 }}
                  required
                  disabled={busy}
                >
                  <option value="">Şube</option>
                  {COMMON_BRANCHES.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </div>
              {grade && branch && (
                <p style={styles.hint}>Kayıt olacağınız şube: <strong>{grade}/{branch}</strong></p>
              )}
            </div>
          )}

          {error && <div style={styles.errorBox} role="alert">{error}</div>}

          <button type="submit" disabled={busy} style={{ ...styles.button, ...(busy ? styles.buttonDisabled : {}) }}>
            {isLoading ? 'Kaydediliyor...' : 'Kayıt Ol'}
          </button>
        </form>

        <p style={styles.footer}>
          Zaten hesabınız var mı? <Link to="/login" style={styles.link}>Giriş Yap</Link>
        </p>
      </div>
    </div>
  );
};

export default RegisterPage;
