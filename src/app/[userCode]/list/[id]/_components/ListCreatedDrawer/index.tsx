import { DrawerComponent } from '@/components/Drawer';
import { useDrawer } from '@/components/Drawer/useDrawer';
import IconCopy from '@/components/ui/icons/CopyIcon';
import { DrawerIds } from '@/constants/Drawer';
import { ListLockMethod } from '@/enums/Lists/index.enum';
import { MessageType } from '@/enums/Style/index.enum';
import { useAsyncAction } from '@/hooks/useAsyncAction';
import useClipboard from '@/hooks/useClipboard';
import { useToast } from '@/hooks/useToast';
import useCommonStore, { CreatedLockedList } from '@/stores/useCommonStore';
import { t, Trans } from '@lingui/macro';
import { useEffect, useState } from 'react';

interface ListCreatedDrawerProps {
  listID: string;
  isOwner: boolean;
}

// 剛建立上鎖名單，或編輯時由未上鎖改成上鎖，導到名單頁時顯示一次。
// 資料由建立頁／編輯頁寫進 useCommonStore
const ListCreatedDrawer = ({ listID, isOwner }: ListCreatedDrawerProps) => {
  const { toast } = useToast();
  const { copy } = useClipboard();
  const { openDrawer, closeDrawer } = useDrawer();
  const { createdLockedList, setCreatedLockedList } = useCommonStore();

  // 取用後就從 store 清掉，只留在這個元件：關閉動畫期間還要顯示，離開頁面後消失
  const [created, setCreated] = useState<CreatedLockedList | null>(null);

  useEffect(() => {
    if (!isOwner || createdLockedList?.listID !== listID) return;
    setCreated(createdLockedList);
    setCreatedLockedList(null);
    openDrawer(DrawerIds.LIST_CREATED_DRAWER_ID);
  }, [isOwner, listID, createdLockedList, setCreatedLockedList, openDrawer]);

  // 沒關 drawer 就離開（例如按上一頁）時，不把「開啟」狀態留在全域 Provider
  useEffect(
    () => () => closeDrawer(DrawerIds.LIST_CREATED_DRAWER_ID),
    [closeDrawer]
  );

  const isPasswordLocked = created?.method === ListLockMethod.PASSWORD;
  const password = created?.password;

  const atCopyPassword = useAsyncAction(async () => {
    if (!password) return;
    await copy(password);
    toast({
      title: t`密碼已複製`,
      variant: MessageType.SUCCESS,
    });
  });

  const drawerContent = password && (
    <div className="mt-4 flex items-center justify-between rounded-md bg-black-text-01 px-4 py-3">
      <div className="flex items-center gap-2.5 text-t1 font-semibold text-black-tint-04">
        <Trans>密碼</Trans>
        <div
          data-testid="list-created-password"
          className="text-yellow-bright-01"
        >
          {password}
        </div>
      </div>
      <IconCopy onClick={() => atCopyPassword()} className="text-white" />
    </div>
  );

  return (
    <DrawerComponent
      drawerId={DrawerIds.LIST_CREATED_DRAWER_ID}
      header={
        <div className="text-h2 font-bold text-black-text-01">
          {created?.isEdited ? (
            isPasswordLocked ? (
              <Trans>已設定密碼上鎖。名單更新成功！</Trans>
            ) : (
              <Trans>已設定問題上鎖。名單更新成功！</Trans>
            )
          ) : isPasswordLocked ? (
            <Trans>已設定密碼上鎖。名單建立成功！</Trans>
          ) : (
            <Trans>已設定問題上鎖。名單建立成功！</Trans>
          )}
        </div>
      }
      subHeader={
        isPasswordLocked ? (
          <Trans>
            讀者必須輸入以下密碼才能解鎖名單。
            <br />
            前往「編輯名單」可查詢密碼和新增解鎖名額。
          </Trans>
        ) : (
          <Trans>
            讀者必須回答你的問題解鎖名單。
            <br />
            前往「編輯名單」可編輯問題和查閱回覆列表。
          </Trans>
        )
      }
      content={drawerContent}
      isShowClose
    />
  );
};

export default ListCreatedDrawer;
