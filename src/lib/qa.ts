/**
 * Product questions and answers. Answers are kept in the product metafield `custom.qa`
 * (JSON list) and only published ones are shown. A shopper's question goes to the App
 * Manager server, which checks and rate-limits it; the team answers it in the App Manager.
 */
export type QA = { q: string; a: string; by: string };

export function parseQA(raw: string | null | undefined): QA[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x) => x && typeof x.q === 'string' && typeof x.a === 'string' && x.a.trim()).map((x) => ({ q: x.q, a: x.a, by: typeof x.by === 'string' ? x.by : 'MaxSmile' })) : [];
  } catch { return []; }
}

/** A question must be 10 to 300 characters with no links or phone numbers. */
export function checkQuestion(q: string): string | null {
  const t = q.trim();
  if (t.length < 10) return 'Please write a little more so we can answer it.';
  if (t.length > 300) return 'Please keep your question under 300 characters.';
  if (/https?:\/\/|www\.|\b\d{10}\b/i.test(t)) return 'Please leave out links and phone numbers.';
  return null;
}
