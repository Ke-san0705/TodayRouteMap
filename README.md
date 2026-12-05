# 今日の路線図（TodayRouteMap）

全員が同じお題で遊ぶ日替わり路線パズルです。駅をつないで電車を走らせ、乗客を目的地まで届けます。

## 遊び方

現在は、タイトル画面の「プレイ」から仮のプレイ画面に進み、「タイトルへ戻る」で戻れます。

本実装では、指やマウスで駅をつないで最大3本の路線を引きます。電車が路線を往復し、乗客を目的の記号の駅に届けるとスコアが入ります。駅の混雑が一定時間続くとゲーム終了です。

## 開発の始め方

CI と同じ Node.js 24 を推奨します。

```sh
npm ci
npm run dev
```

開発サーバーを起動したら `http://localhost:5173/TodayRouteMap/` を開きます。

```sh
npm test       # Node.js の組み込みテストランナー
npm run lint   # ESLint
npm run build  # TypeScript の型チェックと Vite の本番ビルド
npm run preview
```

ビルドした静的ファイルは `dist/` に出力されます。プレビューは既定で `http://localhost:4173/TodayRouteMap/` です。GitHub Pages 用に Vite の `base` を `/TodayRouteMap/` に設定しています。

- [設計書 v0.1](docs/design/design-v0.1.md)
- [デザイン規約とパレット](DESIGN.md)
