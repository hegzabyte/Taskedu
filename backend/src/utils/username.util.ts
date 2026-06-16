/**
 * Kullanıcı adı üretimi ve giriş tanımlayıcısı yardımcıları
 */

export function buildUsernameFromName(firstName: string, lastName: string): string {
  const base = `${firstName}.${lastName}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9.]/g, '')
    .replace(/\.+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  return base || 'user';
}

/** "Yusuf Durgun" veya "yusuf.durgun" girdisinden ad/soyad parçalarını çıkarır */
export function parseNameParts(input: string): { first: string; last: string } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (trimmed.includes(' ')) {
    const parts = trimmed.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return { first: parts[0], last: parts.slice(1).join(' ') };
    }
  }

  if (trimmed.includes('.')) {
    const parts = trimmed.split('.').filter(Boolean);
    if (parts.length >= 2) {
      return { first: parts[0], last: parts.slice(1).join('.') };
    }
  }

  return null;
}

export function normalizeLoginIdentifier(input: string): string {
  return input.trim().toLowerCase();
}
