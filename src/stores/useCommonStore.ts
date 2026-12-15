import { create } from 'zustand';

import { IErrorDrawerMessage } from '@/components/ErrorDrawer';
import { ListLockMethod } from '@/enums/Lists/index.enum';

// 未登入讀者在上鎖名單按「解鎖」後，登入完要回來解鎖的名單。
// isCompletingProfile：新用戶要先到 /user/edit 完成個人檔案，完成前名單頁不開解鎖頁。
// 不持久化：在 /user/edit 重新整理會遺失，之後照一般流程導回個人頁。
export interface PendingUnlockList {
  listOwnerUserCode: string;
  listID: string;
  isCompletingProfile: boolean;
}

// 剛上鎖的名單（建立時上鎖，或編輯時由未上鎖改成上鎖），帶到名單頁顯示一次成功 drawer，取用後就清掉。
// 含明碼密碼：不持久化，也不要放進網址或 localStorage。
export interface CreatedLockedList {
  listID: string;
  method: ListLockMethod;
  // 只有密碼上鎖才有
  password: string | null;
  // 由編輯頁上鎖；文案是「更新成功」而不是「建立成功」
  isEdited?: boolean;
}

export type CommonStoreState = {
  isLoading: boolean;
  setIsLoading: (isLoading: boolean) => void;

  errorDrawerMessage: IErrorDrawerMessage;
  setErrorDrawerMessage: (errorMessage: IErrorDrawerMessage) => void;

  isLoginDrawerOpen: boolean;
  setIsLoginDrawerOpen: (isOpen: boolean) => void;

  pendingUnlockList: PendingUnlockList | null;
  setPendingUnlockList: (pendingUnlockList: PendingUnlockList | null) => void;

  createdLockedList: CreatedLockedList | null;
  setCreatedLockedList: (createdLockedList: CreatedLockedList | null) => void;
};

const useCommonStore = create<CommonStoreState>((set) => ({
  isLoading: false,
  setIsLoading: (isLoading) => set({ isLoading }),

  errorDrawerMessage: { title: '', content: '' },
  setErrorDrawerMessage: (errorMessage) => {
    set({ errorDrawerMessage: errorMessage });
  },

  isLoginDrawerOpen: false,
  setIsLoginDrawerOpen: (isOpen) => set({ isLoginDrawerOpen: isOpen }),

  pendingUnlockList: null,
  setPendingUnlockList: (pendingUnlockList) => set({ pendingUnlockList }),

  createdLockedList: null,
  setCreatedLockedList: (createdLockedList) => set({ createdLockedList }),
}));

export default useCommonStore;
