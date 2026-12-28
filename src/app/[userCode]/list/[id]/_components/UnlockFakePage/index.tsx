import { IErrorDrawerMessage } from '@/components/ErrorDrawer';
import { useFakePage } from '@/components/FakePage/useFakePage';
import {
  Button,
  ButtonShape,
  ButtonSize,
  ButtonVariant,
} from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import IconLeftArrowThin from '@/components/ui/icons/LeftArrowThinIcon';
import IconUnlock from '@/components/ui/icons/UnlockIcon';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ListApiErrorCode, ListLockMethod } from '@/enums/Lists/index.enum';
import { MessageType } from '@/enums/Style/index.enum';
import { usePostUnlockList } from '@/hooks/api/lists/usePostUnlockList';
import { toast } from '@/hooks/useToast';
import { getErrorCode, getErrorStatus } from '@/lib/apiError';
import useCommonStore from '@/stores/useCommonStore';
import { LockAnswerSchema } from '@/types/common';
import { t, Trans } from '@lingui/macro';
import Image from 'next/image';
import React, { useEffect, useRef, useState } from 'react';

interface UnlockListFakePageProps {
  listID: string;
  lockMethod: ListLockMethod.PASSWORD | ListLockMethod.QUESTION;
  passwordID?: string;
  questionID?: string;
  listOwnerProfileImage: string;
  listOwnerDisplayName: string;
  userProfileImage: string;
  userDisplayName: string;
  question?: string;
}

const UnlockListFakePage = ({
  listID,
  lockMethod,
  passwordID,
  questionID,
  listOwnerProfileImage,
  listOwnerDisplayName,
  userProfileImage,
  userDisplayName,
  question,
}: UnlockListFakePageProps) => {
  const { isOpen, closeFakePage } = useFakePage();
  const open = isOpen('unlockList');
  const { setErrorDrawerMessage } = useCommonStore();

  const [value, setValue] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // 依 error.code 決定文案（docs/api/2026-11-21-integration-list.md §8）。
  // 密碼錯誤、名額已滿用 ErrorDrawer；其他回 null，改用 toast
  const getUnlockErrorDrawerMessage = (
    code: string | undefined
  ): IErrorDrawerMessage | null => {
    switch (code) {
      case ListApiErrorCode.INVALID_PASSWORD:
        return {
          title: t`密碼輸入錯誤！`,
          content: t`此份上鎖名單必須輸入正確的密碼才能完整開啟。`,
        };
      case ListApiErrorCode.CAPACITY_FULL:
        return {
          title: t`動作慢了！解鎖名額已全滿了！`,
          content: [
            t`這份名單太搶手了，暫時無法解鎖。`,
            t`敲敲創作人請他加開名額，晚點再回來看看吧。`,
          ].join('\n'),
        };
      default:
        return null;
    }
  };

  // 成功後 hook 已重抓名單，名單頁會因可以看內容而關掉這一頁
  const { mutate: unlock, isPending } = usePostUnlockList({
    listID,
    onSuccess: () =>
      toast({
        title: t`成功解鎖！立即查看完整名單。`,
        variant: MessageType.SUCCESS,
      }),
    // 403／409 在 STATUS_WHITELIST，攔截器不彈 toast，由這裡提示；400／500 交給攔截器
    onError: (error) => {
      const status = getErrorStatus(error);
      if (status !== 403 && status !== 409) return;
      const code = getErrorCode(error);
      const drawerMessage = getUnlockErrorDrawerMessage(code);
      if (drawerMessage) {
        setErrorDrawerMessage(drawerMessage);
        return;
      }
      const isLockStateChanged = code === ListApiErrorCode.LOCK_STATE_CHANGED;
      // 題目或方法已換：hook 已重抓名單，舊的輸入不再適用
      if (isLockStateChanged) setValue('');
      toast({
        title: isLockStateChanged
          ? t`名單的上鎖方式已更新，請重新解鎖`
          : t`無法解鎖這份名單`,
        variant: MessageType.ERROR,
      });
    },
  });

  const onClosePage = () => {
    closeFakePage('unlockList');
  };

  // 關閉後清掉輸入，下次打開從空白開始（也避免密碼留在畫面上）
  useEffect(() => {
    if (!open) setValue('');
  }, [open]);

  // 密碼原樣比對；回答去首尾空白後 1～350 字（LockAnswerSchema）。ID 缺少時不能送
  const canSubmit =
    lockMethod === ListLockMethod.PASSWORD
      ? !!passwordID && value.length > 0
      : !!questionID && LockAnswerSchema.safeParse(value).success;

  // scrollHeight 是整數，placeholder 與文字可能捨入到不同值（差 1px）。
  // 所以只用它估算行數，高度再用精確的行高、padding、邊框算回來（box-sizing 是 border-box）。
  const resizeTextarea = (el: HTMLTextAreaElement) => {
    const style = getComputedStyle(el);
    const lineHeight = parseFloat(style.lineHeight);
    const paddingY =
      parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    const borderY =
      parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);

    el.style.height = '0px';
    const lines = Math.max(
      1,
      Math.round((el.scrollHeight - paddingY) / lineHeight)
    );
    el.style.height = `${lines * lineHeight + paddingY + borderY}px`;
  };

  // Dialog 關閉時 DialogContent 不渲染、ref 為 null，所以打開時（open 變 true）要再量一次
  useEffect(() => {
    if (open && textareaRef.current) resizeTextarea(textareaRef.current);
  }, [open, value]);

  const onInput = (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const newValue = event.target.value;
    setValue(newValue);
  };

  const onUnlock = () => {
    if (!canSubmit || isPending) return;
    if (lockMethod === ListLockMethod.PASSWORD && passwordID) {
      unlock({ method: lockMethod, passwordID, password: value });
    }
    if (lockMethod === ListLockMethod.QUESTION && questionID) {
      unlock({ method: lockMethod, questionID, answer: value });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClosePage}>
      <DialogContent
        data-testid="unlock-list-page"
        onInteractOutside={(event) => event.preventDefault()}
        // For console warning
        aria-describedby={undefined}
        className="flex h-dvh w-full items-center border-0 bg-transparent p-0"
      >
        <div className="z-10 flex h-full w-full flex-col items-center bg-yellow-bright-01 px-4 pt-14 md:max-w-mobile-max">
          <div className="fixed top-0 z-10 flex h-14 w-full justify-between overflow-hidden bg-yellow-bright-01 px-4 py-2">
            <div className="flex flex-1 items-center justify-between gap-1 text-t1 font-semibold text-black-text-01 after:block after:w-6">
              <div
                onClick={() => onClosePage()}
                aria-label="Previous"
                className="flex items-center justify-center gap-5 pl-4 text-h2 font-bold text-black-text-01"
              >
                <IconLeftArrowThin width={7.5} height={15} />
              </div>
              {lockMethod === ListLockMethod.QUESTION ? (
                <Trans>回答問題 解鎖名單</Trans>
              ) : (
                <Trans>回答密碼 解鎖名單</Trans>
              )}
            </div>
          </div>
          <div className="mx-6 mt-2 flex w-full flex-col items-center gap-4">
            <div className="flex flex-col items-center gap-4 text-xl font-bold">
              <div className="flex flex-col items-center gap-2 text-t1 text-black-text-01">
                <Image
                  src={listOwnerProfileImage}
                  alt="list owner profile image"
                  width={80}
                  height={80}
                  className="rounded-full border border-black"
                />
                {listOwnerDisplayName}
              </div>
              {lockMethod === ListLockMethod.QUESTION ? (
                question
              ) : (
                <Trans>請輸入密碼</Trans>
              )}
            </div>
            <div className="flex w-full flex-col items-end gap-4">
              {lockMethod === ListLockMethod.QUESTION ? (
                <div className="relative w-full">
                  <div className="absolute left-4 top-4 flex items-center gap-2 text-t1 text-black-text-01">
                    <Image
                      src={userProfileImage}
                      alt="user profile image"
                      width={32}
                      height={32}
                      className="rounded-full border border-black-text-01"
                    />
                    {userDisplayName}
                  </div>
                  <Textarea
                    data-testid="unlock-input"
                    ref={textareaRef}
                    value={value}
                    onChange={onInput}
                    placeholder={t`在此回答問題...`}
                    rows={1}
                    className="w-full resize-none overflow-hidden rounded-2xl border-2 border-black-text-01 px-4 pb-14 pt-16 text-h2 text-black-text-01 placeholder:text-h2"
                  />
                </div>
              ) : (
                <Input
                  data-testid="unlock-input"
                  value={value}
                  onChange={onInput}
                  placeholder={t`在此輸入...`}
                  className="h-14 w-full rounded-2xl border-2 border-black-text-01 p-4 text-center text-h2"
                />
              )}
              <Button
                onClick={onUnlock}
                data-testid="unlock-submit"
                disabled={!canSubmit || isPending}
                variant={ButtonVariant.BLACK}
                shape={ButtonShape.ROUNDED_FULL}
                size={ButtonSize.H40}
                className="flex w-min gap-2 px-4 text-h2 font-bold text-white disabled:bg-black disabled:text-black-gray-03"
              >
                <Trans>解鎖名單</Trans>
                <IconUnlock width={18} height={18} />
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default UnlockListFakePage;
