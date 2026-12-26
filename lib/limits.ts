// Every query becomes a search, a completion and an article, so the size of a
// request is the size of its bill. Shared by all the POST routes.

const MAX_ITEMS = 20;
const MAX_CHARS = 300;

export function isShortText(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= MAX_CHARS;
}

export function isShortList(v: unknown): v is string[] {
  return Array.isArray(v) && v.length <= MAX_ITEMS && v.every(isShortText);
}

export const LIMITS_HINT = `at most ${MAX_ITEMS} entries of ${MAX_CHARS} characters each`;
