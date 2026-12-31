# v0.8.14: 画像イベントの端末間同期と照合整理

- 同じアカウントの既存の非公開保存先 `eventPlannerV06/$uid` に `ocrSyncV1` を追加（既存のJSON文字列形式・DBルールを変更しない）。公式イベント、ランク計画、参加予定、備考、公開カタログは変更しない。
- 最初に画像を取り込んだPCで、同期の設定 > 画像OCRイベントの端末間同期 > 画像イベントの共有を開始。すべての保存済み月・区分を取り込む。他端末は同じアカウントでログインすると自動取得。
- 端末の既存行と共有済み行を統合し、端末別の確認済み基準から差分をトランザクションで反映。初回移行時の空の端末がクラウドの既存行を消さない。別端末で同時に変更された異なる行も保持する。元画像・生OCRテキスト・未読行・サンプルはクラウド同期しない。
- 公式保存後に、仮名（例 IRIAM×???）と開催開始・終了日・ランク範囲・形式が一致する公式イベントが一意で、同じ枠の競合OCR行・登録済み参加予定がなければ、仮名をイベント一覧・月間照合の通常表示から自動的に除外する。
- 公式イベントの取り込み漏れを区別できない一般の未照合行は自動削除しない。公式と期間・ランクが重なる候補は月間照合で選択・一括整理。整理済み一覧から復元できる。元のOCR表・元画像・参加予定は残す。整理状態は本人の端末間で共有する。
- 画像OCRの行は公式情報と区別し、公開予測用の公式イベントカタログには含めない。

## Tests
`node --test test/ocr-sync.test.cjs` — 3-way merge and reconciliation eligibility.
`CHROMIUM_PACKAGE=/path/to/@sparticuz/chromium/build/index.js node test/ocr-browser.cjs` — from repo root, with Playwright and @sparticuz/chromium installed (or omit CHROMIUM_PACKAGE for package import). Two independent browser contexts, fake Firebase in local HTTP server, all external requests blocked, PC migration across months, mobile display, official import, placeholder cleanup, manual cleanup/restore, add/remove and reload; no production writes.
