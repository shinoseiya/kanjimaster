# 物語漢字ドリル

小学校1〜6年の漢字を、オリジナルの短い場面を読みながら書くPWAです。各学年5問、全30問を収録しています。アプリの実行にビルド、外部API、アカウントは不要です。

## ローカルで開く

Python 3のある環境で、このフォルダーを開いて実行します。

```sh
python -m http.server 8000 --bind 127.0.0.1
```

ブラウザで [http://localhost:8000/](http://localhost:8000/) を開きます。WindowsでPython Launcherを使う場合は `py -3` でも起動できます。HTTPSまたはlocalhostでService Workerが動きます。別端末からPCのLANアドレスで確認する場合はHTTPSが必要です。

## 学習のしかた

1. 学年を一つ以上選び、出題数とモードを決めます。「全学年」で1〜6年をまとめて選べます。件数は条件に合う問題数までです。
2. 下線部を紙または手書きマスに書きます。紙で学習する場合は、ホームで「手書きマスを使う」のチェックを外せます。
3. ヒントを押すと、漢字ごとに上3分の1、次に上半分が見えます。送り仮名はそのまま見えます。
4. ○か×を押すと正解の文が出ます。書いた字を見くらべ、必要なら○×を押し直して「次の問題」へ進みます。
5. 結果画面から間違えた問題やヒントを使った問題を復習できます。同じ条件で挑戦すると、直前のセットに含まれなかった問題が先に選ばれ、足りない場合は直前のセットの問題も出ます。

苦手優先は、直近の判定がD（不正解）、C（第2ヒントで正解）、B（第1ヒントで正解）、未判定・未出題、A（ヒントなし正解）の順です。順位が同じ場合はランダムです。「間違えたことのある問題」と「ヒントを使ったことのある問題」は過去の履歴全体を使います。

記録はブラウザ内のIndexedDBに保存します。出題、ヒント、判定をその時点で保存し、判定を訂正すると同じ出題記録を書き換えます。日付と学習時間を含む学習履歴は、回答した問題があるセッションを結果画面まで進めるか「学習を終える」で確定します。アプリを閉じた場合の再開はホームからです。端末移行には「学習記録」のJSON書き出しと読み込みを使います。読み込みは確認後に端末の学習記録を置き換えます。

## 公開する

### GitHub Pages

このフォルダーの中身を、`.nojekyll` を含めてリポジトリ直下、または公開ブランチの `docs/` に配置します。GitHubの **Settings → Pages → Build and deployment** で **Deploy from a branch** を選び、ブランチと配置先（`/ (root)` または `/docs`）を指定します。パスは相対指定なので、プロジェクトサイトのサブディレクトリでも利用できます。[GitHub公式手順](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

### Cloudflare Pages

Cloudflareの **Workers & Pages** でPagesの **Direct Upload** を選び、このフォルダーをアップロードします。`index.html` が公開ルートになるように指定します。ビルドは不要です。[Cloudflare公式手順](https://developers.cloudflare.com/pages/get-started/direct-upload/)

## スマートフォンのホーム画面に追加する

公開後のHTTPS URLを端末で開きます。

- **iPhone・iPad（Safari）** — 共有メニューで「ホーム画面に追加」を選びます。「ウェブアプリとして開く」が表示されたらオンにして、「追加」を押します。[Apple公式手順](https://support.apple.com/ja-jp/guide/iphone/iphea86e5236/27/ios/27)
- **Android（Chrome）** — アドレスバー右の「︙」からインストールの項目を開き、「インストール」を押します。[Google公式手順](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=ja)

追加したアイコンからオンラインで開き、「オフラインで使えます。」と表示されると、通信なしでも学習できます。

## 問題を追加する

`data/grade1.json` 〜 `data/grade6.json` は学年ごとのJSON配列です。各行ではなく、配列の要素としてオブジェクトを追加します。IDは全学年で一意な `K` と6桁以上の数字にします。既存問題のIDは、並べ替えや誤字修正の際も維持します。別の問題に差し替える場合は新しいIDを割り当てます。

| キー | 内容 |
| --- | --- |
| `id`, `grade` | 永続ID、対象漢字の最高配当学年 |
| `kanji` | 正解に含む漢字を重複させずに並べた配列 |
| `word`, `reading`, `partOfSpeech` | 語の基本形、基本形の読み、品詞または語句の種類 |
| `sentenceBefore`, `sentenceAfter` | 対象部分の前後。文頭・文末なら空文字も可能 |
| `question`, `answer` | 文中で使う形の仮名表記と漢字表記。送り仮名を含める |
| `alternativeAnswers` | 別の正解表記の配列。なければ `[]` |
| `category` | 例文のジャンル |

出題文は `sentenceBefore + question + sentenceAfter`、正解文は `sentenceBefore + answer + sentenceAfter` です。複数学年の漢字が入る場合は最も高い配当学年のファイルに入れます。`data/kanji-grades.json` は配当の検証用です。[文部科学省の配当表](https://www.mext.go.jp/a_menu/shotou/cs/1319951.htm)・[平成29年告示の変更点（PDF）](https://www.mext.go.jp/content/20220606-mxt_kyoiku02-100002607_002.pdf#page=22)

## 更新と検証

問題データまたはアプリを更新したら、`sw.js` のキャッシュバージョンを変更し、同じ公開元・パスに全ファイルを配置します。新しいキャッシュの準備ができると更新案内を表示します。開いているアプリ画面をすべて閉じ、少し待って開き直すと反映します。公開元とパスを維持すると、以前の学習記録を引き継ぎます。

Node.jsでデータ検証と自動テストを実行できます。依存パッケージのインストールは不要です。

```sh
node validate.mjs
node --test test/core.test.mjs
```

## ファイル構成

- `index.html`、`style.css` — ホーム、出題、結果、記録とレスポンシブスタイル
- `js/app.js` — 画面遷移と学習フロー
- `js/quiz.js`、`js/hint.js`、`js/handwriting.js` — 問題検証・選択、部分表示、手書き
- `js/storage.js`、`js/statistics.js` — 端末内保存と集計
- `data/` — 学年ごとの問題と配当表
- `manifest.json`、`sw.js`、`icons/` — PWAとオフラインキャッシュ
- `validate.mjs`、`test/` — 問題データ検証と自動テスト

漢字の表示には端末の日本語フォントを使います。ヒントの見え方には端末のフォントによる差があります。追加のヒント方向は `js/hint.js` のマスク定義から拡張できます。


## 確認済みの動作

- Node.jsで問題30件と配当表を検証し、自動テスト4件が通過しました。問題追加、重複ID・必須項目・学年の検証、出題順、判定訂正、バックアップを確認しました。
- WindowsのChromeで幅390pxのタッチ環境を再現し、学年別出題、下線、単漢字・複数漢字・送り仮名付きの2段階ヒント、手書きと一画戻し、正解表示後の筆跡保持、判定訂正、復習を確認しました。
- サブディレクトリで、オフライン時の再読み込みと出題、IndexedDBの記録保持、JSON書き出し・初期化・読み込みを確認しました。
- 学習中に更新版を検出しても画面が継続し、アプリ画面を閉じて開き直したあとに追加問題と既存記録が読み込まれることを確認しました。
- iPhone・iPad・Androidの実機でのインストール、端末ごとの字体、実際のタッチペンによる操作は未確認です。



