# Books

読書ログの Web アプリ(PWA)。画面は1つにまとめる(Reading・Overview・Log・Insights・For You を縦に並べ、右下の「＋ Add Book」でフォームを開く)。Reading・Overview・Log・フォーム・Insights は作成済みで、公開済み(`https://nyuki1230.github.io/Books/`、GitHub Pages)。For You は、あとで足す(おすすめを AI で出すなら、API キーをアプリに入れず、Supabase の Edge Function などサーバー側に置く)。アプリの文言は英語にそろえる。

## 進め方

- 返答は日本語
- 見た目は `design/Revolut.md` に従う(暗いモノクロ。上の補足が元の内容より優先)
  - ダークモードのみ。アクセントは青(`linear-gradient(to right, #1227fd, #6fa0ff)`)。使う場所は `design/Revolut.md` の「アクセント」だけ。文字を載せる場所(ボタンなど)にはグラデーションを使わず、単色 #494fdf に白い文字を使う
  - ボタン・入力欄・タグ・タブはピル型(角丸 9999px)。影は使わず、細い線で区切る
  - フォント: DM Sans(英数字)+ 筑紫A丸ゴシック(日本語。CSS では "Tsukushi A Round Gothic"、Regular と Bold のみ)。入っていない端末向けに Zen Maru Gothic を後ろに置く。見出しは Regular(太字にしない)
  - 筑紫A丸ゴシックが iPhone で表示されるかは未確認。公開後に iPhone の Safari で確かめる(別の丸ゴシックに置き換わる場合は、そのまま使うか、配信方法を相談する。配信には Fontworks のライセンスの確認が必要)
  - 明朝とヒラギノは使わない
  - 元のブランドの名前とロゴは、アプリに入れない
  - モックは `design/dark-preview-mono.html`(見た目の基準)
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
- `sql/books.sql`: Supabase で実行済みの SQL の控え
- `design/`: デザインの資料とモック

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

## 公開

- GitHub: `NYuki1230/Books`(Public)。`design/` と `.claude/` は公開しない(`.gitignore`)
- 変更したら、コミットして GitHub Desktop で Push する。1〜2分で反映される
- コミットの名前とメールは、GitHub の noreply アドレス(このリポジトリの設定)
