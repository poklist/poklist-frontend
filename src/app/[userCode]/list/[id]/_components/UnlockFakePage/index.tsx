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
import { ListLockMethod } from '@/enums/Lists/index.enum';
import { t, Trans } from '@lingui/macro';
import Image from 'next/image';
import React, { useEffect, useRef, useState } from 'react';

interface UnlockListFakePageProps {
  lockMethod: ListLockMethod;
  listOwnerProfileImage: string;
  listOwnerDisplayName: string;
  userProfileImage: string;
  userDisplayName: string;
  question?: string;
}

const UnlockListFakePage = ({
  lockMethod,
  listOwnerProfileImage,
  listOwnerDisplayName,
  userProfileImage,
  userDisplayName,
  question,
}: UnlockListFakePageProps) => {
  const { isOpen, closeFakePage } = useFakePage();
  const open = isOpen('unlockList');

  const onClosePage = () => {
    closeFakePage('unlockList');
  };

  const [value, setValue] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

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
                    ref={textareaRef}
                    value={value}
                    onChange={onInput}
                    placeholder={t`在此輸入...`}
                    rows={1}
                    className="w-full resize-none overflow-hidden rounded-2xl border-2 border-black-text-01 px-4 pb-14 pt-16 text-h2 text-black-text-01 placeholder:text-h2"
                  />
                </div>
              ) : (
                <Input
                  value={value}
                  onChange={onInput}
                  placeholder={t`在此輸入...`}
                  className="h-14 w-full rounded-2xl border-2 border-black-text-01 p-4 text-center text-h2"
                />
              )}
              <Button
                disabled={value.length <= 0}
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
