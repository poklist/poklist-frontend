import { ListLock } from '@/api/query/lists';
import { CapacityLimitMode } from '@/enums/Lists/index.enum';

export type CapacityHint = 'full' | 'almostFull';

// 上鎖提示的名額狀態（docs/api/2026-11-21-integration-list.md §3）：
// - 只有密碼有名額；問答目前不限人數，不提示
// - 曾占額的讀者（hasUsedCapacity）額滿也能重新解鎖，不提示額滿
// - 額滿：isFull；即將額滿：剩 1～2 名
export const getCapacityHint = (lock: ListLock): CapacityHint | null => {
  const password = lock.password;
  if (!password || password.hasUsedCapacity) return null;
  const { limitMode, isFull, remainingCount } = password.capacity;
  if (limitMode !== CapacityLimitMode.LIMITED) return null;
  if (isFull) return 'full';
  if (remainingCount !== null && remainingCount >= 1 && remainingCount <= 2) {
    return 'almostFull';
  }
  return null;
};
