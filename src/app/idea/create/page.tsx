'use client';

import { PostIdeasRequest } from '@/api/query/ideas';
import IdeaForm from '@/app/idea/_components/Form';
import ListSelectorFakePage from '@/app/idea/_components/ListSelectorFakePage';
import { SignupDrawerVariant } from '@/components/Drawer/SignupDrawer';
import { useDrawer } from '@/components/Drawer/useDrawer';
import { useFakePage } from '@/components/FakePage/useFakePage';
import { DrawerIds } from '@/constants/Drawer';
import { LocalStorageKey } from '@/enums/index.enum';
import { usePostNewIdea } from '@/hooks/api/ideas/usePostNewIdea';
import { useCheckCreateQuota } from '@/hooks/queries/publish/useCheckCreateQuota';
import { useAuthWrapper } from '@/hooks/useAuth';
import useStrictNavigationAdapter from '@/hooks/useStrictNavigateNext';
import { removeLocalStorage } from '@/lib/utils';
import useUserStore from '@/stores/useUserStore';
import { useSearchParams } from 'next/navigation';
import React, { useEffect } from 'react';

const IdeaCreatePage: React.FC = () => {
  const navigateTo = useStrictNavigationAdapter();

  const searchParams = useSearchParams();
  const listID = searchParams?.get('listID');
  const isNavigateFromList = listID !== null;

  const { me } = useUserStore();

  const { openDrawer } = useDrawer(DrawerIds.SIGNUP_DRAWER_ID);

  const { openFakePage } = useFakePage();

  const { withAuth } = useAuthWrapper();

  const { checkCanCreate } = useCheckCreateQuota();

  const { mutate: createIdea } = usePostNewIdea({
    onSuccess: (data) => {
      navigateTo.viewList(me.userCode, data.listID);
      removeLocalStorage(LocalStorageKey.IDEA_DRAFT);
    },
  });

  const onDismissCreate = (isFormEmpty: boolean) => {
    if (isFormEmpty) {
      navigateTo.backward();
    }
  };

  const onCreateIdea = withAuth(
    (ideaFormData: Omit<PostIdeasRequest, 'listID'>) => {
      if (isNavigateFromList) {
        createIdea({ body: { ...ideaFormData, listID: listID.toString() } });
      } else {
        openFakePage('listSelector', {
          // lists,
          ideaForm: ideaFormData,
        });
      }
    }
  );

  useEffect(() => {
    if (!me.userCode) return;
    let active = true;
    void (async () => {
      try {
        const canCreate = await checkCanCreate(listID ?? undefined);
        if (active && !canCreate)
          openDrawer({
            isCloseable: false,
            variant: SignupDrawerVariant.IDEA_FULL,
          });
      } catch {
        // 這裡會被 TanStack Query 內部 cancel
      }
    })();
    return () => {
      active = false;
    };
  }, [me.userCode, listID]);

  return (
    <div className="mt-16 flex min-h-[calc(var(--frame-height,calc(100vh+4rem))-4rem)] flex-col gap-6 sm:mt-[var(--frame-top-margin,4rem)] sm:min-h-[calc(var(--frame-height,calc(100vh-132px))-var(--frame-top-margin,4rem))]">
      <IdeaForm
        completedCallback={onCreateIdea}
        dismissCallback={onDismissCreate}
      />
      {!isNavigateFromList && <ListSelectorFakePage />}
    </div>
  );
};

export default IdeaCreatePage;
