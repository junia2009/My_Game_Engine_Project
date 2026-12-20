# STARK ENGINE · MARK I — THE FOUNDRY

ブラウザで3Dの配置と物理実験を繰り返す、STARK ENGINE の最初の試作版です。WebGL 2 が必要です。

## 起動

Node.js 22.12 以上の環境で実行し、ターミナルに表示されるローカルURLを開きます。

```sh
npm ci
npm run dev
```

## 重力を比較する

1. 初期配置の球を選び、重力を 0 にして「1コマ」を押します。球の中心は Y = 4 に留まります。
2. 重力を 9.81 に戻して再生します。画面上部に経過秒と選択中の物体の高さが表示されます。
3. 「編集に戻る」で初期配置を復元します。重力設定は維持されます。今度は 1.62 で再生してみてください。

ドラッグで視点を回転、ホイールやピンチで拡大縮小。物体はクリックまたは一覧から選択します。位置、サイズ、Y軸の回転、反発、色は編集時に変更できます。サイズは球の半径、箱の半幅、円柱の半径と高さの半分です。配置が重なると、開始時に物理演算で押し出されます。

## 構成と制約

- src/main.ts が編集データと操作を管理します。最大100個はUI上の制限です。性能保証値ではありません。
- src/simulation.ts は実験開始時に Rapier の物理世界を組み立て、1/60 秒刻みで進めます。1フレームに追いつく時間を最大0.1秒に制限するため、高負荷時は実時間より遅くなります。床は200m四方です。
- src/viewport.ts は Three.js による表示と物体選択を担当します。右上の数値は短期間の平均FPS、フレーム間隔、描画呼び出し回数です。
- 保存機能は未実装です。再読み込みで編集内容は消えます。AI支援、時間分岐、WebGPU、ゲーム出力は今後の構想です。

## ビルドと検証

```sh
npm run build
npx playwright install chromium
npm test
```

テストは dist のプレビューを起動し、デスクトップ幅とスマートフォン幅の Chromium で操作を確認します。既存ブラウザを使う場合は環境変数 CHROMIUM_PATH に実行ファイルを指定できます。実機の性能測定は別途必要です。

## 技術資料

- [Three.js](https://threejs.org/docs/)
- [Rapier JavaScript](https://rapier.rs/docs/user_guides/javascript/getting_started_js/)
- [Playwright](https://playwright.dev/)
