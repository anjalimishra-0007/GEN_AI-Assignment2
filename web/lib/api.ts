import type { AskResponse, ChatMessage, CrawlResponse, StatusResponse } from "./types";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (typeof data?.detail === "string") {
        detail = data.detail;
      }
    } catch {
      // ignore non-JSON error bodies
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}

export async function fetchStatus(): Promise<StatusResponse> {
  const res = await fetch(`${API_BASE}/status`, { cache: "no-store" });
  return handleResponse<StatusResponse>(res);
}

export async function crawlWebsite(
  url: string,
  maxPages: number
): Promise<CrawlResponse> {
  const res = await fetch(`${API_BASE}/crawl`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url, max_pages: maxPages }),
  });
  return handleResponse<CrawlResponse>(res);
}

export async function askQuestion(
  question: string,
  history: ChatMessage[]
): Promise<AskResponse> {
  const res = await fetch(`${API_BASE}/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      question,
      history: history.slice(-6).map((m) => ({ role: m.role, text: m.text })),
    }),
  });
  return handleResponse<AskResponse>(res);
}

export async function resetIndex(): Promise<{ cleared: boolean }> {
  const res = await fetch(`${API_BASE}/reset`, { method: "POST" });
  return handleResponse<{ cleared: boolean }>(res);
}
