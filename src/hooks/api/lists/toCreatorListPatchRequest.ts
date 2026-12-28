import {
  GetCreatorListResponse,
  PatchCreatorListRequest,
} from '@/api/query/creatorLists';
import { ListLockMethod } from '@/enums/Lists/index.enum';
import { ListFormSchema, ListLockSchema } from '@/types/common';
import z from 'zod';

type ListLock = z.infer<typeof ListLockSchema>;
type CreatorListSettings = GetCreatorListResponse['content'];

// GET 編輯設定（§6）→ form 的 lock。method 以 content.method 為準，題目只在 question 方法時帶
export const toListFormLock = (
  settings: Pick<CreatorListSettings, 'method' | 'question'>
): ListLock =>
  settings.method === ListLockMethod.QUESTION
    ? {
        method: ListLockMethod.QUESTION,
        question: settings.question?.question ?? '',
      }
    : { method: settings.method };

// 名單是否上過鎖（§6）：從未上鎖的名單 method 是 none，password、question 都是 null
export const hasLockHistory = (settings: CreatorListSettings): boolean =>
  settings.method !== ListLockMethod.NONE ||
  settings.password !== null ||
  settings.question !== null;

// 編輯名單存檔後，是否要顯示 ListCreatedDrawer 提示密碼：
// 由未上鎖改成上鎖，或改成密碼上鎖（不論原本是未上鎖還是問題上鎖）時才顯示
export const shouldShowListCreatedDrawer = (
  previousMethod: ListLockMethod | undefined,
  newMethod: ListLockMethod
): boolean =>
  (previousMethod === ListLockMethod.NONE &&
    newMethod !== ListLockMethod.NONE) ||
  (previousMethod !== ListLockMethod.PASSWORD &&
    newMethod === ListLockMethod.PASSWORD);

const questionOf = (lock: ListLock) =>
  lock.method === ListLockMethod.QUESTION ? lock.question.trim() : undefined;

// 表單值 → PATCH /creator/lists/:listId 的 body（§7）。基本欄位全送；
// coverImage 為 null、categoryID 為 0 時不送＝沿用。
// lock 在方法改變、題目改變，或選了重置資格時送，送時附 resetReadPermissions。
// question 只在題目改變時放；沒變就省略，BE 會沿用原題
export const toCreatorListPatchRequest = (
  values: z.infer<typeof ListFormSchema>,
  original: CreatorListSettings
): PatchCreatorListRequest => {
  const { resetReadPermissions } = values;
  const originalLock = toListFormLock(original);
  const question = questionOf(values.lock);
  const isQuestionChanged = question !== questionOf(originalLock);
  const isLockSent =
    values.lock.method !== originalLock.method ||
    isQuestionChanged ||
    resetReadPermissions;

  return {
    title: values.title.trim(),
    description: values.description,
    coverImage: values.coverImage ?? undefined,
    externalLink: values.externalLink,
    categoryID: values.categoryID > 0 ? values.categoryID : undefined,
    type: values.type,
    lock: !isLockSent
      ? undefined
      : question !== undefined && isQuestionChanged
        ? { method: ListLockMethod.QUESTION, question, resetReadPermissions }
        : { method: values.lock.method, resetReadPermissions },
  };
};
