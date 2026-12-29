'use client';
import { PostListsRequest } from '@/api/query/lists';
import { DrawerComponent } from '@/components/Drawer';
import { useDrawer } from '@/components/Drawer/useDrawer';
import EditModeHeader from '@/components/Header/EditModeHeader';
import { IChoice, RadioComponent } from '@/components/Radio';
import SwitchWithIcons from '@/components/SwitchWithIcon';
import { Button, ButtonShape, ButtonVariant } from '@/components/ui/button';
import IconPrivateEye from '@/components/ui/icons/PrivateEyeIcon';
import IconPublicEye from '@/components/ui/icons/PublicEyeIcon';
import { Textarea } from '@/components/ui/textarea';
import { DrawerIds } from '@/constants/Drawer';
import { TITLE_MAX_LENGTH } from '@/constants/form';
import { CategoriesI18n } from '@/constants/Lists/i18n';
import { LocalStorageKey } from '@/enums/index.enum';
import { ListType } from '@/enums/Lists/index.enum';
import { RadioType } from '@/enums/Style/index.enum';
import { useGetCategories } from '@/hooks/api/categories/useGetCategories';
import { usePostNewIdea } from '@/hooks/api/ideas/usePostNewIdea';
import { usePostNewList } from '@/hooks/api/lists/usePostNewList';
import useAutoResizeTextarea from '@/hooks/ui/useAutoResizeTextarea';
import useFormErrorHandler from '@/hooks/ui/useFormErrorHandler';
import { useAuthCheck, useAuthWrapper } from '@/hooks/useAuth';
import useStrictNavigationNext from '@/hooks/useStrictNavigateNext';
import { formatInput, removeLocalStorage } from '@/lib/utils';
import { resolveListFormError } from '@/lib/validator';
import { useTemporaryIdeaStore } from '@/stores/useTemporaryIdeaStore';
import useUserStore from '@/stores/useUserStore';
import { ListBaseSchema } from '@/types/common';
import { zodResolver } from '@hookform/resolvers/zod';
import { i18n } from '@lingui/core';
import { t, Trans } from '@lingui/macro';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import z from 'zod';

const defaultListInfo: z.infer<typeof ListBaseSchema> = {
  title: '',
  externalLink: '',
  categoryID: 0,
  type: ListType.PUBLIC,
};

const TemporaryCreateListPage: React.FC = () => {
  const navigateTo = useStrictNavigationNext();

  const { me } = useUserStore();
  const { idea } = useTemporaryIdeaStore();

  const { withAuth } = useAuthWrapper();
  const { checkAuthAndRedirect } = useAuthCheck();

  const { data: categories, isLoading: categoriesLoading } = useGetCategories();

  const { mutate: createList } = usePostNewList({
    userCode: me.userCode,
    onSuccess: (data) => {
      if (!data) {
        throw new Error('Failed to create list');
      }
      removeLocalStorage(LocalStorageKey.LIST_DRAFT);
      if (idea) {
        createIdea(
          {
            body: {
              ...idea,
              listID: data.id,
              externalLink: idea.externalLink ?? '',
            },
          },
          {
            onSuccess: () => {
              navigateTo.viewList(me.userCode, data.id);
              removeLocalStorage(LocalStorageKey.IDEA_DRAFT);
            },
            // onError: (error: Error) => {
            //   toast({
            //     title: error.message,
            //     variant: MessageType.ERROR,
            //   });
            // },
          }
        );
      }
    },
  });
  const { mutate: createIdea } = usePostNewIdea({});

  const { openDrawer: openCategoryDrawer, closeDrawer: closeCategoryDrawer } =
    useDrawer(DrawerIds.CATEGORY_DRAWER_ID);
  const { openDrawer: openCancelDrawer, closeDrawer: closeCancelDrawer } =
    useDrawer(DrawerIds.CANCEL_LIST_FORM_CONFIRM_DRAWER_ID);

  const listForm = useForm<z.infer<typeof ListBaseSchema>>({
    resolver: zodResolver(ListBaseSchema),
    defaultValues: {
      title: defaultListInfo.title,
      externalLink: defaultListInfo.externalLink,
      categoryID: defaultListInfo.categoryID,
      type: defaultListInfo.type,
    },
  });

  const titleTextarea = useAutoResizeTextarea({
    minHeight: 56,
    focusMinHeight: 83,
  });

  const onListTypeChange = (checkedValue: boolean) => {
    listForm.setValue(
      'type',
      checkedValue ? ListType.PRIVATE : ListType.PUBLIC,
      {
        shouldDirty: true,
      }
    );
  };

  const onDismiss = () => {
    if (listForm.formState.isDirty) {
      openCancelDrawer();
    } else {
      navigateTo.backward();
    }
  };

  const onSubmit = (data: z.infer<typeof ListBaseSchema>) => {
    onCreateNewList(data);
  };

  const onSubmitFailed = useFormErrorHandler<z.infer<typeof ListBaseSchema>>({
    resolver: resolveListFormError,
  });

  const onCreateNewList = withAuth((listData: PostListsRequest) => {
    closeCategoryDrawer();
    createList({ body: listData });
  });

  const [radioChoice, setRadioChoice] = useState<IChoice[]>([]);

  const onCategoryChange = (category: string) => {
    listForm.setValue('categoryID', Number(category));
  };

  useEffect(() => {
    if (!idea) {
      navigateTo.backward();
      return;
    }
    checkAuthAndRedirect();
    listForm.setFocus('title');
  }, []);

  useEffect(() => {
    if (!categories) return;
    const _radioChoice = categories.map((_category) => {
      const { id: value } = { id: String(_category.id) };
      const label = i18n._(CategoriesI18n[_category.id]);
      return { value, label };
    });
    setRadioChoice(_radioChoice);
  }, [categories]);

  useEffect(() => {
    // Close drawers when the component is unmounted
    return () => {
      closeCategoryDrawer();
      closeCancelDrawer();
    };
  }, []);

  return (
    <div className="flex min-h-[var(--frame-height,100vh)] flex-col">
      <EditModeHeader
        onClose={() => onDismiss()}
        title={t`建立靈感名單`}
        disabled={listForm.watch('title') === ''}
        onSave={() => openCategoryDrawer()}
        saveButtonText={t`下一步`}
      />
      <div className="mt-14 border-b border-note-gray-06 bg-gray-note-05 p-4 text-sm text-black-gray-03">
        <Trans>取個響亮的名稱吧！像是：我最愛的週末小去處</Trans>
      </div>
      <form
        onSubmit={() => {
          void listForm.handleSubmit(onSubmit, onSubmitFailed)();
        }}
        className="relative m-4 flex flex-1 flex-col rounded-2xl bg-white md:max-w-mobile-max"
      >
        <Controller
          name="title"
          control={listForm.control}
          render={({ field }) => {
            return (
              <div className="flex flex-col items-center justify-center">
                <div className="relative flex w-11/12 items-center justify-center font-extrabold">
                  <Textarea
                    placeholder={t`在這輸入名單標題`}
                    className="relative min-h-20 w-full resize-none overflow-hidden rounded-lg border border-black-tint-04 px-3 py-4 text-center text-h1 placeholder:text-h1 focus:border-black focus:pb-10 focus:ring-1 focus:ring-black"
                    rows={1}
                    {...field}
                    ref={(el) => {
                      field.ref(el);
                      titleTextarea.ref.current = el;
                    }}
                    onBlur={() => {
                      field.onBlur();
                      titleTextarea.bind.onBlur();
                    }}
                    onFocus={() => titleTextarea.bind.onFocus()}
                    onChange={(event) => {
                      titleTextarea.bind.onChange();
                      field.onChange(formatInput(event.target.value));
                    }}
                  />
                  {titleTextarea.isFocus && (
                    <div className="absolute bottom-4 right-3 text-sm font-normal text-black-tint-04">
                      {listForm.watch('title').length ?? 0}/{TITLE_MAX_LENGTH}
                    </div>
                  )}
                </div>
                {/* <div className="mt-2 w-11/12 text-xs text-black-gray-03">
                  <Trans>放心，稍後可以為名單編輯更多資訊！</Trans>
                </div> */}
              </div>
            );
          }}
        />
        <div className="mt-8 flex items-center justify-between">
          <div className="text-t1 font-semibold text-black-text-01">
            <Trans>隱藏這份名單</Trans>
            <div className="text-t2 text-black-gray-03">
              <Trans>只有你能看見這份名單</Trans>
            </div>
          </div>
          <Controller
            name="type"
            control={listForm.control}
            render={({ field }) => (
              <SwitchWithIcons
                checked={field.value === ListType.PRIVATE}
                onCheckedChange={onListTypeChange}
                checkedIcon={<IconPrivateEye />}
                uncheckedIcon={<IconPublicEye />}
              />
            )}
          />
        </div>
      </form>
      <DrawerComponent
        drawerId={DrawerIds.CATEGORY_DRAWER_ID}
        isShowClose={false}
        header={<Trans>名單主題</Trans>}
        subHeader={<Trans>選擇一項接近此份名單的分類</Trans>}
        content={
          !categoriesLoading && (
            <div className="mb-10 mt-6">
              <Controller
                name="categoryID"
                control={listForm.control}
                render={({ field }) => (
                  <RadioComponent
                    defaultValue={String(field.value)}
                    choices={radioChoice}
                    onChange={onCategoryChange}
                    type={RadioType.BUTTON}
                    className="flex flex-wrap gap-2"
                  />
                )}
              />
            </div>
          )
        }
        endFooter={
          defaultListInfo.title === '' ? (
            <Button
              disabled={listForm.watch('categoryID') === 0}
              onClick={() =>
                void listForm.handleSubmit(onSubmit, onSubmitFailed)()
              }
              type="submit"
              variant={ButtonVariant.BLACK}
              shape={ButtonShape.ROUNDED_5PX}
            >
              <Trans>下一步</Trans>
            </Button>
          ) : (
            <Button
              onClick={() => closeCategoryDrawer()}
              variant={ButtonVariant.BLACK}
              shape={ButtonShape.ROUNDED_5PX}
            >
              <Trans>完成</Trans>
            </Button>
          )
        }
      />
      <DrawerComponent
        drawerId={DrawerIds.CANCEL_LIST_FORM_CONFIRM_DRAWER_ID}
        isShowClose={false}
        header={<Trans>取消後，資料就飛走囉！</Trans>}
        subHeader={<Trans>如果取消，所填的內容都會消失</Trans>}
        content={<></>}
        startFooter={
          <Button
            onClick={() => {
              closeCancelDrawer();
              navigateTo.backward();
            }}
            variant={ButtonVariant.WARNING}
            shape={ButtonShape.ROUNDED_5PX}
          >
            <Trans>取消編輯</Trans>
          </Button>
        }
        endFooter={
          <Button
            onClick={() => closeCancelDrawer()}
            variant={ButtonVariant.BLACK}
            shape={ButtonShape.ROUNDED_5PX}
          >
            <Trans>繼續編輯</Trans>
          </Button>
        }
      />
    </div>
  );
};

export default TemporaryCreateListPage;
