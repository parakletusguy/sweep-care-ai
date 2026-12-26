export async function readBoundedText(request: Request, limit: number): Promise<
  { text: string } | { error: "too_large" | "invalid_body" }
> {
  const length = request.headers.get("content-length");
  if (length !== null) {
    if (!/^\d+$/.test(length)) return { error: "invalid_body" };
    if (Number(length) > limit) return { error: "too_large" };
  }

  const reader = request.body?.getReader();
  if (!reader) return { error: "invalid_body" };
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let content = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) return { error: "too_large" };
      content += decoder.decode(value, { stream: true });
    }
    return { text: content + decoder.decode() };
  } catch {
    return { error: "invalid_body" };
  } finally {
    // Release both complete and rejected request streams.
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
