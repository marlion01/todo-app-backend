# Todo Sharing App - Backend Development Guide

## プロジェクト概要

このプロジェクトは、チームでTodoを共有・管理できるWebアプリケーションのバックエンドAPI部分です。Cloudflare WorkersとSupabaseを使用してスケーラブルなサーバーレスAPIを提供します。

## 開発環境セットアップ

### 必要なツール
- Node.js 18+
- pnpm (パッケージマネージャー)
- Supabase CLI
- Wrangler CLI (Cloudflare Workers)

### 環境変数設定
```bash
# .env.local.template を .env.local にコピーして設定
cp .env.local.template .env.local
```

### Supabase ローカル開発
```bash
# Supabaseローカル環境起動
npx supabase start

# データベースマイグレーション適用
npx supabase db reset

# TypeScript型定義生成
npx supabase gen types typescript --local > src/types/database.ts
```

## アーキテクチャ

### 技術スタック
- **Runtime**: Cloudflare Workers
- **Framework**: Hono.js
- **Database**: Supabase (PostgreSQL)
- **Authentication**: Supabase Auth (Google, Apple OAuth)
- **TypeScript**: 完全型安全
- **Security**: Row Level Security (RLS)

### データベース設計
- `users` - ユーザー情報（OAuth対応）
- `workspaces` - チームワークスペース
- `workspace_members` - メンバー管理（ロール・権限）
- `todos` - Todo項目（優先度、タグ、アサイン）
- `todo_assignees` - Todo担当者（多対多）
- `todo_attachments` - 添付ファイル
- `todo_comments` - コメント機能

## Git ブランチ戦略

このプロジェクトは[REPO.md](../../REPO.md)で定義されたブランチ戦略に従います。

### Backend Repository ブランチ構成

```
main              # 本番API (Cloudflare Workers)
├─ develop        # ステージングAPI
├─ feature/auth-*         # 認証システム
├─ feature/websocket-*    # WebSocket機能
├─ feature/workspace-*    # ワークスペースAPI
├─ feature/notification-* # 通知システム
├─ feature/migration-*    # DB マイグレーション
├─ bugfix/api-*          # API バグ修正
├─ release/v1.0.0        # リリース準備
└─ hotfix/security-*     # セキュリティ修正
```

### 開発フロー

#### 1. 新機能開発開始
```bash
# 最新のdevelopブランチに切り替え
git checkout develop
git pull origin develop

# 機能ブランチ作成（命名規則に従う）
git checkout -b feature/workspace-creation
```

#### 2. 開発・コミット
```bash
# 開発作業...
git add .
git commit -m "feat: implement workspace creation API"

# 定期的にpush
git push origin feature/workspace-creation
```

#### 3. プルリクエスト作成
- GitHub でPR作成
- ターゲット: `develop` ブランチ
- レビュー承認必須（最低1名）
- CI/CDチェック通過必須

#### 4. マージ後のクリーンアップ
```bash
git checkout develop
git pull origin develop
git branch -d feature/workspace-creation
```

### ブランチ命名規則

- **feature/**：新機能開発
  - `feature/auth-oauth-providers` - OAuth プロバイダ実装
  - `feature/workspace-permissions` - ワークスペース権限
  - `feature/todo-real-time` - リアルタイム更新
  
- **bugfix/**：バグ修正
  - `bugfix/api-auth-token-refresh` - トークン更新修正
  - `bugfix/api-workspace-member-query` - メンバー取得修正
  
- **hotfix/**：緊急修正（mainブランチから作成）
  - `hotfix/security-sql-injection` - SQLインジェクション修正
  - `hotfix/critical-auth-bypass` - 認証回避修正

### リリースサイクル
- **頻度**: 1週間 (API最優先)
- **CI/CD**: Cloudflare Workers → 段階的ロールアウト
- **デプロイ**: `main` ブランチへのマージで自動デプロイ

## 開発ルール

### 必須作業フロー
1. **作業開始前**: 必ず `develop` ブランチから新規ブランチ作成
2. **機能完成後**: プルリクエスト作成（レビュー必須）
3. **マージ前**: CI/CDチェック・テスト通過確認
4. **マージ後**: 不要ブランチの削除

### コード品質
- TypeScript strict mode 必須
- ESLint・Prettier による統一フォーマット
- テストカバレッジ80%以上維持
- API仕様書（OpenAPI）の更新

### セキュリティ
- 全APIエンドポイントで認証チェック
- Row Level Security (RLS) ポリシー適用
- 入力値バリデーション必須
- 機密情報のログ出力禁止

## API エンドポイント設計

### 認証系 (`/auth`)
- `POST /auth/register` - ユーザー登録
- `POST /auth/login` - ログイン
- `GET /auth/google` - Google OAuth開始
- `GET /auth/apple` - Apple OAuth開始
- `GET /auth/callback` - OAuth コールバック
- `GET /auth/me` - ユーザー情報取得
- `POST /auth/logout` - ログアウト
- `POST /auth/refresh` - トークン更新

### ワークスペース系 (`/workspaces`)
- `GET /workspaces` - ワークスペース一覧
- `POST /workspaces` - ワークスペース作成
- `GET /workspaces/:id` - ワークスペース詳細
- `PUT /workspaces/:id` - ワークスペース更新
- `DELETE /workspaces/:id` - ワークスペース削除

### Todo系 (`/todos`)
- `GET /workspaces/:id/todos` - Todo一覧
- `POST /workspaces/:id/todos` - Todo作成
- `GET /todos/:id` - Todo詳細
- `PUT /todos/:id` - Todo更新
- `DELETE /todos/:id` - Todo削除

## 本番デプロイ

### Cloudflare Workers設定
```bash
# 本番環境デプロイ
npm run deploy

# ステージング環境デプロイ  
npm run deploy:staging
```

### 環境変数管理
- 本番: Cloudflare Workers Environment Variables
- ステージング: Cloudflare Workers Preview Environment
- 開発: `.env.local` ファイル

## トラブルシューティング

### よくある問題
1. **Supabase接続エラー**: 環境変数とローカル環境の確認
2. **型エラー**: `npm run type-gen` で型定義再生成
3. **認証エラー**: JWTトークンの有効期限確認
4. **マイグレーションエラー**: `npx supabase db reset` でリセット

### デバッグコマンド
```bash
# ローカルサーバー起動（ホットリロード）
npm run dev

# 型チェック
npm run type-check

# リンター実行
npm run lint

# テスト実行
npm run test
```

## コントリビューション

1. Issueで機能要求・バグ報告
2. 適切なブランチで開発
3. プルリクエスト作成
4. コードレビュー対応
5. マージ後の動作確認

---

**重要**: 常に最新の `develop` ブランチから作業を開始し、適切なブランチ命名規則に従ってください。