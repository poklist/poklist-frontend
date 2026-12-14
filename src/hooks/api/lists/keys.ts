import {
  GetIdeasOrderRequest,
  GetListsRequest,
  GetUserListsRequest,
} from '@/api/query/lists';

const listsKeys = {
  all: ['lists'],
  list: (listID: GetListsRequest['listID']) => [
    ...listsKeys.all,
    'list',
    listID,
  ],
  userLists: (userCode: GetUserListsRequest['userCode']) => [
    ...listsKeys.all,
    'userLists',
    userCode,
  ],
  userInfiniteLists: (userCode: GetUserListsRequest['userCode']) => [
    ...listsKeys.all,
    'userInfiniteLists',
    userCode,
  ],
  ideasOrder: (listID: GetIdeasOrderRequest['listID']) => [
    ...listsKeys.all,
    'ideasOrder',
    listID,
  ],
  infiniteIdeas: (listID: GetListsRequest['listID']) => [
    ...listsKeys.all,
    'infiniteIdeas',
    listID,
  ],
  // GET /creator/lists/:listId 的編輯設定
  editSettings: (listID: GetListsRequest['listID']) => [
    ...listsKeys.all,
    'editSettings',
    listID,
  ],
  // GET /creator/lists/:listId/questions：該名單所有題目頁的共同前綴
  lockQuestions: (listID: GetListsRequest['listID']) => [
    ...listsKeys.all,
    'lockQuestions',
    listID,
  ],
  // 單一題目頁（回覆列表 feed 用 fetchQuery 取）
  lockQuestionsPage: (listID: GetListsRequest['listID'], offset: number) => [
    ...listsKeys.lockQuestions(listID),
    offset,
  ],
  // 回覆列表 feed：題目與每題回答攤平後的無限捲（useReplyFeed）
  replyFeed: (listID: GetListsRequest['listID']) => [
    ...listsKeys.all,
    'replyFeed',
    listID,
  ],
};

export default listsKeys;
