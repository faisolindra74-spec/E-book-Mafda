// API client with HttpOnly cookie credentials + optional in-memory Bearer token
// Tokens are never persisted in localStorage or sessionStorage.

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

function normalizeNonJsonError(status: number, text: string): string {
  const trimmed = text.trim();
  if (!trimmed || trimmed.startsWith('<!') || trimmed.startsWith('<html') || trimmed.includes('NOT_FOUND')) {
    if (status === 404) {
      return 'Endpoint layanan tidak ditemukan (404). Pastikan server backend aktif.';
    }
    if (status === 401) {
      return 'Sesi telah berakhir. Silakan masuk kembali.';
    }
    if (status === 403) {
      return 'Anda tidak memiliki hak akses untuk tindakan ini.';
    }
    return `Terjadi gangguan pada server (${status}). Silakan coba lagi.`;
  }
  return trimmed.slice(0, 240);
}

export async function apiRequest<T = any>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    tokenOverride?: string;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  const token = options.tokenOverride ?? inMemoryToken;
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`/api${path}`, {
    method: options.method || 'GET',
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: normalizeNonJsonError(res.status, text) };
  }

  if (!res.ok) {
    throw new Error(data?.error || `Permintaan gagal (${res.status})`);
  }
  return data as T;
}

export async function uploadFileToServer(file: File): Promise<{
  filename: string;
  originalName: string;
  size: number;
  url: string;
}> {
  const formData = new FormData();
  formData.append('file', file);

  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (inMemoryToken) {
    headers['Authorization'] = `Bearer ${inMemoryToken}`;
  }

  const res = await fetch('/api/uploads', {
    method: 'POST',
    headers,
    credentials: 'include',
    body: formData,
  });

  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: normalizeNonJsonError(res.status, text) };
  }

  if (!res.ok) {
    throw new Error(data?.error || 'Gagal mengunggah berkas.');
  }
  return data;
}
