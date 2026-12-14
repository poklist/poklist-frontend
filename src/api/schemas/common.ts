import { CapacityLimitMode } from '@/enums/Lists/index.enum';
import z from 'zod';

// 名額欄位（docs/api/2026-11-21-integration-list.md §3）；一般 GET 與 creator API 共用
export const capacitySchema = z.object({
  limitMode: z.nativeEnum(CapacityLimitMode),
  limitCount: z.number().int().nonnegative(),
  usedCount: z.number().int().nonnegative(),
  remainingCount: z.number().int().nonnegative().nullable(),
  isFull: z.boolean(),
});

export const userBriefSchema = z.object({
  id: z.number().int().nonnegative(),
  displayName: z.string(),
  userCode: z.string(),
  // 實際回應是 data URL（data:image/png;base64,...）或空字串，不是純 base64
  profileImage: z.string(),
});

export const socialLinkSchema = z.object({
  displayName: z.string(),
  id: z.number().nonnegative().int(),
  profileImage: z.string().optional(),
  userCode: z.string(),
  isFollowing: z.boolean(),
});

export const createResponseSchema = <T extends z.ZodTypeAny>(
  contentSchema: T
) =>
  z.object({
    code: z.string().regex(/^\d+$/),
    message: z.string(),
    content: contentSchema,
    offset: z.number().optional(),
    limit: z.number().optional(),
    totalElements: z.number().optional(),
    error: z.unknown().nullish(),
  });

export const createInfiniteResponseSchema = <T extends z.ZodTypeAny>(
  contentSchema: T
) =>
  z.object({
    code: z.string().regex(/^\d+$/),
    message: z.string(),
    content: contentSchema,
    offset: z.number(),
    limit: z.number(),
    totalElements: z.number(),
  });
