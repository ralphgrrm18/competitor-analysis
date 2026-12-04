// Thin wrapper around the scraper backend (Render). Handles the cold-start case
// where Render serves an HTML page instead of JSON.
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const base = process.env.NEXT_PUBLIC_SCRAPER_API_URL;
  if (!base) throw new Error("Scraper URL not configured");

  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const text = await res.text();
  let data: T & { error?: string };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Backend is starting up — wait 30 seconds and try again.");
  }
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}
