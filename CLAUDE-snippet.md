# CLAUDE.md に貼る「配布の規約」

各アプリの CLAUDE.md に、下の線から線までをそのまま貼る。`<…>` はアプリごとに埋める。

---

## 配布の規約

このアプリは vantline/pwa-standards の標準（STANDARD.md）に従う。外れる変更をするときは、先に理由を確かめる。

- **配信**：Cloudflare Workers の静的アセット（`wrangler.jsonc`）。Worker のスクリプトは持たない。画面の切り替えはハッシュ（`#/...`）。
- **URL**：`https://<アプリ名>.vantline.workers.dev`。変えない（`wrangler.jsonc` の `name` も変えない）。端末のデータが URL ごとに分かれるため。
- **デプロイ**：`main` に push すると GitHub Actions（`.github/workflows/deploy.yml` → `vantline/pwa-standards/.github/workflows/deploy-pwa.yml@v1`）が、型チェック → テスト → ビルド → `wrangler deploy` する。手元から `wrangler deploy` しない。Cloudflare の GitHub 連携は使わない。
- **秘密の値**：`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID` は GitHub の Environment `production` の secrets にだけ置く。Repository secrets に置かない。秘密の値やアカウント ID をファイルに書かない。
- **ビルドに埋め込む値**：Environment `production` の Variables（`VITE_…`）。公開されてよい値だけ。手元は `.env.local`（コミットしない）。新しく増やしたら、`deploy.yml` の `required-vars` にも足す。
- **キャッシュ**：`public/_headers`。入口（`/`、`index.html`、`sw.js`、`registerSW.js`、`manifest.webmanifest`）は `no-cache`、`assets/*` は immutable。
- **Service Worker**：`registerType: 'prompt'`。`autoUpdate` にしない。`skipWaiting` を読み込み中に呼ばない（`workbox.skipWaiting: true` を書かない）。更新の確認は、開いたとき・前面に戻ったとき・1時間ごと（`src/app/pwa.ts`）。
  - このアプリで新しい版に切り替えるタイミング：**<自動／ホーム画面にいるとき／ボタンを押したとき>**
  - `index.html` の保険のスクリプト（古い JS が読めなかったら1回だけ読み込み直す）を消さない。
- **DB の migration**（DB があるアプリだけ）：本番 DB には手で、push より**先に**流す。古い版のアプリでも動く形にする（列は足すだけ）。
- **Node.js**：`.node-version`（22）。
- **確かめ方**：push のあと Actions の summary に出る URL を開き、「このアプリについて」の版・ビルド日が新しいことを見る。

---
