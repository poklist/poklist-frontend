'use client';

import ListCard from '@/app/[userCode]/list/[id]/_components/ListCard';
import ListCardSkeleton from '@/app/[userCode]/list/[id]/_components/ListCard/ListCardSkeleton';
import LockedHintDrawer from '@/app/[userCode]/list/[id]/_components/LockedHintDrawer';
import UnlockListFakePage from '@/app/[userCode]/list/[id]/_components/UnlockFakePage';
import { Tile20Background } from '@/app/user/_components/TileBackground';
import { useDrawer } from '@/components/Drawer/useDrawer';
import { useFakePage } from '@/components/FakePage/useFakePage';
import FloatingButtonFooter from '@/components/Footer/FloatingButtonFooter';
import BackToUserHeader from '@/components/Header/BackToUserHeader';
import { DrawerIds } from '@/constants/Drawer';
import { ListLockMethod } from '@/enums/Lists/index.enum';
import { useGetListInfiniteIdeas } from '@/hooks/api/lists/useGetListInfiniteIdeas';
import { useGetUserInfo } from '@/hooks/api/users/useGetUserInfo';
import { useLikeAction } from '@/hooks/mutations/optimistic/likeUnlike/useLikeAction';
import { useAuthRequired } from '@/hooks/useAuthRequired';
import useStrictNavigationAdapter from '@/hooks/useStrictNavigateNext';
import { useUserRouteContext } from '@/hooks/useUserRouteContext';
import useAuthStore from '@/stores/useAuthStore';
import useCommonStore from '@/stores/useCommonStore';
import useFollowingStore from '@/stores/useFollowingStore';
import useLikeStore from '@/stores/useLikeStore';
import useUserStore from '@/stores/useUserStore';
import { notFound } from 'next/navigation';
import { useEffect } from 'react';

interface ViewListPageClientProps {
  listID: string;
}

const ViewListPageClient: React.FC<ViewListPageClientProps> = ({
  listID,
}: ViewListPageClientProps) => {
  const { userCode: listOwnerUserCode } = useUserRouteContext();

  const { isLoggedIn } = useAuthStore();
  const { me } = useUserStore();
  const navigateTo = useStrictNavigationAdapter();

  // 用 context 的 openDrawer（useCallback，參考穩定）
  const { openDrawer } = useDrawer();
  const { isOpen: isFakePageOpen, openFakePage } = useFakePage();
  const { isLoginDrawerOpen, pendingUnlockList, setPendingUnlockList } =
    useCommonStore();

  const { getIsLiked, setIsLiked, hasLikeState, setConfirmedIsLiked } =
    useLikeStore();
  const { setIsFollowing, hasFollowingState, setConfirmedIsFollowing } =
    useFollowingStore();
  const { handleAuthRequired } = useAuthRequired();

  const isLiked = listID ? getIsLiked(listID) : undefined;

  const { data: listOwner, isError: isListOwnerError } = useGetUserInfo({
    userCode: listOwnerUserCode,
  });

  const {
    data: list,
    isLoading: isListLoading,
    isError: isListError,
    refetch: refetchList,
  } = useGetListInfiniteIdeas({
    listID,
    // ideas 已由 IdeaList 的 useGetInfiniteIdeasUnderList 負責（§13.2 雙軌）；
    // 此處只要 list meta。limit 不可設 0 —— 後端視為未指定並回傳整批 ideas。
    limit: 1,
  });

  const listInfo = list?.pages[0]?.listInfo;
  const listOwnerOfData = listInfo?.owner;

  useEffect(() => {
    if (isListOwnerError) {
      navigateTo.home();
    }
  }, [isListOwnerError]);

  const { like, unlike } = useLikeAction({
    listID,
    shouldAllow: () => isLoggedIn,
    onNotAllowed: handleAuthRequired,
  });

  useEffect(() => {
    if (!listID || !listInfo) return;
    if (listInfo.isLiked === undefined) return;
    if (!isLoggedIn) return;

    const likeState = listInfo.isLiked;
    if (!hasLikeState(listID)) setIsLiked(listID, likeState);
    setConfirmedIsLiked(listID, likeState);
  }, [listInfo, listID]);

  useEffect(() => {
    if (
      !(listOwnerUserCode && listOwner) ||
      !isLoggedIn ||
      listOwner.isFollowing === undefined
    ) {
      return;
    }
    const followingState = listOwner.isFollowing;
    const hasExistingState = hasFollowingState(listOwnerUserCode);

    if (!hasExistingState) {
      setIsFollowing(listOwnerUserCode, followingState);
    }
    setConfirmedIsFollowing(listOwnerUserCode, followingState);
  }, [
    listOwner,
    listOwnerUserCode,
    // setIsFollowing,
    // hasFollowingState,
    // setConfirmedIsFollowing,
  ]);

  // 上鎖且還不能看內容：沒開 LoginDrawer、沒開解鎖頁時一律顯示 LockedHintDrawer，
  // 所以關掉 LoginDrawer 或解鎖頁後會重新出現
  const isLockedForMe =
    !!listInfo &&
    listInfo.lock.method !== ListLockMethod.NONE &&
    !listInfo.access.canViewContent;
  const isUnlockPageOpen = isFakePageOpen('unlockList');
  // 其他名單留下的狀態不影響這一頁
  const pendingHere =
    pendingUnlockList?.listID === listID ? pendingUnlockList : null;

  useEffect(() => {
    if (!isLockedForMe) return;
    if (pendingHere) {
      // 登入完回來解鎖：舊用戶登入後、新用戶完成個人檔案後
      if (isLoggedIn && !pendingHere.isCompletingProfile) {
        setPendingUnlockList(null);
        openFakePage('unlockList');
      }
      return;
    }
    if (!isLoginDrawerOpen && !isUnlockPageOpen) {
      openDrawer(DrawerIds.LOCKED_HINT_DRAWER_ID);
    }
    // openFakePage 每次 render 都是新的函式，effect 會每次 render 執行；
    // 上面每個分支重複執行結果都相同，所以沒有問題
  }, [
    isLockedForMe,
    pendingHere,
    isLoggedIn,
    isLoginDrawerOpen,
    isUnlockPageOpen,
    openDrawer,
    openFakePage,
    setPendingUnlockList,
  ]);

  useEffect(() => {
    if (
      listOwnerOfData &&
      listID &&
      listOwnerUserCode !== listOwnerOfData.userCode
    ) {
      navigateTo.viewList(listOwnerOfData.userCode, listID);
    }
  }, [listOwnerOfData, listID, listOwnerUserCode]);

  useEffect(() => {
    if (!listID || !isLoggedIn || !listInfo) return;
    if (listInfo.isLiked === undefined) {
      void refetchList();
    }
  }, [listID, isLoggedIn, listInfo?.isLiked]);

  // 帶 token 的 client fetch 失敗 = 無權限（private list）或不存在 —
  // 兩者一律顯示 Not Found，不洩漏 list 存在性。
  // 必須放在所有 hooks 之後：條件 throw 在 hooks 之前會打破 hooks 順序
  if (isListError) {
    notFound();
  }

  return (
    <>
      <Tile20Background />
      <div className="relative flex min-h-screen flex-col sm:min-h-desktop-container">
        <BackToUserHeader
          owner={listOwner}
          hasFollowButton={!listInfo?.access.isOwner}
        />
        <div className="mb-[55px] flex-1 px-3 pt-4">
          {isListLoading ? (
            <ListCardSkeleton />
          ) : (
            list && listInfo && <ListCard data={listInfo} />
          )}
        </div>
        {listInfo?.lock.method === ListLockMethod.NONE ||
        listInfo?.access.isOwner ? (
          <FloatingButtonFooter
            hasLikeButton={true}
            isLiked={isLiked}
            hasCreateListButton={!listInfo?.access.isOwner}
            onClickLike={() => like({ params: { listID } })}
            onClickUnlike={() => unlike({ params: { listID } })}
          />
        ) : (
          <>
            <LockedHintDrawer
              isLoggedIn={isLoggedIn}
              listID={listID}
              listOwnerUserCode={listOwnerUserCode}
              profileImage={listOwner?.profileImage ?? ''}
              displayName={listOwner?.displayName ?? ''}
            />
            {listInfo && listOwner && (
              <UnlockListFakePage
                lockMethod={listInfo.lock.method}
                listOwnerProfileImage={listOwner.profileImage}
                listOwnerDisplayName={listOwner.displayName}
                userProfileImage={me.profileImage}
                userDisplayName={me.displayName}
                question={listInfo.lock.question?.question}
              />
            )}
          </>
        )}
      </div>
    </>
  );
};

export default ViewListPageClient;
