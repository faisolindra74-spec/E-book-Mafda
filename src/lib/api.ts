// API client with in-memory Bearer token (never persisted in localStorage or sessionStorage)

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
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
  };
  const token = options.tokenOverride ?? inMemoryToken;
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`/api${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || 'Respons server tidak valid.' };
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

  const headers: Record<string, string> = {};
  if (inMemoryToken) {
    headers['Authorization'] = `Bearer ${inMemoryToken}`;
  }

  const res = await fetch('/api/uploads', {
    method: 'POST',
    headers,
    body: formData,
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Gagal mengunggah berkas.');
  }
  return data;
}
