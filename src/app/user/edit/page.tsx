'use client';

import CompleteProfileDrawer from '@/app/user/_components/CompleteProfileDrawer';
import { useDrawer } from '@/components/Drawer/useDrawer';
import { EditFieldFakePageComponent } from '@/components/FakePage/EditFieldFakePage';
import { useFakePage } from '@/components/FakePage/useFakePage';
import EditModeFooter from '@/components/Footer/EditModeFooter';
import BackToUserHeader from '@/components/Header/BackToUserHeader';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { IconCamera } from '@/components/ui/icons/CameraIcon';
import LinkIconWrapper from '@/components/ui/wrappers/LinkIconWrapper';
import { DrawerIds } from '@/constants/Drawer';
import { socialLinkStarterMap } from '@/constants/User';
import { EditFieldVariant, FieldType } from '@/enums/EditField/index.enum';
import { SocialLinkType } from '@/enums/index.enum';
import { usePutSelfInfo } from '@/hooks/api/users/usePutSelfInfo';
import { useAuthCheck } from '@/hooks/useAuth';
import useStrictNavigateNext from '@/hooks/useStrictNavigateNext';
import { extractUsernameFromUrl, urlPreview } from '@/lib/utils';
import { validateUserCode } from '@/lib/validator';
import useCommonStore from '@/stores/useCommonStore';
import useEditProfileStore from '@/stores/useEditProfileStore';
import useUserStore from '@/stores/useUserStore';
import { IEditFieldConfig } from '@/types/EditField/index.d';
import { t, Trans } from '@lingui/macro';
import { useEffect, useState } from 'react';

const EditUserPage: React.FC = () => {
  const navigateTo = useStrictNavigateNext();
  const { me } = useUserStore();
  const {
    newUserInfo,
    setNewUserInfo,
    resetNewUserInfo,
    setDisplayName,
    setProfileImage,
    setUserCode,
    setBio,
    setSocialLink,
    isModified,
  } = useEditProfileStore();
  const { checkAuthAndRedirect } = useAuthCheck();
  // 從上鎖名單登入的新用戶：完成個人檔案後回到名單
  const { pendingUnlockList, setPendingUnlockList } = useCommonStore();
  // 用 context 的 openDrawer（useCallback，參考穩定）：effect 只在進頁時開一次，
  // 使用者按「立即編輯」關掉後不會再打開
  const { openDrawer } = useDrawer();
  const isCompletingProfile = pendingUnlockList?.isCompletingProfile ?? false;
  const { mutate: editProfile } = usePutSelfInfo({
    onSuccess: (response) => {
      if (!pendingUnlockList) {
        navigateTo.user(response.userCode);
        return;
      }
      // 保留狀態並解除 isCompletingProfile，回到名單後由名單頁開解鎖頁
      setPendingUnlockList({
        ...pendingUnlockList,
        isCompletingProfile: false,
      });
      navigateTo.viewList(
        pendingUnlockList.listOwnerUserCode,
        pendingUnlockList.listID
      );
    },
  });

  const onClose = () => {
    if (!pendingUnlockList) {
      navigateTo.user(me.userCode);
      return;
    }
    // 不儲存：放棄解鎖流程，回到名單顯示 LockedHintDrawer
    setPendingUnlockList(null);
    navigateTo.viewList(
      pendingUnlockList.listOwnerUserCode,
      pendingUnlockList.listID
    );
  };

  useEffect(() => {
    if (isCompletingProfile) openDrawer(DrawerIds.COMPLETE_PROFILE_DRAWER_ID);
  }, [isCompletingProfile, openDrawer]);
  const { openFakePage, closeFakePage } = useFakePage();
  const socialLinkTypeList = Object.values(SocialLinkType);

  const fieldConfigMap: Record<FieldType | SocialLinkType, IEditFieldConfig> = {
    [FieldType.DISPLAY_NAME]: {
      fieldName: t`姓名`,
      variant: EditFieldVariant.TEXT,
      placeholder: t`輸入你的姓名`,
      characterLimit: 20,
      editingFieldValue: newUserInfo.displayName,
      allowEmpty: false,
      onFieldValueSet: (value: string | undefined) => {
        if (value) {
          setDisplayName(value);
        } else {
          console.error('value is undefined');
        }
      },
    },
    [FieldType.USER_CODE]: {
      fieldName: t`用戶帳號`,
      variant: EditFieldVariant.TEXT,
      placeholder: t`輸入你的用戶帳號`,
      characterLimit: 30,
      editingFieldValue: newUserInfo.userCode,
      allowEmpty: false,
      validator: validateUserCode,
      onFieldValueSet: (value: string | undefined) => {
        if (value) {
          setUserCode(value);
        } else {
          console.error('value is undefined');
        }
      },
    },
    [FieldType.BIO]: {
      fieldName: t`個人自介`,
      variant: EditFieldVariant.TEXT,
      placeholder: t`輸入你的個人自介`,
      characterLimit: 250,
      editingFieldValue: newUserInfo.bio,
      onFieldValueSet: (value: string | undefined) => {
        // 空字串代表清空自介，也要寫入
        if (value !== undefined) {
          setBio(value);
        } else {
          console.error('value is undefined');
        }
      },
    },
    [FieldType.PROFILE_IMAGE]: {
      fieldName: t`個人檔案頭貼`,
      variant: EditFieldVariant.IMAGE,
      onFieldValueSet: (value: string | undefined) => {
        if (value !== undefined) {
          setProfileImage(value);
        } else {
          console.error('value is undefined');
        }
      },
    },
    [SocialLinkType.CUSTOMIZED]: {
      fieldName: t`自訂連結`,
      variant: EditFieldVariant.TEXT,
      placeholder: t`輸入網址`,
      editingFieldValue: newUserInfo.socialLinks?.[SocialLinkType.CUSTOMIZED],
      onFieldValueSet: (value: string | undefined) => {
        if (value !== undefined) {
          setSocialLink(SocialLinkType.CUSTOMIZED, value);
        } else {
          console.error('value is undefined');
        }
      },
    },
    [SocialLinkType.INSTAGRAM]: {
      fieldName: 'Instagram',
      variant: EditFieldVariant.TEXT,
      placeholder: t`輸入帳號`,
      editingFieldValue: extractUsernameFromUrl(
        SocialLinkType.INSTAGRAM,
        newUserInfo.socialLinks?.[SocialLinkType.INSTAGRAM]
      ),
      trimmer: (value: string) => {
        return extractUsernameFromUrl(SocialLinkType.INSTAGRAM, value) ?? '';
      },
      onFieldValueSet: (value: string | undefined) => {
        if (value !== undefined) {
          setSocialLink(
            SocialLinkType.INSTAGRAM,
            value.length > 0
              ? `${socialLinkStarterMap[SocialLinkType.INSTAGRAM]}${value}`
              : ''
          );
        } else {
          console.error('value is undefined');
        }
      },
    },
    [SocialLinkType.YOUTUBE]: {
      fieldName: 'YouTube',
      variant: EditFieldVariant.TEXT,
      placeholder: t`輸入帳號`,
      editingFieldValue: extractUsernameFromUrl(
        SocialLinkType.YOUTUBE,
        newUserInfo.socialLinks?.[SocialLinkType.YOUTUBE]
      ),
      trimmer: (value: string) => {
        return extractUsernameFromUrl(SocialLinkType.YOUTUBE, value) ?? '';
      },
      onFieldValueSet: (value: string | undefined) => {
        if (value !== undefined) {
          setSocialLink(
            SocialLinkType.YOUTUBE,
            value.length > 0
              ? `${socialLinkStarterMap[SocialLinkType.YOUTUBE]}${value}`
              : ''
          );
        } else {
          console.error('value is undefined');
        }
      },
    },
    [SocialLinkType.TIKTOK]: {
      fieldName: 'TikTok',
      variant: EditFieldVariant.TEXT,
      placeholder: t`輸入帳號`,
      editingFieldValue: extractUsernameFromUrl(
        SocialLinkType.TIKTOK,
        newUserInfo.socialLinks?.[SocialLinkType.TIKTOK]
      ),
      trimmer: (value: string) => {
        return extractUsernameFromUrl(SocialLinkType.TIKTOK, value) ?? '';
      },
      onFieldValueSet: (value: string | undefined) => {
        if (value !== undefined) {
          setSocialLink(
            SocialLinkType.TIKTOK,
            value.length > 0
              ? `${socialLinkStarterMap[SocialLinkType.TIKTOK]}${value}`
              : ''
          );
        } else {
          console.error('value is undefined');
        }
      },
    },
    [SocialLinkType.THREADS]: {
      fieldName: 'Threads',
      variant: EditFieldVariant.TEXT,
      placeholder: t`輸入帳號`,
      editingFieldValue: extractUsernameFromUrl(
        SocialLinkType.THREADS,
        newUserInfo.socialLinks?.[SocialLinkType.THREADS]
      ),
      trimmer: (value: string) => {
        return extractUsernameFromUrl(SocialLinkType.THREADS, value) ?? '';
      },
      onFieldValueSet: (value: string | undefined) => {
        if (value !== undefined) {
          setSocialLink(
            SocialLinkType.THREADS,
            value.length > 0
              ? `${socialLinkStarterMap[SocialLinkType.THREADS]}${value}`
              : ''
          );
        } else {
          console.error('value is undefined');
        }
      },
    },
    [SocialLinkType.LINKEDIN]: {
      fieldName: 'LinkedIn',
      variant: EditFieldVariant.TEXT,
      placeholder: t`輸入帳號`,
      editingFieldValue: extractUsernameFromUrl(
        SocialLinkType.LINKEDIN,
        newUserInfo.socialLinks?.[SocialLinkType.LINKEDIN]
      ),
      trimmer: (value: string) => {
        return extractUsernameFromUrl(SocialLinkType.LINKEDIN, value) ?? '';
      },
      onFieldValueSet: (value: string | undefined) => {
        if (value !== undefined) {
          setSocialLink(
            SocialLinkType.LINKEDIN,
            value.length > 0
              ? `${socialLinkStarterMap[SocialLinkType.LINKEDIN]}${value}`
              : ''
          );
        } else {
          console.error('value is undefined');
        }
      },
    },
  };

  const [fieldConfig, setFieldConfig] = useState<IEditFieldConfig>();

  const onOpenFakePage = (fieldType: FieldType | SocialLinkType) => {
    setFieldConfig(fieldConfigMap[fieldType]);
    openFakePage('editField');
  };

  const onSubmit = () => {
    editProfile({ body: newUserInfo });
  };

  useEffect(() => {
    setNewUserInfo(me);
    checkAuthAndRedirect();
    return () => {
      closeFakePage('editField');
      resetNewUserInfo();
    };
  }, [me]);

  return (
    <>
      <BackToUserHeader owner={me} />
      <div id="profile-image" className="flex items-end justify-center pt-6">
        <Avatar className="h-24 w-24">
          <AvatarImage src={newUserInfo.profileImage || undefined} />
          <AvatarFallback>{newUserInfo.displayName[0]}</AvatarFallback>
        </Avatar>
        <label
          className="z-10 -ml-8 flex h-8 w-8 items-center justify-center rounded-full border border-black-text-01 bg-white"
          onClick={() => onOpenFakePage(FieldType.PROFILE_IMAGE)}
        >
          <IconCamera />
        </label>
      </div>
      <div id="info-section" className="px-4 pt-10">
        <div className="py-2">
          <h2 className="text-t1 font-semibold">
            <Trans>個人檔案</Trans>
          </h2>
        </div>
        <div
          className="flex h-16 cursor-pointer items-center justify-between border-t border-gray-note-05 px-2 text-t2"
          onClick={() => onOpenFakePage(FieldType.DISPLAY_NAME)}
        >
          <p>
            <Trans>姓名</Trans>
          </p>
          <>
            {newUserInfo.displayName ? (
              <p className="text-right text-black-text-01">
                {newUserInfo.displayName}
              </p>
            ) : (
              <p className="text-right text-gray-storm-01">
                {fieldConfigMap[FieldType.DISPLAY_NAME]?.placeholder}
              </p>
            )}
          </>
        </div>
        <div
          className="flex h-16 cursor-pointer items-center justify-between border-t border-gray-note-05 px-2 text-t2"
          onClick={() => onOpenFakePage(FieldType.USER_CODE)}
        >
          <p>
            <Trans>用戶帳號</Trans>
          </p>
          <>
            {newUserInfo.userCode ? (
              <p className="text-right text-black-text-01">
                {newUserInfo.userCode}
              </p>
            ) : (
              <p className="text-right text-gray-storm-01">
                {fieldConfigMap[FieldType.USER_CODE]?.placeholder}
              </p>
            )}
          </>
        </div>
        <div
          className="flex h-16 cursor-pointer items-center justify-between border-t border-gray-note-05 px-2 text-t2"
          onClick={() => onOpenFakePage(FieldType.BIO)}
        >
          <p>
            <Trans>個人自介</Trans>
          </p>
          <>
            {newUserInfo.bio ? (
              <p className="line-clamp-1 max-w-[240px] text-right text-black-text-01">
                {newUserInfo.bio}
              </p>
            ) : (
              <p className="text-right text-gray-storm-01">
                {fieldConfigMap[FieldType.BIO]?.placeholder}
              </p>
            )}
          </>
        </div>
      </div>
      <div id="links-section" className="px-4 pb-20 pt-10">
        <div className="py-2">
          <h2 className="text-t1 font-semibold">
            <Trans context="title">連結</Trans>
          </h2>
        </div>
        {socialLinkTypeList.map((linkType: SocialLinkType) => {
          return (
            <div
              key={linkType}
              className="flex h-16 cursor-pointer items-center gap-2 border-t border-gray-note-05 px-2 text-t2"
              onClick={() => onOpenFakePage(linkType)}
            >
              <LinkIconWrapper variant={linkType} />
              {newUserInfo.socialLinks?.[linkType] ? (
                <p className="text-black-text-01">
                  {urlPreview(newUserInfo.socialLinks?.[linkType])}
                </p>
              ) : linkType === SocialLinkType.CUSTOMIZED ? (
                <p className="text-gray-storm-01">your.link</p>
              ) : (
                <div className="flex">
                  <p className="text-black-text-01">
                    {socialLinkStarterMap[linkType]}
                  </p>
                  <p className="text-gray-storm-01">your-account</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <EditModeFooter
        disabled={!isModified()}
        onClose={onClose}
        title={t`編輯個人檔案與帳號`}
        onSave={onSubmit}
      />
      {fieldConfig && (
        <EditFieldFakePageComponent {...fieldConfig} cropShape="round" />
      )}
      <CompleteProfileDrawer />
    </>
  );
};

export default EditUserPage;
