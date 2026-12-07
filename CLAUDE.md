# Books

読書ログの Web アプリ(PWA)。画面は1つにまとめる(In Progress・Overview・Log・Insights・For You を縦に並べ、右下の「＋ Add Book」でフォームを開く)。すべて作成済みで、公開済み(`https://nyuki1230.github.io/Books/`、GitHub Pages)。おすすめを AI がアプリから直接出す仕組みにするなら、API キーをアプリに入れず、Supabase の Edge Function などサーバー側に置く(費用と手間を先に相談する)。アプリの文言は英語にそろえる。

## 進め方

- 返答は日本語
- 見た目は `design/Revolut.md` に従う(暗いモノクロ。上の補足が元の内容より優先)
  - ダークモードのみ。アクセントは青(`linear-gradient(to right, #1227fd, #6fa0ff)`)。使う場所は `design/Revolut.md` の「アクセント」だけ。文字を載せる場所(ボタンなど)にはグラデーションを使わず、単色 #494fdf に白い文字を使う
  - ボタン・入力欄・タグ・タブはピル型(角丸 9999px)。影は使わず、細い線で区切る
  - フォント: DM Sans(英数字)+ 筑紫A丸ゴシック(日本語。CSS では "Tsukushi A Round Gothic"、Regular と Bold のみ)。入っていない端末向けに Zen Maru Gothic を後ろに置く。見出しは Regular(太字にしない)
  - 筑紫A丸ゴシックが iPhone で表示されるかは未確認。公開後に iPhone の Safari で確かめる(別の丸ゴシックに置き換わる場合は、そのまま使うか、配信方法を相談する。配信には Fontworks のライセンスの確認が必要)
  - 明朝とヒラギノは使わない
  - 元のブランドの名前とロゴは、アプリに入れない
- ビルド不要の HTML・CSS・JavaScript で作る(GitHub Pages でそのまま動く形)
- ファイルの削除と GitHub への公開は、実行前に必ず私に確認する

## データと鍵

- 本のデータは Supabase の `books` テーブルに置く。ログインした本人の行だけ読み書きできる(Row Level Security)
- 本のデータ(JSON)はリポジトリに入れない。書き出したJSONは、このフォルダの外(`../../Data/`)に置く
- アプリに入れてよい Supabase の値は、Project URL と publishable key(`sb_publishable_`)だけ
- secret key(`sb_secret_`)は、アプリにもリポジトリにも、チャットにも入れない

## ファイル構成

- `index.html` / `style.css` / `app.js`: 画面と動き(ビルド不要。Supabase は CDN の ES モジュールで読む)
- `config.js`: Supabase の Project URL と publishable key だけを入れる
- `manifest.webmanifest` / `sw.js` / `icons/`: ホーム画面に置くための設定(画面の部品だけ控える。本のデータは控えない)
- `sql/books.sql`: Supabase で実行済みの SQL の控え(books テーブル)
- `sql/recs.sql` / `sql/recs-write.sql`: For You の `recs` テーブルと、アプリから書き込むための権限の SQL
- `design/`: デザインの決めごと(`Revolut.md` のみ。モックは整理済み)

## ログイン

- メールアドレスとパスワードで入る(`signInWithPassword`)。メールは送らないので、SMTP の設定は要らない
- ユーザーは Supabase の画面(Authentication → Users → Add user、Auto Confirm User にチェック)で、本人が作る。アプリに新規登録の画面はない
- ユーザーを作ったら、Allow new users to sign up を OFF にする
- パスワードはパスワード管理アプリで作って保存する。チャットやファイルには書かない

## books テーブル

`id`(text)、`user_id`、`title`、`author`、`genre`、`series`、`started_on`、`finished_on`、`format`、`rating`(1〜5)、`pages`、`memo`、`created_at`、`updated_at`

- JSON の取り込みでは、空文字を `null` にし、`rating` と `pages` を数値にする
- 同じ `id` は二重に入れない
- 並び順: 開始日の新しい順、次に読了日の新しい順

## 計算と入力のルール

- 読書中: 読了日(Finished)が空欄の本は、読書中(In Progress)として扱う
- 年の区分: 読了日の年で数える。読書中の本は、年ごとの集計とグラフに含めない
- Pages Read: 読了した本のページ数の合計。ページ数が空欄の本は 0 として扱う
- 評価(Rating)は 1〜5。空欄は未評価(Not Rated)
- Title と Author は必須。空欄なら保存せず、エラーを出す
- 読了日が開始日より前なら、保存せず、エラーを出す
- 文字の欄(Title・Author・Genre・Series・Memo)の全角の括弧は、半角に直して保存する
- Format は Paper / Kindle / Audible / Other。既定は Paper
- ジャンルは色分けせず、文字のラベルで示す
- 背表紙の表示(本棚風の画面)は作らない

## For You

- 中身は Supabase の `recs` テーブル(1人1行、JSON)。アプリの「Update For You」に、Claude が作った JSON を貼って保存する
- JSON の形: `{"items": [{"title", "author", "genre", "reason"}], "facts": ["..."]}`。items が Picks、facts が What I noticed として出る
- おすすめの冊数に制限はない(内容に合わせて決める)。ログにある本と、過去におすすめした本は除く
- 推測は推測として書く。推測(My guesses)はアプリには表示しない

## 公開

- GitHub: `NYuki1230/Books`(Public)。`design/` と `.claude/` は公開しない(`.gitignore`)
- 変更したら、コミットして GitHub Desktop で Push する。1〜2分で反映される
- コミットの名前とメールは、GitHub の noreply アドレス(このリポジトリの設定)
