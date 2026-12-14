export const StaticRoutes = {
  HOME: '/',
  DISCOVERY: '/discovery',
  OFFICIAL: '/official',
  SETTINGS: '/settings',
  GO_TO_MOBILE: '/goToMobile',
  ERROR: '/error',
} as const;

// 錯誤頁 `/error?reason=...` 的原因代碼，決定顯示的文案；沒帶或不認得時顯示預設文案
export const ErrorPageReason = {
  // 已刪除會員（userCode 為空字串）
  DELETED_USER: 'deleted-user',
} as const;
export type ErrorPageReason =
  (typeof ErrorPageReason)[keyof typeof ErrorPageReason];
