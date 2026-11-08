const DELIMITER_PATTERN = /<\/?(?:sources|journal|history|memory)>/gi;

export function escapeDelimiters(text: string): string {
  if (!text) return '';
  return text.replace(DELIMITER_PATTERN, (match) =>
    match.replace('<', '&lt;').replace('>', '&gt;'),
  );
}

export function estimateTokens(textOrChars: string | number): number {
  const chars = typeof textOrChars === 'number' ? textOrChars : textOrChars.length;
  return Math.ceil(chars / 4);
}
