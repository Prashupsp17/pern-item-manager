import type {FormDefinition} from '@/types/formDefinition';
/** Base URL for JSON API routes (e.g. /api/items). */
export function getApiBaseUrl(): string {
  const base =
    process.env.NEXT_PUBLIC_API_URL ??
    process.env.API_URL ??
    'http://localhost:5000/api';
  return base.replace(/\/$/, '');
}

/** Express server origin (health, non-/api paths). */
export function getBackendUrl(): string {
  const base = process.env.BACKEND_URL ?? 'http://localhost:5000';
  return base.replace(/\/$/, '');
}

export type HealthResponse = {
  status: string;
  database: string;
};

/** Server-side check that Next can reach your Express backend. */
export async function fetchBackendHealth(): Promise<HealthResponse> {
  const res = await fetch(`${getBackendUrl()}/health`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Health check failed (${res.status})`);
  }
  return res.json() as Promise<HealthResponse>;
}

export async function fetchFormBySlug(slug:string): Promise<FormDefinition>{
       const base = getApiBaseUrl();
       const url = `${base}/forms/${encodeURIComponent(slug)}`;
       const res = await fetch(url,{
        cache:'no-store',
        headers:{
          Accept:'application/json',
        }
       })

       if (res.status === 404) {
        const err = new Error(`Form not found: ${slug}`);
        (err as Error & { status: number }).status = 404;
        throw err;
       }
       if(!res.ok){
        throw new Error(`Failed to fetch form: ${res.statusText}`);
       }
       return res.json() as Promise<FormDefinition>;

}
