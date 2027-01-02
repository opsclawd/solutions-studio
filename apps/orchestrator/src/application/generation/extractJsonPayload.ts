export type ExtractJsonPayloadResult =
  | { readonly ok: true; readonly value: unknown; readonly jsonText: string }
  | { readonly ok: false; readonly error: string };

function tryParseJson(
  candidate: string
): { ok: true; value: unknown } | { ok: false; error: string } {
  try {
    const value: unknown = JSON.parse(candidate);
    return { ok: true, value };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err)
    };
  }
}

function stripFencedCodeBlock(trimmed: string): string {
  const fullFenceMatch = trimmed.match(/^```(?:json)?\s*\r?\n?([\s\S]*?)\r?\n?```$/i);
  if (fullFenceMatch && fullFenceMatch[1] !== undefined) {
    return fullFenceMatch[1].trim();
  }

  const embeddedFenceMatch = trimmed.match(/```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```/i);
  if (embeddedFenceMatch && embeddedFenceMatch[1] !== undefined) {
    return embeddedFenceMatch[1].trim();
  }

  return trimmed;
}

function extractOutermostSpan(
  text: string,
  openChar: '{' | '[',
  closeChar: '}' | ']'
): string | undefined {
  const firstIdx = text.indexOf(openChar);
  const lastIdx = text.lastIndexOf(closeChar);
  if (firstIdx !== -1 && lastIdx > firstIdx) {
    return text.slice(firstIdx, lastIdx + 1);
  }
  return undefined;
}

/**
 * Extracts and parses a JSON payload from raw LLM text, handling markdown
 * code fences and prose-wrapped JSON objects or arrays.
 */
export function extractJsonPayload(rawText: string): ExtractJsonPayloadResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: false, error: 'Output is not valid JSON: response was empty' };
  }

  const unfenced = stripFencedCodeBlock(trimmed);
  const direct = tryParseJson(unfenced);
  if (direct.ok) {
    return { ok: true, value: direct.value, jsonText: unfenced };
  }

  const objectIdx = unfenced.indexOf('{');
  const arrayIdx = unfenced.indexOf('[');
  const candidates: string[] = [];

  if (objectIdx !== -1 && (arrayIdx === -1 || objectIdx < arrayIdx)) {
    const objSpan = extractOutermostSpan(unfenced, '{', '}');
    if (objSpan) candidates.push(objSpan);
    const arrSpan = extractOutermostSpan(unfenced, '[', ']');
    if (arrSpan) candidates.push(arrSpan);
  } else {
    const arrSpan = extractOutermostSpan(unfenced, '[', ']');
    if (arrSpan) candidates.push(arrSpan);
    const objSpan = extractOutermostSpan(unfenced, '{', '}');
    if (objSpan) candidates.push(objSpan);
  }

  for (const candidate of candidates) {
    if (candidate === unfenced) continue;
    const parsed = tryParseJson(candidate);
    if (parsed.ok) {
      return { ok: true, value: parsed.value, jsonText: candidate };
    }
  }

  return {
    ok: false,
    error: `Output is not valid JSON: ${direct.error}`
  };
}
