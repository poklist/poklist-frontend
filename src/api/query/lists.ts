import { listsContract } from '@/api/contracts';
import { axiosFetcher } from '@/api/fetcher';
import { listAccessSchema, listLockSchema, listsSchema } from '@/api/schemas';
import { initContract } from '@ts-rest/core';
import { initQueryClient } from '@ts-rest/react-query';
import z from 'zod';

const listsApi = initContract().router({
  get: listsContract.getListsContract,
  getUserLists: listsContract.getUserListsContract,
  getIdeasOrder: listsContract.getIdeasOrderContract,
  post: listsContract.postListsContract,
  delete: listsContract.deleteListsContract,
  put: listsContract.putListsContract,
  postIdeasReorder: listsContract.postIdeasReorderContract,
  unlock: listsContract.postUnlockContract,
});

export type GetListsRequest = z.input<typeof listsSchema.getRequest>;

export type GetListsResponse = z.infer<typeof listsSchema.getResponse>;

export type GetUserListsRequest = z.input<
  typeof listsSchema.getUserListsRequest
>;

export type GetUserListsResponse = z.infer<
  typeof listsSchema.getUserListsResponse
>;

export type GetIdeasOrderRequest = z.input<
  typeof listsSchema.getIdeasOrderRequest
>;

export type GetIdeasOrderResponse = z.infer<
  typeof listsSchema.getIdeasOrderResponse
>;

export type PostListsRequest = z.input<typeof listsSchema.postRequest>;

export type PostListsResponse = z.infer<typeof listsSchema.postResponse>;

export type DeleteListsRequest = z.input<typeof listsSchema.deleteRequest>;

export type PutListsRequest = z.input<typeof listsSchema.putRequest>;

export type PutListsResponse = z.infer<typeof listsSchema.putResponse>;

export type PostIdeasReorderRequest = z.input<
  typeof listsSchema.postIdeasReorderRequest
>;

export type PostIdeasReorderResponse = z.infer<
  typeof listsSchema.postIdeasReorderResponse
>;

export type ListAccess = z.infer<typeof listAccessSchema>;

export type ListLock = z.infer<typeof listLockSchema>;

export type PostUnlockRequest = z.input<typeof listsSchema.unlockRequest>;

export type PostUnlockResponse = z.infer<typeof listsSchema.unlockResponse>;

export const listsQuery = initQueryClient(listsApi, {
  baseUrl: '',
  api: axiosFetcher,
});
