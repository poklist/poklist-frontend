import axios from '@/api/axios';
import useStrictNavigateNext from '@/hooks/useStrictNavigateNext';
import { resetIdentityCaches } from '@/lib/identity';
import { resolvePostLoginRoute } from '@/lib/postLoginRoute';
import useAuthStore from '@/stores/useAuthStore';
import useCommonStore from '@/stores/useCommonStore';
import useUserStore from '@/stores/useUserStore';
import { IResponse } from '@/types/response';
import { User } from '@/types/User';
import { t } from '@lingui/macro';
import { CredentialResponse } from '@react-oauth/google';

export interface LoginInfo {
  accessToken: string;
  user: User;
  isNewUser: boolean;
}
export const useLogin = () => {
  const { login } = useAuthStore();
  const { setMe } = useUserStore();
  const { setIsLoginDrawerOpen, setErrorDrawerMessage, setPendingUnlockList } =
    useCommonStore();
  const navigateTo = useStrictNavigateNext();

  const handleLogin = async (response: CredentialResponse) => {
    try {
      const res = await axios.post<IResponse<LoginInfo>>('/auth/google', {
        idToken: response.credential,
      });
      if (!res.data.content?.accessToken) {
        throw new Error('No access token');
      }
      localStorage.clear();
      login(res.data.content?.accessToken);
      resetIdentityCaches();
      const userData = {
        ...res.data.content?.user,
        profileImage: res.data.content.user.profileImage,
        listCount: res.data.content.user.listCount || 0,
      };
      setMe(userData);

      // 讀 store 最新值：這個 handler 是登入前 render 的 closure。
      // 新用戶要在關 LoginDrawer 前標記 isCompletingProfile，避免名單頁先開解鎖頁
      const { pendingUnlockList } = useCommonStore.getState();
      const route = resolvePostLoginRoute(
        pendingUnlockList,
        res.data.content.isNewUser ?? false
      );
      if (route === 'completeProfile' && pendingUnlockList) {
        setPendingUnlockList({
          ...pendingUnlockList,
          isCompletingProfile: true,
        });
      }
      setIsLoginDrawerOpen(false);

      if (route === 'discovery') navigateTo.discovery();
      if (route === 'completeProfile') navigateTo.completeProfile();
      // 'stay'：留在名單頁，由名單頁開解鎖頁
    } catch (error) {
      console.error('Google login failed:', error);
      handleLoginError();
    }
  };

  const handleLoginError = () => {
    setIsLoginDrawerOpen(false);
    setPendingUnlockList(null);
    setErrorDrawerMessage({
      title: t`現在僅開放受邀請的用戶登入體驗`,
      content: t`收到邀請了嗎？現在就去申請加入！`,
    });
  };

  return { handleLogin, handleLoginError };
};
