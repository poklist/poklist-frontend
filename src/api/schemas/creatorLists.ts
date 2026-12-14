import {
  capacitySchema,
  createInfiniteResponseSchema,
  createResponseSchema,
} from '@/api/schemas/common';
import {
  ListLockMethod,
  ListType,
  LockConfigStatus,
} from '@/enums/Lists/index.enum';
import { ListLockSchema, LockQuestionSchema } from '@/types/common';
import z from 'zod';

// 新的 /creator/lists API（docs/api/2026-11-21-integration-list.md）。
// BE 把 null 視為省略、忽略未知欄位；前端仍用 strict，避免送出非預期的欄位。

const listParamsSchema = z.object({ listID: z.string() });

// §5 建立名單
const postRequestSchema = z
  .object({
    title: z.string().trim().min(1),
    description: z.string().optional(),
    coverImage: z.string().optional(),
    externalLink: z.string().optional(),
    categoryID: z.number().int().positive().optional(),
    type: z.nativeEnum(ListType).optional(),
    lock: ListLockSchema.optional(),
  })
  .strict();

// 系統產生的密碼與名額。GET 編輯設定與建立回應共用
const creatorPasswordSchema = z.object({
  id: z.string(),
  status: z.nativeEnum(LockConfigStatus),
  password: z.string(),
  capacity: capacitySchema,
});

// 建立／更新的回應（§5）。文件寫只回 lock.method 摘要，完整題目要用 GET 編輯設定取得。
// 2026-12-10 BE 實際回應：密碼上鎖的建立多回 password（同 GET 的 password）。
// 未確認：問答或未上鎖時 password 是省略還是 null、PATCH 是否也回傳，所以用 nullish
const postResponseSchema = createResponseSchema(
  z.object({
    id: z.string(),
    title: z.string(),
    description: z.string(),
    coverImage: z.string(),
    externalLink: z.string(),
    categoryID: z.number(),
    type: z.nativeEnum(ListType),
    lock: z.object({ method: z.nativeEnum(ListLockMethod) }),
    password: creatorPasswordSchema.nullish(),
  })
);

// §6 取得名單編輯設定；和 GET /lists/:id 的 DTO 不同，不共用解析
const getResponseSchema = createResponseSchema(
  z.object({
    listID: z.string(),
    title: z.string(),
    description: z.string(),
    coverImage: z.string(),
    externalLink: z.string(),
    categoryID: z.number(),
    type: z.nativeEnum(ListType),
    method: z.nativeEnum(ListLockMethod),
    password: creatorPasswordSchema.nullable(),
    question: z
      .object({
        id: z.string(),
        status: z.nativeEnum(LockConfigStatus),
        question: z.string(),
        createdAt: z.string(),
        capacity: capacitySchema,
      })
      .nullable(),
    answerSummary: z.object({
      totalCount: z.number().int().nonnegative(),
      unreadCount: z.number().int().nonnegative(),
    }),
  })
);

// §7 lock 有提供時 resetReadPermissions 必填；question 方法可省略 question 沿用原題
const resetReadPermissionsSchema = z.boolean();
const patchLockSchema = z.discriminatedUnion('method', [
  z
    .object({
      method: z.literal(ListLockMethod.NONE),
      resetReadPermissions: resetReadPermissionsSchema,
    })
    .strict(),
  z
    .object({
      method: z.literal(ListLockMethod.PASSWORD),
      resetReadPermissions: resetReadPermissionsSchema,
    })
    .strict(),
  z
    .object({
      method: z.literal(ListLockMethod.QUESTION),
      question: LockQuestionSchema.optional(),
      resetReadPermissions: resetReadPermissionsSchema,
    })
    .strict(),
]);

// §7 更新名單：省略的欄位沿用，空字串清空
const patchRequestSchema = z
  .object({
    title: z.string().trim().min(1).optional(),
    description: z.string().optional(),
    coverImage: z.string().optional(),
    externalLink: z.string().optional(),
    categoryID: z.number().int().positive().optional(),
    type: z.nativeEnum(ListType).optional(),
    lock: patchLockSchema.optional(),
  })
  .strict();

// §8 密碼名額增加 10 人；不傳 amount／newLimitCount
const increaseCapacityParamsSchema = listParamsSchema.extend({
  passwordID: z.string(),
});

const increaseCapacityRequestSchema = z
  .object({ expectedLimitCount: z.number().int().nonnegative() })
  .strict();

const increaseCapacityResponseSchema = createResponseSchema(
  z.object({
    listID: z.string(),
    passwordID: z.string(),
    capacity: capacitySchema,
  })
);

// 題目歷史與回答（docs/api/2026-11-21-integration-list.md §2、§6 題目／回答）。
// 時間為 RFC3339 UTC；列表依 createdAt DESC、id DESC 排序

const questionParamsSchema = listParamsSchema.extend({
  questionID: z.string(),
});

// offset 預設 0，limit 預設 20、範圍 1～100
const paginationQuerySchema = z.object({
  offset: z.number().int().nonnegative(),
  limit: z.number().int().min(1).max(100),
});

// 題目歷史：active 為目前題目，inactive 為被取代的舊題。answerCount 是回答筆數
const questionHistorySchema = z.object({
  id: z.string(),
  status: z.nativeEnum(LockConfigStatus),
  question: z.string(),
  answerCount: z.number().int().nonnegative(),
  createdAt: z.string(),
});

const getQuestionsResponseSchema = createInfiniteResponseSchema(
  questionHistorySchema.array()
);

// 回答者的公開欄位。會員查無資料時回答不消失：
// displayName 為「已刪除會員」、id 保留，userCode／profileImage 為空字串、isFollowing 為 false
const answerUserSchema = z.object({
  id: z.number().int().nonnegative(),
  displayName: z.string(),
  userCode: z.string(),
  profileImage: z.string(),
  isFollowing: z.boolean(),
});

const answerSchema = z.object({
  id: z.string(),
  answer: z.string(),
  user: answerUserSchema,
  createdAt: z.string(),
});

const getAnswersResponseSchema = createInfiniteResponseSchema(
  answerSchema.array()
);

// 標已讀不送 body；markedAt 是後端處理當下，作為該題所有分頁的已讀界線
const markAnswersReadResponseSchema = createResponseSchema(
  z.object({
    listID: z.string(),
    questionID: z.string(),
    markedAt: z.string(),
  })
);

export const creatorListsSchema = {
  listParams: listParamsSchema,
  postRequest: postRequestSchema,
  postResponse: postResponseSchema,
  getResponse: getResponseSchema,
  patchRequest: patchRequestSchema,
  // §7：建立與更新的成功 response 外形相同
  patchResponse: postResponseSchema,
  increaseCapacityParams: increaseCapacityParamsSchema,
  increaseCapacityRequest: increaseCapacityRequestSchema,
  increaseCapacityResponse: increaseCapacityResponseSchema,
  questionParams: questionParamsSchema,
  paginationQuery: paginationQuerySchema,
  getQuestionsResponse: getQuestionsResponseSchema,
  getAnswersResponse: getAnswersResponseSchema,
  markAnswersReadResponse: markAnswersReadResponseSchema,
};
