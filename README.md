# pwa-standards

vantline の PWA（GTD、flag-signal、blindfolded、cub-scouts）が共通で使う、配信とデプロイの標準。
Cloudflare Workers の静的アセットで配信し、GitHub Actions でデプロイする。

| ファイル | 中身 |
|---|---|
| [`STANDARD.md`](STANDARD.md) | 標準の全文（配信、URL、デプロイ、Variables と Secrets、キャッシュ、Service Worker、DB の migration） |
| [`.github/workflows/deploy-pwa.yml`](.github/workflows/deploy-pwa.yml) | 再利用ワークフロー（型チェック → テスト → ビルド → `wrangler deploy`） |
| [`templates/`](templates/) | 各リポジトリに置くひな形（`deploy.yml`、`wrangler.jsonc`、`_headers`、`.node-version`） |
| [`sw-update/`](sw-update/) | Service Worker の更新の規約、参考実装（`pwa.ts`）、保険のスクリプト（`index-fallback.html`） |
| [`CLAUDE-snippet.md`](CLAUDE-snippet.md) | 各アプリの CLAUDE.md に貼る「配布の規約」 |
| [`.github/workflows/lint.yml`](.github/workflows/lint.yml) | actionlint |

## 使い方

各アプリの `.github/workflows/deploy.yml`：

```yaml
jobs:
  deploy:
    uses: vantline/pwa-standards/.github/workflows/deploy-pwa.yml@v1
    with:
      package-manager: pnpm
      required-vars: VITE_SUPABASE_URL VITE_SUPABASE_PUBLISHABLE_KEY
    secrets:
      CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
      CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
```

secrets と Variables は、各リポジトリの Environment `production` に置く。乗せ方の手順は [`STANDARD.md`](STANDARD.md) の9章。

## 版

呼び出し側は `@v1` を使う。後方互換の変更は `v1` タグを付け替え、呼び出し側の書き換えが要る変更は `v2` にする。
