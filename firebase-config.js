// ===== Firebase の設定 =====
// 下の値を、自分の Firebase プロジェクトの設定に置き換えてください。
// （Firebase コンソール → プロジェクトの設定 ⚙ → マイアプリ → SDK の設定と構成 → 「構成」）
//
// ※ ここに書く値はすべて「公開してよい」値です（秘密鍵ではありません）。
//    GitHub の Client Secret は Firebase コンソール側に入れるので、ここには書きません。
export const firebaseConfig = {
  apiKey: "AIzaSyCeCaJhQysPaWoGf5baa49290SBHuF5g3c",
  authDomain: "media-viewer-952e2.firebaseapp.com",
  projectId: "media-viewer-952e2",
  storageBucket: "media-viewer-952e2.firebasestorage.app",
  messagingSenderId: "101526976573",
  appId: "1:101526976573:web:ea20a764dc1116c1b09254",
};

// ===== ログインを許可する GitHub ユーザー名（任意）=====
// 空の配列 [] にすると「GitHub アカウントを持つ人なら誰でも」ログインできます。
// 現在はあなた（fukuda-A-HU）専用に設定しています。
// ・他の人にも使わせたい場合は "他のID" を追加してください（例: ["fukuda-A-HU", "friend-id"]）。
// ・誰でも許可したい場合は空配列 [] にしてください。
// ・大文字小文字は区別しません。
export const allowedGithubUsers = ["fukuda-A-HU"];
