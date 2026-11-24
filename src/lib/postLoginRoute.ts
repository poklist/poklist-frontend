import { PendingUnlockList } from '@/stores/useCommonStore';

export type PostLoginRoute = 'discovery' | 'completeProfile' | 'stay';

// 登入成功後要去哪裡：
// - 不是從上鎖名單來的 → discovery（原本的行為）
// - 從上鎖名單來的新用戶 → 先完成個人檔案
// - 從上鎖名單來的舊用戶 → 留在名單，由名單頁開解鎖頁
export const resolvePostLoginRoute = (
  pendingUnlockList: PendingUnlockList | null,
  isNewUser: boolean
): PostLoginRoute => {
  if (!pendingUnlockList) return 'discovery';
  return isNewUser ? 'completeProfile' : 'stay';
};
