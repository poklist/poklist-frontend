import { DrawerComponent } from '@/components/Drawer';
import { useDrawer } from '@/components/Drawer/useDrawer';
import {
  Button,
  ButtonShape,
  ButtonSize,
  ButtonVariant,
} from '@/components/ui/button';
import { DrawerIds } from '@/constants/Drawer';
import { Trans } from '@lingui/macro';
import Image from 'next/image';

const CompleteProfileDrawer = () => {
  const { closeDrawer } = useDrawer(DrawerIds.COMPLETE_PROFILE_DRAWER_ID);

  const drawerContent = (
    <div className="flex flex-col items-center gap-6 bg-green-bright-01 px-12 pb-6 pt-8">
      <Image
        src="/images/mascot/mascot-fly.svg"
        alt="Mascot for complete profile"
        width={180}
        height={144}
      />
      <div className="flex flex-col gap-4 text-center font-bold text-black-text-01">
        <h1 className="text-xl leading-none">
          <Trans>哎呀～只差一步！</Trans>
        </h1>
        <h2 className="text-h2 leading-normal">
          <Trans>編輯你的姓名與帳號，完成個人檔案。</Trans>
        </h2>
      </div>
      <Button
        onClick={() => closeDrawer()}
        variant={ButtonVariant.BLACK}
        size={ButtonSize.LG}
        shape={ButtonShape.ROUNDED_FULL}
      >
        <Trans>立即編輯</Trans>
      </Button>
    </div>
  );

  return (
    <DrawerComponent
      drawerId={DrawerIds.COMPLETE_PROFILE_DRAWER_ID}
      content={drawerContent}
      isShowClose={false}
      isCloseable={false}
      className="border-none p-0"
    />
  );
};

export default CompleteProfileDrawer;
