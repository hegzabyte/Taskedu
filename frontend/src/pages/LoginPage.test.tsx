import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import LoginPage from './LoginPage';

// Mock useAuth so we can render LoginPage in isolation
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    login: vi.fn(),
    isAuthenticated: false,
    isLoading: false,
    error: null,
    role: null,
  }),
}));

function renderLoginPage() {
  return render(
    <BrowserRouter>
      <LoginPage />
    </BrowserRouter>
  );
}

describe('LoginPage — username input', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('başlangıç state: username input boş string ile başlar', () => {
    renderLoginPage();

    const usernameInput = screen.getByLabelText(/Ad Soyad veya Kullanıcı Adı/i) as HTMLInputElement;
    // Requirement 8.1 & 8.3: initial value is ""
    expect(usernameInput.value).toBe('');
  });

  it('placeholder genel bir ipucu metni içerir', () => {
    renderLoginPage();

    const usernameInput = screen.getByLabelText(/Ad Soyad veya Kullanıcı Adı/i) as HTMLInputElement;
    // Requirement 8.2: placeholder contains "Kullanıcı adınızı girin"
    expect(usernameInput.placeholder).toBe('Kullanıcı adınızı girin');
  });

  it('placeholder gerçek bir kişi adı içermez', () => {
    renderLoginPage();

    const usernameInput = screen.getByLabelText(/Ad Soyad veya Kullanıcı Adı/i) as HTMLInputElement;
    const placeholder = usernameInput.placeholder.toLowerCase();

    // Requirement 8.2: no real person's name (e.g. "yusuf durgun", "yusuf.durgun")
    expect(placeholder).not.toContain('yusuf');
    expect(placeholder).not.toContain('durgun');
  });
});
