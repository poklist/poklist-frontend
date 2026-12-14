import { creatorListsSchema } from '@/api/schemas';
import { AppRoute, ContractNoBody } from '@ts-rest/core';

const postCreatorListsContract = {
  method: 'POST',
  path: '/creator/lists',
  body: creatorListsSchema.postRequest,
  responses: { 200: creatorListsSchema.postResponse },
  summary: 'create LIST with lock settings (new API)',
} satisfies AppRoute;

const getCreatorListContract = {
  method: 'GET',
  path: '/creator/lists/:listID',
  pathParams: creatorListsSchema.listParams,
  responses: { 200: creatorListsSchema.getResponse },
  summary: 'edit settings of LIST, including lock and password (new API)',
} satisfies AppRoute;

const patchCreatorListContract = {
  method: 'PATCH',
  path: '/creator/lists/:listID',
  pathParams: creatorListsSchema.listParams,
  body: creatorListsSchema.patchRequest,
  responses: { 200: creatorListsSchema.patchResponse },
  summary: 'edit LIST with lock settings (new API)',
} satisfies AppRoute;

const postIncreaseCapacityContract = {
  method: 'POST',
  path: '/creator/lists/:listID/passwords/:passwordID/increase-capacity',
  pathParams: creatorListsSchema.increaseCapacityParams,
  body: creatorListsSchema.increaseCapacityRequest,
  responses: { 200: creatorListsSchema.increaseCapacityResponse },
  summary: 'increase password capacity of LIST by 10 (new API)',
} satisfies AppRoute;

const getQuestionsContract = {
  method: 'GET',
  path: '/creator/lists/:listID/questions',
  pathParams: creatorListsSchema.listParams,
  query: creatorListsSchema.paginationQuery,
  responses: { 200: creatorListsSchema.getQuestionsResponse },
  summary: 'question history of LIST (new API)',
} satisfies AppRoute;

const getAnswersContract = {
  method: 'GET',
  path: '/creator/lists/:listID/questions/:questionID/answers',
  pathParams: creatorListsSchema.questionParams,
  query: creatorListsSchema.paginationQuery,
  responses: { 200: creatorListsSchema.getAnswersResponse },
  summary: 'answers of a question; GET does not mark them read (new API)',
} satisfies AppRoute;

// BE 要求不送 body
const postMarkAnswersReadContract = {
  method: 'POST',
  path: '/creator/lists/:listID/questions/:questionID/answers/read',
  pathParams: creatorListsSchema.questionParams,
  body: ContractNoBody,
  responses: { 200: creatorListsSchema.markAnswersReadResponse },
  summary: 'mark all answers of a question as read (new API)',
} satisfies AppRoute;

export const creatorListsContract = {
  postCreatorListsContract,
  getCreatorListContract,
  patchCreatorListContract,
  postIncreaseCapacityContract,
  getQuestionsContract,
  getAnswersContract,
  postMarkAnswersReadContract,
} satisfies Record<string, AppRoute>;
