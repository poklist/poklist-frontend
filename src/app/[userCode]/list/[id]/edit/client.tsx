'use client';

import { GetCreatorListResponse } from '@/api/query/creatorLists';
import { GetListsResponse } from '@/api/query/lists';
import ListForm, { ListFormHandle } from '@/app/list/_components/Form';
import { FEATURES } from '@/constants/features';
import { ListLockMethod } from '@/enums/Lists/index.enum';
import {
  hasLockHistory,
  shouldShowListCreatedDrawer,
  toCreatorListPatchRequest,
} from '@/hooks/api/lists/toCreatorListPatchRequest';
import { useGetCreatorList } from '@/hooks/api/lists/useGetCreatorList';
import { useGetListInfiniteIdeas } from '@/hooks/api/lists/useGetListInfiniteIdeas';
import { usePatchCreatorList } from '@/hooks/api/lists/usePatchCreatorList';
import { usePutList } from '@/hooks/api/lists/usePutList';
import { useAuthCheck, useAuthWrapper } from '@/hooks/useAuth';
import useStrictNavigationAdapter from '@/hooks/useStrictNavigateNext';
import { useUserRouteContext } from '@/hooks/useUserRouteContext';
import useCommonStore from '@/stores/useCommonStore';
import useUserStore from '@/stores/useUserStore';
import { ListBaseSchema, ListFormSchema } from '@/types/common';
import { useParams } from 'next/navigation';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import z from 'zod';

type EditSettings = GetCreatorListResponse['content'];

// FEATURES.listLock 關閉時（正式環境目前是這條）沒有 GET /creator/lists，改用舊 GET /lists/:id
// 轉成編輯設定的形狀；舊 API 不提供上鎖設定，視為從未上過鎖（AGENTS.md §13）
const toEditSettingsFromList = (
  listInfo: GetListsResponse['content']
): EditSettings => ({
  listID: listInfo.id,
  title: listInfo.title,
  description: listInfo.description ?? '',
  coverImage: listInfo.coverImage ?? '',
  externalLink: listInfo.externalLink,
  categoryID: listInfo.categoryID,
  type: listInfo.type,
  method: ListLockMethod.NONE,
  password: null,
  question: null,
  answerSummary: { totalCount: 0, unreadCount: 0 },
});

const EditListPage: React.FC = () => {
  const { userCode } = useUserRouteContext();
  const params = useParams();
  const listID = params?.id as string;
  const navigateTo = useStrictNavigationAdapter();
  const { checkAuthAndRedirect } = useAuthCheck();
  const { me } = useUserStore();
  const { withAuth } = useAuthWrapper();

  const { setCreatedLockedList } = useCommonStore();

  const formRef = useRef<ListFormHandle>(null);
  const [listCoverDraft, setListCoverDraft] = useState<EditSettings>();

  // 依 toggle 切換新舊 API：開啟用 GET／PATCH /creator/lists/:id（含上鎖設定），
  // 關閉用舊 GET／PUT /lists/:id。讀取只會有一支發請求
  const { data: creatorSettings, isFetching: isFetchingCreatorSettings } =
    useGetCreatorList({
      listID,
      enabled: FEATURES.listLock,
    });
  const { data: legacyList } = useGetListInfiniteIdeas({
    listID,
    // 只要 list meta；limit 不可設 0 —— 後端視為未指定並回傳整批 ideas
    limit: 1,
    enabled: !FEATURES.listLock,
  });
  // listInfo 是 query 的 content 本身，參考穩定；useMemo 讓轉換後的物件也穩定，
  // 下方 effect 才不會每次 render 都 setState
  const legacyListInfo = legacyList?.pages[0]?.listInfo;
  const list = useMemo<EditSettings | undefined>(
    () =>
      FEATURES.listLock
        ? creatorSettings
        : legacyListInfo && toEditSettingsFromList(legacyListInfo),
    [creatorSettings, legacyListInfo]
  );
  const { mutate: putList } = usePutList({
    userCode: me.userCode,
    onSuccess: (data) => {
      if (!data) {
        throw new Error('Failed to edit list');
      }
      navigateTo.viewList(me.userCode, data.id);
    },
  });
  const { mutate: patchList } = usePatchCreatorList({
    userCode: me.userCode,
    onSuccess: (data) => {
      // 由未上鎖改成上鎖，或由問題上鎖改成密碼上鎖時，名單頁顯示 ListCreatedDrawer（和建立名單相同）。
      // 和進頁時的設定比：list 可能已經重抓成新的上鎖設定
      const previousMethod = listCoverDraft?.method;
      const newMethod = data.lock.method;
      if (shouldShowListCreatedDrawer(previousMethod, newMethod)) {
        setCreatedLockedList({
          listID: data.id,
          method: data.lock.method,
          password: data.password?.password ?? null,
          isEdited: true,
        });
      }
      navigateTo.viewList(me.userCode, data.id);
    },
  });

  const isHasLockedHistory = !!list && hasLockHistory(list);

  const onDismissEdit = (isFormEmpty: boolean) => {
    if (list && isFormEmpty) {
      navigateTo.viewList(me.userCode, list.listID);
    }
  };

  const onEditList = withAuth((formValues: z.infer<typeof ListFormSchema>) => {
    if (!list) {
      return;
    }
    // 這裡不能改 listCoverDraft：ListForm 會 reset，送出失敗時上鎖設定被還原、「完成」也變成不能按
    if (FEATURES.listLock) {
      // 新 API：和 GET 的設定比對，lock 沒變就不送（toCreatorListPatchRequest）
      patchList(listID, toCreatorListPatchRequest(formValues, list));
      return;
    }
    // 舊 PUT /lists 不接受 lock，以 ListBaseSchema 去掉（zod 會移除未定義的 key）
    putList({
      params: { listID },
      body: ListBaseSchema.parse(formValues),
    });
  });

  // 只在第一次拿到資料時帶入表單。之後重抓或改快取（切回分頁、標已讀、加名額）時，
  // ListForm 會因 defaultListInfo 改變而 reset，丟掉還沒存的修改；
  // 名額與回覆數改由 lockSummary 傳最新的值。
  // 進頁時若有快取，要等重抓完才帶入：快取可能是存檔前的設定（存檔後的重抓在離開編輯頁時被取消），
  // 先帶入舊的上鎖設定，送出時還會和最新設定比對，把上鎖的名單誤送成解除上鎖
  useEffect(() => {
    if (list && !isFetchingCreatorSettings) {
      setListCoverDraft((previous) => previous ?? list);
    }
  }, [list, isFetchingCreatorSettings]);

  useEffect(() => {
    checkAuthAndRedirect();
    if (userCode !== me.userCode) {
      if (userCode) {
        if (listID) {
          navigateTo.viewList(userCode, listID);
        } else {
          navigateTo.user(userCode);
        }
      } else {
        navigateTo.home();
      }
    }
  }, [listID, me.userCode, userCode]);

  return (
    <div className="flex h-full flex-col gap-2">
      {/* <EditModeHeader
        title={t`編輯名單`}
        onClose={() => formRef.current?.requestClose()}
        onSave={() => formRef.current?.requestSubmit()}
        saveButtonText={t`完成`}
      /> */}
      <ListForm
        ref={formRef}
        isEdit
        hasLockHistory={isHasLockedHistory}
        defaultListInfo={listCoverDraft}
        lockSummary={list}
        dismissCallback={onDismissEdit}
        completedCallback={onEditList}
      />
    </div>
  );
};

export default EditListPage;
