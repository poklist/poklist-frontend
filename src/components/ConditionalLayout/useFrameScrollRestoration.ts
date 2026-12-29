import { usePathname } from 'next/navigation';
import { useLayoutEffect, useRef } from 'react';

// Next.js 在自己的 popstate 監聽裡就同步 commit 新頁面，所以要比它早註冊：
// 放在模組層級，不放在 effect
let poppedPathname: string | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    poppedPathname = window.location.pathname;
  });
}

/**
 * 桌機捲動的是白框內的容器，瀏覽器和 Next.js 只恢復 window 的位置。
 * 換頁從頂部開始，上一頁／下一頁恢復該 pathname 最後的位置；只存在記憶體。
 */
const useFrameScrollRestoration = (scroller: HTMLElement | null) => {
  const pathname = usePathname();
  const positions = useRef(new Map<string, number>());

  // layout effect：舊頁面的監聽器要在內容變短觸發的 scroll 事件之前移除，
  // 否則前一頁的位置會被覆寫
  useLayoutEffect(() => {
    if (!scroller) return;

    const target =
      poppedPathname === pathname ? (positions.current.get(pathname) ?? 0) : 0;
    poppedPathname = null;

    // 回到頁面時內容可能分幾次 render，高度不夠就等內容長高再捲。
    // 使用者一操作就放棄，避免之後把畫面拉走
    const observer = new ResizeObserver(() => restore());
    const stopRestoring = () => observer.disconnect();
    const restore = () => {
      scroller.scrollTop = target;
      if (Math.abs(scroller.scrollTop - target) < 1) stopRestoring();
    };
    if (scroller.firstElementChild) {
      observer.observe(scroller.firstElementChild);
    }
    restore();

    const savePosition = () => {
      positions.current.set(pathname, scroller.scrollTop);
    };
    const userInputs = ['wheel', 'pointerdown', 'keydown'] as const;
    scroller.addEventListener('scroll', savePosition);
    userInputs.forEach((type) => window.addEventListener(type, stopRestoring));

    return () => {
      stopRestoring();
      scroller.removeEventListener('scroll', savePosition);
      userInputs.forEach((type) =>
        window.removeEventListener(type, stopRestoring)
      );
    };
  }, [scroller, pathname]);
};

export default useFrameScrollRestoration;
