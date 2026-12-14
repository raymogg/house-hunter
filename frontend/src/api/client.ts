import type {
  Apartment,
  ApartmentInput,
  ApartmentPatch,
  ImportResponse,
  Note,
  NoteInput,
  NotePatch,
} from '../types';

const API_BASE = '/api';

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body?.detail === 'string') {
        detail = body.detail;
      } else if (Array.isArray(body?.detail)) {
        detail = body.detail
          .map((e: { msg?: string; loc?: string[] }) =>
            e.loc ? `${e.loc.slice(1).join('.')}: ${e.msg}` : e.msg
          )
          .filter(Boolean)
          .join(', ');
      } else if (body?.message) {
        detail = body.message;
      }
    } catch {
      // ignore non-json error bodies
    }
    throw new ApiError(res.status, detail);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

export async function listApartments(): Promise<Apartment[]> {
  return request<Apartment[]>('/apartments');
}

export async function getApartment(id: number): Promise<Apartment> {
  return request<Apartment>(`/apartments/${id}`);
}

export async function createApartment(
  payload: ApartmentInput
): Promise<Apartment> {
  return request<Apartment>('/apartments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateApartment(
  id: number,
  payload: ApartmentPatch
): Promise<Apartment> {
  return request<Apartment>(`/apartments/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteApartment(id: number): Promise<void> {
  await request<void>(`/apartments/${id}`, {
    method: 'DELETE',
  });
}

export async function createNote(
  apartmentId: number,
  payload: NoteInput
): Promise<Note> {
  return request<Note>(`/apartments/${apartmentId}/notes`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateNote(
  noteId: number,
  payload: NotePatch
): Promise<Note> {
  return request<Note>(`/notes/${noteId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteNote(noteId: number): Promise<void> {
  await request<void>(`/notes/${noteId}`, {
    method: 'DELETE',
  });
}

export async function importRealestateUrl(url: string): Promise<ImportResponse> {
  return request<ImportResponse>('/import/realestate', {
    method: 'POST',
    body: JSON.stringify({ url }),
  });
}

export async function parseListingText(
  text: string,
  url?: string
): Promise<ImportResponse> {
  return request<ImportResponse>('/import/parse-text', {
    method: 'POST',
    body: JSON.stringify({ text, url: url || null }),
  });
}

export async function seedSamples(): Promise<Apartment[]> {
  const res = await request<Apartment[] | { apartments: Apartment[] }>(
    '/seed-samples',
    { method: 'POST' }
  );
  return Array.isArray(res) ? res : res.apartments ?? [];
}
