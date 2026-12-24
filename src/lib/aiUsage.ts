/** One line per model call in the server logs: token counts only, never recipe or user content. */
export function logUsage(
  call: string,
  data: { model?: string; stop_reason?: string; usage?: { input_tokens?: number; output_tokens?: number } },
) {
  const u = data?.usage;
  if (!u) return;
  console.info(`[ai] ${call} model=${data.model} in=${u.input_tokens} out=${u.output_tokens} stop=${data.stop_reason}`);
}
