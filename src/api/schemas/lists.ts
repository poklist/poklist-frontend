import {
  capacitySchema,
  createInfiniteResponseSchema,
  createResponseSchema,
  userBriefSchema,
} from '@/api/schemas/common';
import { ideaPreviewSchema } from '@/api/schemas/ideas';
import { ListLockMethod } from '@/enums/Lists/index.enum';
import { ListBaseSchema, LockAnswerSchema } from '@/types/common';
import z from 'zod';

const getUserListsRequestSchema = z.object({
  userCode: z.string(),
  offset: z.number().int().nonnegative(),
  limit: z.number().int().nonnegative(),
});
export const listPreviewSchema = ListBaseSchema.extend({
  id: z.string(),
});

export const listAccessSchema = z.object({
  canViewContent: z.boolean(),
  isOwner: z.boolean(),
});

// 讀者端的上鎖資訊（docs/api/2026-11-21-integration-list.md §4）。
// 已可讀時 password／question 為 null；需解鎖時給 unlock 要用的 ID，不含密碼本身
export const listLockSchema = z.object({
  method: z.nativeEnum(ListLockMethod),
  password: z
    .object({
      id: z.string(),
      capacity: capacitySchema,
      hasUsedCapacity: z.boolean(),
    })
    .nullable(),
  question: z.object({ id: z.string(), question: z.string() }).nullable(),
});

// lock 只有 method（docs/api/2026-11-21-integration-list.md §8.1）。
// optional：較舊的 BE 版本沒有這個欄位，視為未知、不顯示上鎖標示
const getUserListsResponseSchema = createResponseSchema(
  listPreviewSchema
    .extend({ lock: listLockSchema.pick({ method: true }).optional() })
    .array()
);

const getRequestSchema = z.object({
  listID: z.string(),
  offset: z.number().int().nonnegative(),
  limit: z.number().int().nonnegative(),
});

const getResponseSchema = createInfiniteResponseSchema(
  listPreviewSchema.extend({
    likeCount: z.number().int().nonnegative(),
    isLiked: z.boolean(),
    // PostgreSQL 時間字串（如 '2026-07-03 06:07:14.651074 +0000 UTC'），不是 ISO 8601；用 lib/time 的 parsePostgresDate 解析
    createdAt: z.string(),
    updatedAt: z.string(),
    // 名單內的 idea 預覽不帶 externalLink（實際回應，2026-11-27）；完整欄位用 GET /ideas
    ideas: ideaPreviewSchema.partial({ externalLink: true }).array(),
    ideaTotalCount: z.number().int().nonnegative(),
    owner: userBriefSchema,
    // per-user 欄位：SSR hydration 會清成 undefined（AGENTS.md §13.1），讀取端要當成可能未知
    access: listAccessSchema,
    lock: listLockSchema,
  })
);

const getIdeasOrderRequestSchema = z.object({ listID: z.string() });

const getIdeasOrderResponseSchema = createResponseSchema(z.array(z.string()));

const postRequestSchema = ListBaseSchema;

const postResponseSchema = createResponseSchema(
  ListBaseSchema.omit({ coverImage: true }).extend({ id: z.string() })
);

const deleteRequestSchema = z.object({ listID: z.string() });

const deleteResponseSchema = createResponseSchema(z.unknown());

const putRequestSchema = ListBaseSchema.extend({ listID: z.string() });

const putResponseSchema = createResponseSchema(
  listPreviewSchema.extend({
    likeCount: z.number().int().nonnegative(),
    isLiked: z.boolean(),
    createdAt: z.string().min(0).max(0),
    updatedAt: z.string().min(0).max(0),
    ideas: z.null(),
    ideaTotalCount: z.number().min(0).max(0),
    owner: userBriefSchema.extend({
      id: z.number().min(0).max(0),
      displayName: z.string().min(0).max(0),
      userCode: z.string().min(0).max(0),
      profileImage: z.string().min(0).max(0),
    }),
  })
);

const postIdeasReorderRequestSchema = z.object({
  listID: z.string(),
  ideaOrder: z.string().array(),
});

const postIdeasReorderResponseSchema = createResponseSchema(
  z.object({ ideaOrder: z.string().array() })
);

// 讀者解鎖（docs/api/2026-11-21-integration-list.md §4）。
// ID 取自 GET /lists/:id 的 lock.password.id／lock.question.id。
// strict：混用密碼與問答欄位 BE 回 400，前端先擋。密碼原樣送出，不去空白
const unlockParamsSchema = z.object({ listID: z.string() });

const unlockRequestSchema = z.discriminatedUnion('method', [
  z
    .object({
      method: z.literal(ListLockMethod.PASSWORD),
      passwordID: z.string().min(1),
      password: z.string().min(1),
    })
    .strict(),
  z
    .object({
      method: z.literal(ListLockMethod.QUESTION),
      questionID: z.string().min(1),
      answer: LockAnswerSchema,
    })
    .strict(),
]);

// 成功後要重新 GET /lists/:id 取內容
const unlockResponseSchema = createResponseSchema(
  z.object({ listID: z.string(), access: listAccessSchema })
);

export const listsSchema = {
  getRequest: getRequestSchema,
  getResponse: getResponseSchema,
  getUserListsRequest: getUserListsRequestSchema,
  getUserListsResponse: getUserListsResponseSchema,
  getIdeasOrderRequest: getIdeasOrderRequestSchema,
  getIdeasOrderResponse: getIdeasOrderResponseSchema,
  postRequest: postRequestSchema,
  postResponse: postResponseSchema,
  deleteRequest: deleteRequestSchema,
  deleteResponse: deleteResponseSchema,
  putRequest: putRequestSchema,
  putResponse: putResponseSchema,
  postIdeasReorderRequest: postIdeasReorderRequestSchema,
  postIdeasReorderResponse: postIdeasReorderResponseSchema,
  unlockParams: unlockParamsSchema,
  unlockRequest: unlockRequestSchema,
  unlockResponse: unlockResponseSchema,
};
