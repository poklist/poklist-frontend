'use client';

import { ListAccess } from '@/api/query/lists';
import ListCard from '@/app/[userCode]/list/[id]/_components/ListCard';
import ListCardSkeleton from '@/app/[userCode]/list/[id]/_components/ListCard/ListCardSkeleton';
import ListCreatedDrawer from '@/app/[userCode]/list/[id]/_components/ListCreatedDrawer';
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
import { getCapacityHint } from '@/lib/lockCapacity';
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
  const { openDrawer, closeDrawer } = useDrawer();
  const { isOpen: isFakePageOpen, openFakePage, closeFakePage } = useFakePage();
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
  const access: ListAccess | undefined = listInfo?.access;
  const isLocked = !!listInfo && listInfo.lock.method !== ListLockMethod.NONE;
  const isLockedForMe = isLocked && access?.canViewContent === false;
  const canShowFooter =
    !!listInfo && (!isLocked || access?.canViewContent === true);
  // 匿名讀者一定不是擁有者，不用等 access；已登入時等帶 token 的重抓
  // （isLiked 未知時會觸發，見下方 refetch effect）
  const isOwner: boolean | undefined = isLoggedIn ? access?.isOwner : false;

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

  const isUnlockPageOpen = isFakePageOpen('unlockList');
  // 其他名單留下的狀態不影響這一頁
  const pendingHere =
    pendingUnlockList?.listID === listID ? pendingUnlockList : null;

  // 進入名單頁時還在完成個人檔案 = 新用戶沒儲存就離開 /user/edit（上一頁、點 header）。
  // 視為放棄，和按「關閉」一樣顯示上鎖提示；否則這一頁會沒有任何解鎖入口。
  // 只在 mount 時檢查：登入當下名單頁還沒離開，不能清掉
  useEffect(() => {
    if (useCommonStore.getState().pendingUnlockList?.isCompletingProfile) {
      setPendingUnlockList(null);
    }
  }, [setPendingUnlockList]);

  useEffect(() => {
    if (!isLockedForMe) {
      // 解鎖成功、或其實可以看內容（擁有者、已解鎖）：關掉提示與解鎖頁。
      // 兩個 close 在沒開啟時都不改 state，每次 render 執行也不會造成重新 render
      closeDrawer(DrawerIds.LOCKED_HINT_DRAWER_ID);
      closeFakePage('unlockList');
      // 確定可以看內容時，清掉登入前留下的解鎖狀態，避免之後回到這份名單又自動開解鎖頁
      if (pendingHere && access?.canViewContent === true) {
        setPendingUnlockList(null);
      }
      return;
    }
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
    // openFakePage／closeFakePage 每次 render 都是新的函式，effect 會每次 render 執行；
    // 每個分支重複執行時都不會再改 state（open／close 已是目標狀態就回傳原值），所以不會無限 render
  }, [
    isLockedForMe,
    pendingHere,
    access,
    isLoggedIn,
    isLoginDrawerOpen,
    isUnlockPageOpen,
    openDrawer,
    closeDrawer,
    openFakePage,
    closeFakePage,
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
    if (!listID || !listInfo) return;
    const needLiked = isLoggedIn && listInfo.isLiked === undefined;
    const needAccess = isLocked && access === undefined;
    if (needLiked || needAccess) void refetchList();
  }, [listID, isLoggedIn, listInfo?.isLiked, access, isLocked]);

  // 帶 token 的 client fetch 失敗 = 無權限（private list）或不存在 —
  // 兩者一律顯示 Not Found，不洩漏 list 存在性。
  // 必須放在所有 hooks 之後：條件 throw 在 hooks 之前會打破 hooks 順序
  if (isListError) {
    notFound();
  }

  return (
    <>
      <Tile20Background />
      <div className="relative flex min-h-[var(--frame-height,100vh)] flex-col sm:min-h-[var(--frame-height,calc(100vh-102px))]">
        <BackToUserHeader
          owner={listOwner}
          hasFollowButton={isOwner === false}
        />
        <div className="mb-[55px] flex-1 px-3 pt-4">
          {isListLoading ? (
            <ListCardSkeleton />
          ) : (
            list && listInfo && <ListCard data={listInfo} />
          )}
        </div>
        {canShowFooter && (
          <FloatingButtonFooter
            hasLikeButton={true}
            isLiked={isLiked}
            hasCreateListButton={isOwner === false}
            onClickLike={() => like({ params: { listID } })}
            onClickUnlike={() => unlike({ params: { listID } })}
          />
        )}
        <ListCreatedDrawer listID={listID} isOwner={isOwner === true} />
        {isLockedForMe && (
          <>
            <LockedHintDrawer
              isLoggedIn={isLoggedIn}
              listID={listID}
              listOwnerUserCode={listOwnerUserCode}
              profileImage={listOwner?.profileImage ?? ''}
              displayName={listOwner?.displayName ?? ''}
              capacityHint={listInfo ? getCapacityHint(listInfo.lock) : null}
            />
            {listInfo &&
              listOwner &&
              listInfo.lock.method !== ListLockMethod.NONE && (
                <UnlockListFakePage
                  listID={listInfo.id}
                  lockMethod={listInfo.lock.method}
                  passwordID={listInfo.lock.password?.id}
                  questionID={listInfo.lock.question?.id}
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
