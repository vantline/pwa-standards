# PWA の配信とデプロイの標準

最終更新: 2026-12-10（v1）

vantline の PWA（GTD、flag-signal、blindfolded、cub-scouts）が共通で守る、配信とデプロイの決まりごと。
アプリごとの事情で外れるときは、そのアプリの architecture.md に理由を書く。

## 0. まとめ

| 項目 | 標準 |
|---|---|
| 配信 | Cloudflare Workers の静的アセット（Worker のスクリプトは持たない） |
| URL | `https://<アプリ名>.vantline.workers.dev`。公開したら変えない |
| デプロイ | GitHub Actions。`main` に push すると、この再利用ワークフロー（`deploy-pwa.yml@v1`）が型チェック → テスト → ビルド → `wrangler deploy` |
| 秘密の値 | 各リポジトリの Environment `production` の secrets（`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`） |
| ビルドに埋め込む値 | Environment `production` の Variables（全部ビルドの環境変数になる） |
| キャッシュ | 入口（`/`、`index.html`、`sw.js`、`registerSW.js`、`manifest.webmanifest`）は `no-cache`、`assets/*` は1年・immutable |
| Service Worker | `registerType: 'prompt'`。読み込み中に切り替えない。保険のスクリプトを入れる |
| DB の migration | 本番 DB には手で、push より**先に**流す |
| Node.js | `.node-version` に `22` |

## 1. 配信

- ビルドした静的ファイル（`dist/`）を Cloudflare Workers の静的アセットとして配る。サーバー処理（`wrangler.jsonc` の `main`）は持たない。
- 設定はリポジトリの `wrangler.jsonc`（ひな形：[`templates/wrangler.jsonc`](templates/wrangler.jsonc)）。
  - `assets.directory`：ビルドの出力先（vite なら `./dist`）。
  - `not_found_handling: "single-page-application"`：存在しないパスには `index.html` を返す。
- 画面の切り替えは URL のハッシュ（`#/...`）で行う。サーバー側のルーティングにも Service Worker の `navigateFallback` にも頼らず、`index.html` 1枚でどの画面も開ける。
- 旧 Cloudflare Pages は使わない（Workers の静的アセットが後継）。
- `wrangler` は各リポジトリの `devDependencies` に入れ、その版を使う（CI は `npx --no wrangler deploy` なので、入っていなければ失敗する）。

## 2. URL

- 公開 URL は `https://<アプリ名>.vantline.workers.dev`。`<アプリ名>` は `wrangler.jsonc` の `name`。
- **公開したら変えない。** 端末のデータ（IndexedDB、localStorage、Service Worker）は URL（オリジン）ごとに分かれる。URL を変えると端末にとっては別のアプリになり、ホーム画面のアイコンも入れ直しになる。
- やむを得ず URL を変えるとき（例：Cloudflare Pages の `*.pages.dev` から移すとき）：
  - 端末にしかないデータは、古い URL 側に残ったまま新しい URL からは見えない。移す前に、同期のあるアプリは「送信待ち0件」を、同期のないアプリはバックアップ（書き出し）を、利用者に済ませてもらう。
  - 古い URL はしばらく残し、新しい URL へ案内する。
  - 利用者に、新しい URL で開き直してホーム画面に追加し直すよう伝える。

## 3. デプロイ

### 3.1 流れ

```
main に push（または Actions の画面から workflow_dispatch）
  → .github/workflows/deploy.yml（各リポジトリ。ひな形：templates/deploy.yml）
  → vantline/pwa-standards/.github/workflows/deploy-pwa.yml@v1（environment: production）
      1. 入力と secrets を確かめる（空なら止める）
      2. checkout
      3. （pnpm なら）pnpm を入れる。版は package.json の packageManager
      4. setup-node（.node-version、依存のキャッシュあり）
      5. npm ci / pnpm install --frozen-lockfile
      6. typecheck（スクリプトがあれば）
      7. test（スクリプトがあれば）
      8. Environment の Variables を全部、環境変数に入れる
      9. required-vars が空でないか確かめる（空なら止める）
     10. build
     11. npx --no wrangler deploy
     12. デプロイした URL を job summary に書く
```

- 型チェックとテストが通ったものだけが公開される。
- 実行中のデプロイは途中で止めない。続けて push したら、前のが終わってから次が走る（`concurrency: deploy-<リポジトリ>`、`cancel-in-progress: false`。待っている間にさらに push されたら、待つのは最新の1つだけ）。
- **Cloudflare の GitHub 連携（Workers Builds）は使わない。** 使っていたアプリは、Cloudflare のダッシュボード（Workers → 対象 → Settings → Build）で連携を外してから、この方式に移す。両方あると1回の push で2回デプロイされる。
- 手元から直接出すときは `npm run build` のあと `npx wrangler deploy`（ログインは `npx wrangler login`）。普段は使わない。

### 3.2 各リポジトリに置くもの

| ファイル | ひな形 | 中身 |
|---|---|---|
| `.github/workflows/deploy.yml` | [`templates/deploy.yml`](templates/deploy.yml) | 再利用ワークフローの呼び出し |
| `wrangler.jsonc` | [`templates/wrangler.jsonc`](templates/wrangler.jsonc) | 配信の設定 |
| `public/_headers` | [`templates/_headers`](templates/_headers) | 配信ヘッダー |
| `.node-version` | [`templates/.node-version`](templates/.node-version) | `22` |

`package.json` の scripts：

| script | 必須 | 中身 |
|---|---|---|
| `build` | はい | `dist/` を作る（Service Worker も） |
| `typecheck` | いいえ | 型の検査（`tsc --noEmit` など）。あれば CI で走る |
| `test` | いいえ | テスト。あれば CI で走る。落ちたらデプロイしない |

### 3.3 再利用ワークフローの入力

| input | 既定 | 中身 |
|---|---|---|
| `package-manager` | `npm` | `npm` か `pnpm` |
| `working-directory` | `.` | `package.json`、`.node-version`、`wrangler.jsonc`、ロックファイルがある場所 |
| `environment` | `production` | secrets と Variables を読む Environment |
| `required-vars` | （空） | 空でないことを確かめる Variables の名前。空白区切り |

出力：`url`（デプロイした URL）。

### 3.4 この標準リポジトリの版

- 呼び出し側は `@v1` を使う。`v1` タグは、後方互換を保った変更のたびに新しいコミットへ付け替える。
- 呼び出し側の書き換えが要る変更（入力の名前や意味を変える、必須のものを増やす）は `v2` にする。
- このリポジトリは公開リポジトリにしておく（個人アカウントの別リポジトリから再利用ワークフローを呼ぶため）。秘密の値は置かない。

## 4. Variables と Secrets

すべて**各リポジトリの Environment `production`** に置く（Settings → Environments → production）。
個人アカウントなので Organization secrets は使えない。リポジトリごとに設定する。

### 4.1 Secrets

| 名前 | 中身 |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare の API トークン。テンプレート「Edit Cloudflare Workers」で作り、対象アカウントを vantline のものだけにする |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare のアカウント ID |

- **Environment secrets に置く。Repository secrets には置かない。**
  呼び出し側の `deploy.yml` は `secrets:` に2つの名前を書いて渡すが、呼び出し側のジョブには `environment` がないので、渡る値は空になる。再利用ワークフローのジョブには `environment: production` が付いているので、ジョブの中では Environment secrets の値が使われる。
- 空なら、最初の手順で「Environment production の secrets を確かめる」と出して止まる。このときは Environment secrets を直す。Repository secrets に同じ名前を置いて動かすことはしない（`production` の保護が効かなくなる）。
- 秘密の値やアカウント ID を、リポジトリのファイルに書かない。

### 4.2 Variables

- Environment `production` の Variables は、**全部**ビルドの環境変数になる（再利用ワークフローが `toJSON(vars)` を `GITHUB_ENV` に書き出す）。
  Repository variables も入る（同じ名前なら Environment の値が勝つ）。
- vite でアプリに埋め込む値は `VITE_` で始める（例：`VITE_SUPABASE_URL`、`VITE_SUPABASE_PUBLISHABLE_KEY`）。
  埋め込んだ値はだれでも読めるので、公開されてよい値だけを置く。Supabase の publishable key は公開されてよい（守りは RLS）。secret key は置かない・埋め込まない。
- 未設定のままビルドすると起動時にエラーになる値は、呼び出し側の `required-vars` に並べる。
- 手元のビルドは `.env.local`（コミットしない。ひな形の `.env.example` には名前だけを書く）。

### 4.3 Environment の保護

- Environment `production` の Deployment branches を `main` だけにする（ほかのブランチから production の secrets を使わせない）。
- 個人のリポジトリなので、Required reviewers は付けない（付けると毎回の承認が要る）。

## 5. キャッシュ

`public/_headers`（ひな形：[`templates/_headers`](templates/_headers)）。

| 対象 | 設定 | 理由 |
|---|---|---|
| `/`、`/index.html`、`/sw.js`、`/registerSW.js`、`/manifest.webmanifest` | `Cache-Control: no-cache` | 入口を毎回確かめ、更新がすぐ届くようにする |
| `/assets/*`、`/workbox-*.js` | `public, max-age=31536000, immutable` | ファイル名にハッシュが付くので、中身が変われば名前も変わる |

- Cloudflare には、デプロイした版のファイルしか残らない。古い `index.html` が古い `assets/` を読みに行くと見つからない。これを Service Worker の規約（6章）と保険のスクリプトで扱う。
- Service Worker のプリキャッシュに入れないもの（大きな画像、あとから使うライブラリなど）は、`runtimeCaching` で CacheFirst にする。キャッシュ名を変えるときは、それを参照しているコードもそろえる。

## 6. Service Worker の更新

詳しくは [`sw-update/README.md`](sw-update/README.md)。

- vite-plugin-pwa は **`registerType: 'prompt'`**。`autoUpdate` は使わない。`skipWaiting` を読み込み中に呼ばない。
- 新しい版を確かめるのは、**開いたとき・前面に戻ったとき・開きっぱなしなら1時間ごと**。
- 新しい版に切り替えるタイミング（自動、ホーム画面にいるとき、ボタンを押したとき）は**アプリごとに決めて**、architecture.md に書く。
- `index.html` に**保険のスクリプト**を入れる。古い JS の読み込みに失敗したら、`sessionStorage` の印を使って1回だけ読み込み直す。
- 参考実装：[`sw-update/pwa.ts`](sw-update/pwa.ts)、[`sw-update/index-fallback.html`](sw-update/index-fallback.html)。
- `autoUpdate` から移すときは、最初の1回だけ、アプリを完全に閉じるまで新しい版にならないことがある。

## 7. DB の migration

サーバー側に DB があるアプリ（Supabase など）の決まり。

- **本番 DB への migration は手で、push より先に流す。** CI では流さない。
  - 先に DB を変え、そのあとアプリを出す。逆にすると、新しいアプリが古い DB に書いて失敗する（同期が止まる）。
  - 端末には古い版のアプリがしばらく残る。**migration は古い版のアプリでも動く形にする**（列は足すだけにする、消すのは古い版が届かなくなってから）。
- DB の変更は必ずリポジトリの migration ファイルから行う。ダッシュボードで直接変えない。
- 手順：
  1. 手元で migration を作り、テスト（PGlite など）を通す。
  2. 本番 DB に流す（例：`npx supabase db push`）。
  3. `main` に push してアプリをデプロイする。

## 8. 公開の確かめ方

- Actions のジョブの summary に、デプロイした URL が出る。
- 公開 URL を開き、「このアプリについて」の版やビルド日が新しくなったことを確かめる。
- スマホのホーム画面アプリでは、決めたタイミングで新しい版に切り替わることを確かめる。

## 9. 新しいアプリを標準に乗せる手順

1. `templates/` の4つを置き、`wrangler.jsonc` の `name` と `deploy.yml` の `with:` を埋める。
2. `wrangler` を `devDependencies` に入れる。`package.json` に `build`（と、あれば `typecheck`、`test`）を用意する。
3. Cloudflare で API トークンを作る（テンプレート「Edit Cloudflare Workers」）。
4. GitHub の Settings → Environments で `production` を作り、Deployment branches を `main` だけにして、secrets と Variables を入れる。
5. Cloudflare の GitHub 連携（Workers Builds）を使っていたら外す。
6. Service Worker を [`sw-update/README.md`](sw-update/README.md) に合わせる。
7. CLAUDE.md に [`CLAUDE-snippet.md`](CLAUDE-snippet.md) の節を貼る。
8. `main` に push し、Actions が通って URL が出ることを確かめる。
