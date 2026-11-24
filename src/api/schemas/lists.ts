import {
  capacitySchema,
  createInfiniteResponseSchema,
  createResponseSchema,
  userBriefSchema,
} from '@/api/schemas/common';
import { ideaPreviewSchema } from '@/api/schemas/ideas';
import { ListLockMethod } from '@/enums/Lists/index.enum';
import { ListBaseSchema } from '@/types/common';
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

const getUserListsResponseSchema = createResponseSchema(
  listPreviewSchema.array()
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
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
    ideas: ideaPreviewSchema.array(),
    ideaTotalCount: z.number().int().nonnegative(),
    owner: userBriefSchema,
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
};
