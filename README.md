# 🎬 マイメディアビューア

PC の好きなフォルダにある **動画・画像をブラウザで再生**できる Web アプリです。
GitHub Pages（無料の静的ホスティング）で公開し、**GitHub アカウントでログイン**して使えます。

- ファイルはネットにアップロードされません。あなたのブラウザの中だけで読み込んで再生します。
- 対応ブラウザ：**Chrome / Edge**（フォルダ読み込みに必要な機能を使うため）

---

## 仕組み（かんたんな説明）

| やりたいこと | 使う技術 |
| --- | --- |
| PC のフォルダを読む | ブラウザの File System Access API（最初に1回フォルダを選ぶ） |
| GitHub でログイン | Firebase Authentication（GitHub ログイン機能を借りる） |
| 公開 | GitHub Pages（静的サイト） |

> GitHub Pages だけでは GitHub ログインは完結できません（秘密鍵を扱うサーバーが必要なため）。
> そこで、無料の **Firebase Authentication** にログイン処理を任せています。

---

## セットアップ手順

### 1. Firebase プロジェクトを作る
1. https://console.firebase.google.com/ にアクセスし、「プロジェクトを追加」。
2. 左メニューの **Authentication** → 「始める」。
3. 「Sign-in method」タブ → **GitHub** を選んで「有効にする」。
4. 表示される **コールバック URL**（`https://xxxx.firebaseapp.com/__/auth/handler`）をコピーしておく。

### 2. GitHub 側で OAuth アプリを作る
1. GitHub → Settings → Developer settings → **OAuth Apps** → 「New OAuth App」。
2. 入力内容：
   - Application name：好きな名前
   - Homepage URL：`https://あなたのユーザー名.github.io/media-viewer/`
   - **Authorization callback URL**：手順1でコピーした Firebase のコールバック URL
3. 作成後に表示される **Client ID** と、「Generate a new client secret」で作る **Client Secret** を、
   Firebase の GitHub 設定画面（手順1-3）に貼り付けて保存。

### 3. 公開ドメインを Firebase に許可
- Firebase → Authentication → **Settings** → 「Authorized domains」に
  `あなたのユーザー名.github.io` を追加。

### 4. このアプリに Firebase の設定を書き込む
- `firebase-config.js` を開き、Firebase コンソールの
  「プロジェクトの設定 ⚙ → マイアプリ → 構成」に表示される値をコピーして貼り付ける。
- 自分だけ使いたい場合は `allowedGithubUsers` に自分の GitHub ユーザー名を入れる（任意）。
  例：`export const allowedGithubUsers = ["your-github-id"];`

### 5. GitHub Pages で公開
1. GitHub で `media-viewer` という名前のリポジトリを作る。
2. このフォルダの中身をすべて push する。
3. リポジトリの Settings → **Pages** → Source を「Deploy from a branch」、ブランチを `main` / `/ (root)` に。
4. 数分後、`https://あなたのユーザー名.github.io/media-viewer/` で公開されます。

---

## 使い方
1. 公開した URL を **Chrome か Edge** で開く。
2. 「GitHub でログイン」。
3. 「📂 フォルダを選択」で見たいフォルダを選ぶ（サブフォルダも自動で読み込みます）。
4. サムネをクリックすると全画面で再生。`←` / `→` で前後、`Esc` で閉じる。
5. 次回からは「↩ 前回のフォルダを開く」でワンクリック復元。

---

## ローカルで試す
`file://` で直接開くと一部機能が動かないため、簡易サーバーで開いてください。

```bash
# Python が入っていれば
python -m http.server 8000
# → http://localhost:8000 を Chrome / Edge で開く
```

> ローカルで GitHub ログインまで試す場合は、Firebase の Authorized domains に
> `localhost` を追加してください（通常は最初から入っています）。

---

## 注意点
- **対応ブラウザは Chrome / Edge**。Firefox / Safari はフォルダ読み込み機能に未対応です。
- `.mkv` や `.mov` は中のコーデックによってはブラウザで再生できないことがあります
  （`.mp4` (H.264) が最も確実です）。
- 静的サイトのログインは「入口の鍵」です。各ユーザーが見るのは自分の PC のファイルなので、
  ログインは「アプリを使える人を制限する」目的のものです。
