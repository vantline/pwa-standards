/**
 * Service Worker の登録と更新（参考実装。規約は sw-update/README.md）。
 *
 * 新しい版の Service Worker は、有効になるときに古い版のファイルをキャッシュから消す。
 * Cloudflare にも古い版のファイルは残らない。ページの読み込み中に切り替わると、
 * 古い index.html が消えた古い JS を読みに行って画面が真っ白になる。
 * そこで新しい版はいったん待機させ（vite.config.ts で registerType: 'prompt'、skipWaiting なし）、
 * アプリが決めたタイミングで切り替えて、1回読み込み直す。
 *
 * 使い方（src/main.tsx など、アプリの JS が動き始めたところで）:
 *   registerServiceWorker();                        // 待機したらすぐ切り替える
 *   registerServiceWorker({ onUpdateReady: ... });  // 切り替えるタイミングをアプリが決める
 */
import { registerSW } from 'virtual:pwa-register';

/** 開いたとき、前面に戻ったとき、開きっぱなしならこの間隔で更新を確認する */
const UPDATE_CHECK_INTERVAL_MS = 60 * 60_000;

/** 呼ぶと新しい版に切り替え（SKIP_WAITING）、有効になったら読み込み直す */
export type ApplyUpdate = () => Promise<void>;

export interface RegisterOptions {
  /**
   * 新しい版が待機状態になったときに呼ばれる。apply を呼ぶと切り替わる。
   * 省略すると、すぐ apply する（自動）。
   * 入力の途中で読み込み直されると困るアプリは、ホーム画面にいるときやボタンを押したときに apply する。
   */
  onUpdateReady?: (apply: ApplyUpdate) => void;
}

export function registerServiceWorker(options: RegisterOptions = {}) {
  if (!('serviceWorker' in navigator)) return;
  const onUpdateReady = options.onUpdateReady ?? ((apply) => void apply());

  const updateSW = registerSW({
    immediate: true,
    // 新しい版が待機している。ここに来るのはアプリの JS が動いた後なので、切り替えても読み込み中にはならない
    onNeedRefresh() {
      onUpdateReady(() => updateSW(true));
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => {
        if (navigator.onLine) void registration.update().catch(() => undefined);
      };
      // 開いたときにも確認する（ブラウザ任せだと、開いてもすぐには確認されないことがある）
      check();
      setInterval(check, UPDATE_CHECK_INTERVAL_MS);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    },
  });
}

/* ---------------------------------------------------------------------------
 * 切り替えるタイミングの例（どれか1つをアプリで選ぶ）
 * ------------------------------------------------------------------------- */

/**
 * 例1 自動：待機したらすぐ切り替える。
 * 入力をタップのたびに IndexedDB に保存していて、読み込み直しても何も失わないアプリ向け。
 */
export function exampleAuto() {
  registerServiceWorker();
}

/**
 * 例2 ホーム画面にいるとき：練習や入力の途中では切り替えず、ホーム（#/）に戻ったときに切り替える。
 */
export function exampleWhenAtHome() {
  registerServiceWorker({
    onUpdateReady(apply) {
      const atHome = () => location.hash === '' || location.hash === '#/';
      if (atHome()) {
        void apply();
        return;
      }
      const onHashChange = () => {
        if (!atHome()) return;
        window.removeEventListener('hashchange', onHashChange);
        void apply();
      };
      window.addEventListener('hashchange', onHashChange);
    },
  });
}

/**
 * 例3 ボタンを押したとき：画面に「更新」を出し、押されたら切り替える。
 * showUpdateButton はアプリ側の部品（React なら状態を立ててバナーを出す、など）。
 */
export function exampleOnButton(showUpdateButton: (onClick: () => void) => void) {
  registerServiceWorker({
    onUpdateReady(apply) {
      showUpdateButton(() => void apply());
    },
  });
}
