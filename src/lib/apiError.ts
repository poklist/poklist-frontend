import z from 'zod';

// ts-rest 的 mutation error：非 2xx 為 { status, body }（fetcher 轉換）；斷線／取消為 Error，沒有 status
const errorResultSchema = z.object({
  status: z.number(),
  body: z.unknown(),
});

// creator／unlock API 的錯誤 body（docs/api/2026-11-21-integration-list.md §8）
const errorBodySchema = z.object({
  error: z.object({ code: z.string() }),
});

// 取得 HTTP status；斷線、逾時、取消時回 undefined
export const getErrorStatus = (error: unknown): number | undefined => {
  const result = errorResultSchema.safeParse(error);
  return result.success ? result.data.status : undefined;
};

// 取得 body 的 error.code；舊格式或沒有 body 時回 undefined
export const getErrorCode = (error: unknown): string | undefined => {
  const result = errorResultSchema.safeParse(error);
  if (!result.success) return undefined;
  const body = errorBodySchema.safeParse(result.data.body);
  return body.success ? body.data.error.code : undefined;
};
