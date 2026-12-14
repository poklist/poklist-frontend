import { DrawerComponent } from '@/components/Drawer';
import { useDrawer } from '@/components/Drawer/useDrawer';
import { useFakePage } from '@/components/FakePage/useFakePage';
import {
  Button,
  ButtonShape,
  ButtonSize,
  ButtonVariant,
} from '@/components/ui/button';
import IconRightArrowSave from '@/components/ui/icons/RightArrowSaveIcon';
import { DrawerIds } from '@/constants/Drawer';
import { CapacityHint } from '@/lib/lockCapacity';
import useCommonStore from '@/stores/useCommonStore';
import { Trans } from '@lingui/macro';
import Image from 'next/image';

interface LockedHintDrawerProps {
  isLoggedIn: boolean;
  listID: string;
  listOwnerUserCode: string;
  profileImage: string;
  displayName: string;
  // 已額滿／即將額滿；null 不顯示（getCapacityHint）
  capacityHint: CapacityHint | null;
}

const LockedHintDrawer = ({
  isLoggedIn,
  listID,
  listOwnerUserCode,
  profileImage,
  displayName,
  capacityHint,
}: LockedHintDrawerProps) => {
  const { setIsLoginDrawerOpen, setPendingUnlockList } = useCommonStore();
  const { openFakePage } = useFakePage();

  const { closeDrawer } = useDrawer(DrawerIds.LOCKED_HINT_DRAWER_ID);

  const onUnlockList = () => {
    closeDrawer();
    if (isLoggedIn) {
      openFakePage('unlockList');
      return;
    }
    // 登入完回到這份名單解鎖；LoginDrawer 依此顯示解鎖專用的標題
    setPendingUnlockList({
      listOwnerUserCode,
      listID,
      isCompletingProfile: false,
    });
    setIsLoginDrawerOpen(true);
  };
  return (
    <DrawerComponent
      drawerId={DrawerIds.LOCKED_HINT_DRAWER_ID}
      isShowClose={false}
      isCloseable={false}
      overlayClassName="bg-transparent"
      className="h-96 border-0 bg-transparent bg-gradient-to-b from-transparent to-yellow-bright-01 to-75%"
      content={
        <div className="mt-auto flex flex-col items-center gap-2">
          <Image
            src={profileImage}
            alt="list owner profile image"
            width={80}
            height={80}
            className="rounded-full border border-black"
          />
          <div className="text-t1 text-black-text-01">{displayName}</div>
          <div className="text-h1 font-bold">
            <Trans>嘿！這名單已上鎖了</Trans>
          </div>
          <div className="my-4 flex w-full flex-col gap-2 text-center text-t1 font-semibold text-red-warning-01">
            <Button
              data-testid="locked-hint-unlock"
              onClick={onUnlockList}
              variant={ButtonVariant.BLACK}
              size={ButtonSize.LG}
              shape={ButtonShape.ROUNDED_FULL}
              className="w-full items-center gap-2"
            >
              <Trans>解鎖名單內容</Trans>
              <IconRightArrowSave width={10} height={8} />
            </Button>
            {capacityHint === 'full' && (
              <div data-testid="locked-hint-capacity">
                <Trans>解鎖名額已額滿</Trans>
              </div>
            )}
            {capacityHint === 'almostFull' && (
              <div data-testid="locked-hint-capacity">
                <Trans>解鎖名額即將額滿</Trans>
              </div>
            )}
          </div>
        </div>
      }
    />
  );
};

export default LockedHintDrawer;
