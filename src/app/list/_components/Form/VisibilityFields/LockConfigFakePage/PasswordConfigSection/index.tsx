import { GetCreatorListResponse } from '@/api/query/creatorLists';
import {
  Button,
  ButtonShape,
  ButtonSize,
  ButtonVariant,
} from '@/components/ui/button';
import IconCopy from '@/components/ui/icons/CopyIcon';
import { MessageType } from '@/enums/Style/index.enum';
import { useIncreasePasswordCapacity } from '@/hooks/api/lists/useIncreasePasswordCapacity';
import useClipboard from '@/hooks/useClipboard';
import { toast } from '@/hooks/useToast';
import { cn } from '@/lib/utils';
import { t, Trans } from '@lingui/macro';
import Image from 'next/image';

interface PasswordConfigSectionProps {
  listID: string;
  passwordItem: GetCreatorListResponse['content']['password'];
}

const PasswordConfigSection = ({
  listID,
  passwordItem,
}: PasswordConfigSectionProps) => {
  const { copy } = useClipboard();

  const { mutate } = useIncreasePasswordCapacity();

  const password = passwordItem?.password;

  const onCopy = async () => {
    if (!password) return;
    await copy(passwordItem.password);
    toast({
      title: t`已複製到剪貼簿`,
      variant: MessageType.SUCCESS,
    });
  };

  const onIncreaseCapacity = () => {
    if (listID.length <= 0 || passwordItem === null) return;
    mutate(listID, passwordItem.id, passwordItem.capacity.limitCount);
  };

  return (
    <div className="flex flex-col gap-6 rounded-3xl border border-black-text-01 bg-yellow-bright-01 px-4 py-8">
      <div className="flex justify-between">
        <Image
          src="/images/form/password_key.png"
          alt="password-lock-image"
          width={80}
          height={80}
          className="mx-auto max-h-20 min-h-20 min-w-20 max-w-20"
        />
        <div className="flex flex-col gap-2 text-t1 text-black-text-01">
          <div className="text-xl font-bold">
            <Trans>密碼上鎖</Trans>
          </div>
          <div className="font-semibold">
            <Trans>讀者輸入密碼，解鎖完整名單。</Trans>
          </div>
          <Trans>創造朋友圈或粉絲製作專屬內容</Trans>
        </div>
      </div>
      <div
        className={cn(
          'flex items-center justify-between rounded-lg border px-4 py-3',
          password ? 'border-black-text-01 bg-black-text-01' : 'border-black'
        )}
      >
        <div
          className={cn(
            'flex gap-2.5 text-t1 font-semibold',
            password ? 'text-black-tint-04' : 'text-black-text-01'
          )}
        >
          {password ? (
            <>
              <Trans>密碼</Trans>
              <div className="text-yellow-bright-01">
                {passwordItem.password}
              </div>
            </>
          ) : (
            <Trans>完成設定後，密碼將顯示於此。</Trans>
          )}
        </div>
        {/* 建立時還沒有密碼，不能複製 */}
        {password && (
          <IconCopy
            onClick={() => void onCopy()}
            width={16.5}
            height={16.5}
            className="text-white"
          />
        )}
      </div>
      <div className="flex flex-col gap-2 text-t2 text-black-text-01">
        <div className="text-t1 font-semibold">
          <Trans>解鎖名額</Trans>
        </div>
        <Trans>
          最多 10 位使用者可使用此密碼解鎖完整名單；額滿後可再增加名額。
        </Trans>
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex justify-between text-t1 font-semibold text-black-text-01">
          <Trans>
            {passwordItem?.capacity.usedCount ?? '0'}/
            {passwordItem?.capacity.limitCount ?? '10'} 人已解鎖
          </Trans>
          <div className="">
            <Trans>
              剩餘 {passwordItem?.capacity.remainingCount ?? '10'} 個名額
            </Trans>
          </div>
        </div>
        <Button
          disabled={!passwordItem?.capacity.isFull}
          onClick={() => onIncreaseCapacity()}
          variant={ButtonVariant.SMART_PURPLE}
          size={ButtonSize.H40}
          shape={ButtonShape.ROUNDED_8PX}
          className="font-semibold disabled:border-gray-note-05 disabled:bg-gray-note-05 disabled:text-black-tint-04"
        >
          <Trans>新增 10 個名額</Trans>
        </Button>
      </div>
    </div>
  );
};

export default PasswordConfigSection;
