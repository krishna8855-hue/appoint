/**
 * Trims whitespace and strips ASCII control characters from plain text inputs.
 */
export function sanitizePlainText(input: string): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
}

export function sanitizeOptionalText(input: string | null | undefined): string | null {
  if (input === null || input === undefined) return null;
  const cleaned = sanitizePlainText(input);
  return cleaned.length > 0 ? cleaned : null;
}

export function slugify(input: string): string {
  const slug = sanitizePlainText(input)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "appointment";
}

export function normalizeUsername(input: string): string {
  return sanitizePlainText(input)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
}
