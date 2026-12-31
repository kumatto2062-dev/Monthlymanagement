# v0.8.15 ランク目標の進捗表示

- 管理カレンダーと計画一覧上部に「キープ（12pt）」・「アップ（18pt）」の残りポイントを並べて表示。到達状況、進捗バー、現在の合計、残り集計日数、スキパ残数をまとめる。S3はアップ対象なし。
- 当日の実績未入力時は当日開始時の計算値と予定反映後の不足値を分ける。実績（0を含む）入力済みの場合は実績を優先。過去に実績未入力日があれば計画を含むことを明示する。
- 日別編集画面でも計画・実績を選択するたびに残りポイントをライブ更新。判定日は確定前の同一集計期間の合計と判定を表示する。
- 既存のランク判定、計画、OCR同期、公式連携、Firebaseの保存・公開用HTML・ライバー向け保存HTMLを変更しない。計画一覧の管理画面上部のみカードを追加。

## 検証
`node --test test/rank-progress.test.cjs test/ocr-sync.test.cjs test/ocr-week-flow.test.cjs`
`CHROMIUM_PACKAGE=/path/to/@sparticuz/chromium/build/index.js node test/rank-progress-browser.cjs`
`CHROMIUM_PACKAGE=/path/to/@sparticuz/chromium/build/index.js node test/ocr-browser.cjs`

ブラウザ検証は架空データとローカルサーバーを用い、本番DBには接続しない。320〜1280pxで表示、実績0、S3、日別編集と保存、共有・公開非表示、既存OCR同期を確認。
