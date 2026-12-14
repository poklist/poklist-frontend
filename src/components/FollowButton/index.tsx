import { Button, ButtonVariant } from '@/components/ui/button';
import { useFollowAction } from '@/hooks/mutations/followUnfollow/useFollowAction';
import useFollowingStore from '@/stores/useFollowingStore';
import useUserStore from '@/stores/useUserStore';
import { Trans } from '@lingui/macro';
import React, { useEffect } from 'react';

interface FollowButtonProps {
  targetUser: { id: number; userCode: string; isFollowing?: boolean };
}

// 列表中每一列的追蹤按鈕（追蹤清單 drawer、回覆列表）。
// 狀態以 useFollowingStore 為準（樂觀更新寫在 store），user.isFollowing 只作為初始值。
// 已刪除會員（userCode 為空字串）與自己不顯示
const FollowButton: React.FC<FollowButtonProps> = ({ targetUser }) => {
  const { me } = useUserStore();
  const {
    getIsFollowing,
    hasFollowingState,
    setIsFollowing,
    hasConfirmedFollowingState,
    setConfirmedIsFollowing,
  } = useFollowingStore();
  const { follow, unfollow, isLoading } = useFollowAction({
    target: { userID: targetUser.id, userCode: targetUser.userCode },
    currentUserCode: me.userCode,
    currentUserID: me.id,
  });

  const initialIsFollowing = targetUser.isFollowing ?? false;
  // 只在 store 沒有紀錄時 seed。virtual list 會在列捲回畫面時重新 mount，
  // 若每次都用列表資料覆寫 confirmed，追蹤成功後 confirmed 會被舊值蓋回 false，
  // 之後取消追蹤會因「樂觀值 = confirmed」被 useFollowAction 略過，API 不會送出
  useEffect(() => {
    if (!targetUser.userCode) return;
    if (!hasFollowingState(targetUser.userCode)) {
      setIsFollowing(targetUser.userCode, initialIsFollowing);
    }
    if (!hasConfirmedFollowingState(targetUser.userCode)) {
      setConfirmedIsFollowing(targetUser.userCode, initialIsFollowing);
    }
  }, [
    targetUser.userCode,
    initialIsFollowing,
    hasFollowingState,
    setIsFollowing,
    hasConfirmedFollowingState,
    setConfirmedIsFollowing,
  ]);

  if (!targetUser.userCode || targetUser.id === me.id) return null;

  const isFollowing = hasFollowingState(targetUser.userCode)
    ? getIsFollowing(targetUser.userCode)
    : initialIsFollowing;

  return (
    <Button
      data-testid="follow-button"
      data-following={isFollowing}
      disabled={isLoading}
      onClick={isFollowing ? unfollow : follow}
      variant={isFollowing ? ButtonVariant.GRAY : ButtonVariant.BLACK}
      className="font-normal"
    >
      {isFollowing ? <Trans>正追蹤</Trans> : <Trans>追蹤</Trans>}
    </Button>
  );
};

export default FollowButton;
