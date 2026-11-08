export function escapeDelimiters(text: string): string {
  if (!text) return '';
  return text
    .replace(/<sources>/g, '&lt;sources&gt;')
    .replace(/<\/sources>/g, '&lt;/sources&gt;')
    .replace(/<journal>/g, '&lt;journal&gt;')
    .replace(/<\/journal>/g, '&lt;/journal&gt;')
    .replace(/<history>/g, '&lt;history&gt;')
    .replace(/<\/history>/g, '&lt;/history&gt;');
}

export function estimateTokens(textOrChars: string | number): number {
  const chars = typeof textOrChars === 'number' ? textOrChars : textOrChars.length;
  return Math.ceil(chars / 4);
}
