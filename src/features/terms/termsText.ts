/** Títulos de cláusula del texto plano de Core: líneas cortas en mayúsculas ("1. OBJETO", "TÉRMINOS Y …"). */
export function isTermsHeading(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.length > 0
    && trimmed.length <= 90
    && /\p{Lu}/u.test(trimmed)
    && trimmed === trimmed.toLocaleUpperCase("es");
}

/** El texto de Core en líneas, aceptando saltos Windows o Unix. */
export function termsLines(text: string): string[] {
  return text.split(/\r?\n/);
}
