# Service Worker の更新の規約

PWA の新しい版を、画面を真っ白にせずに端末へ届けるための決まりごと。
参考実装は [`pwa.ts`](pwa.ts)、保険のスクリプトは [`index-fallback.html`](index-fallback.html)。

## なぜ決まりが要るか

- デプロイすると、Cloudflare には新しい版のファイルしか残らない（古い `assets/index-xxxx.js` は消える）。
- 新しい版の Service Worker は、有効になるときに古い版のファイルを端末のキャッシュから消す。
- そのため、**ページの読み込み中**に新しい Service Worker が有効になると、古い `index.html` が古い JS を読みに行き、どこにもないので画面が真っ白になる。
- `registerType: 'autoUpdate'`（＝新しい Service Worker がすぐ `skipWaiting` する）は、このタイミングを選べない。

## 規約

1. **vite-plugin-pwa は `registerType: 'prompt'`**。`autoUpdate` は使わない。
   - `workbox.skipWaiting` を `true` にしない（`prompt` の既定どおり）。新しい版は待機状態で止まる。
2. **`skipWaiting` を読み込み中に呼ばない。** 切り替えは、アプリの JS が動いた後に `updateSW(true)` で行う（`SKIP_WAITING` を送り、有効になったら1回読み込み直す）。
3. **新しい版を確かめるのは、開いたとき・前面に戻ったとき・開きっぱなしなら1時間ごと。** オフラインのときは確かめない。
4. **切り替えるタイミングはアプリごとに決める**。決めたものをそのアプリの CLAUDE.md か architecture.md に書く。

   | タイミング | 向いているアプリ | `pwa.ts` の例 |
   |---|---|---|
   | 自動（待機したらすぐ） | 入力をタップのたびに保存していて、読み込み直しても何も失わない | `exampleAuto` |
   | ホーム画面にいるとき | 練習・入力の途中で読み込み直されると困る | `exampleWhenAtHome` |
   | ボタンを押したとき | 利用者が自分で選びたい・作業の区切りが読めない | `exampleOnButton` |

5. **保険のスクリプトを `index.html` に入れる。** 古い JS の読み込みに失敗したら、`sessionStorage` の印を使って1回だけ読み込み直す（30秒以内に2回目はしない）。`import()` で分けた JS の失敗（`vite:preloadError`）も同じように拾う。
6. **配信ヘッダー**：`sw.js`、`registerSW.js`、`index.html`（と `/`）、`manifest.webmanifest` は `no-cache`。`assets/*` は1年・immutable（[`templates/_headers`](../templates/_headers)）。

## 入れ方

`vite.config.ts`：

```ts
VitePWA({
  registerType: 'prompt',
  // 登録は src/app/pwa.ts で行う（virtual:pwa-register を import していれば自動では差し込まれない）
  workbox: {
    cleanupOutdatedCaches: true,
    // skipWaiting / clientsClaim は書かない
  },
  // manifest など、アプリごとの設定
});
```

`src/app/pwa.ts`：[`pwa.ts`](pwa.ts) を写し、使わない例（`example…`）を消す。

`src/main.tsx`：

```ts
import { registerServiceWorker } from './app/pwa';
registerServiceWorker(); // タイミングを変えるなら onUpdateReady を渡す
```

`index.html`：[`index-fallback.html`](index-fallback.html) の `<script>` を、`<head>` の中、アプリの `<script type="module">` より前に貼る。

型：`tsconfig` の `types` に `vite-plugin-pwa/client` を入れる（`virtual:pwa-register` の型）。

## autoUpdate から移すときの注意

- **移行して最初の1回だけは、アプリを完全に閉じるまで新しい版にならないことがある。**
  端末で動いているのは古い版（`autoUpdate`）の JS なので、新しい Service Worker が待機しても `SKIP_WAITING` を送らない。待機は、そのアプリのタブやウィンドウが全部閉じられるまで続く。
  - iPhone のホーム画面アプリは、アプリスイッチャーで上にスワイプして閉じる。Android も同様に履歴から消す。PC はタブやウィンドウを全部閉じる。
  - 一度新しい版に入れ替われば、そのあとの更新は規約どおりに届く。
- 移行のデプロイを出したら、自分の端末で「完全に閉じる → 開く」を1回やり、「このアプリについて」の版やビルド日で新しい版になったことを確かめる。
- 移行するデプロイには、ほかの大きな変更を混ぜない（届くのが遅れる端末があるため）。

## 確かめ方

開発サーバーでは Service Worker が動かないので、`build` → `preview` で確かめる。

1. 版 A をビルドして `preview` で開き、Service Worker が有効になるのを待つ。
2. 画面の文言を少し変えて版 B をビルドし、`preview` を開き直さずにタブを前面に戻す（または1時間待つ代わりに DevTools の Application → Service Workers → Update）。
3. 決めたタイミングで1回だけ読み込み直り、版 B になることを確かめる。
4. 保険：DevTools で Service Worker を Unregister し、`dist/assets` の JS を1つ消して開き直すと、1回だけ読み込み直したあと止まる（繰り返さない）。
