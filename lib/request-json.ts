import { ApiError } from "@/lib/api-errors";
export async function boundedJson(req: Request, limit = 65536): Promise<unknown> {
  const reader = req.body?.getReader();
  if (!reader) throw new ApiError("Request body is required");
  const decoder = new TextDecoder(); let length = 0, text = "";
  try {
    while (true) {
      const chunk = await reader.read(); if (chunk.done) break;
      length += chunk.value.byteLength;
      if (length > limit) { await reader.cancel(); throw new ApiError("Request is too large", 413); }
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
    try { return JSON.parse(text); } catch { throw new ApiError("Invalid JSON request"); }
  } finally { reader.releaseLock(); }
}
