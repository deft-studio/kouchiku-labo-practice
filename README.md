# kouchiku-labo-practice

![CI](https://github.com/deft-studio/kouchiku-labo-practice/actions/workflows/ci.yml/badge.svg)

好きなポケモンを1匹選ぶと、AIがそのポケモンを主役にしたパーティーと戦い方の解説を提案するWebツール。個人の練習用（AIが書いたコードを、PRごとにレビューする練習）。

- 企画の背景・設計：[docs/design-spec.md](docs/design-spec.md)
- 実装のハマりどころ：[docs/gotchas.md](docs/gotchas.md)

## 特徴

- 名前の一部（ひらがな・カタカナどちらでも）から、主役のポケモンを選べる
- シングル（3匹選出）とダブル（4匹選出）を選べる
- 選んだポケモンを含む6匹のパーティー（技・持ち物・特性・性格・努力値）と、戦い方の解説を、難しい用語に説明を付けて提案する
- バトル用語を、読み・説明・例つきで引ける用語集

## 技術スタック

| 層                   | 技術                                  |
| -------------------- | ------------------------------------- |
| フロントエンド       | Next.js・shadcn/ui                    |
| バックエンド         | Next.js（APIルート）                  |
| DB                   | なし（ポケモンのデータはJSONのファイル） |
| AI/LLM               | Claude（Anthropic API）               |
| インフラ・デプロイ先 | Vercel                                |
| CI/CD・テスト        | GitHub Actions（チェックの中身は`.github/workflows/ci.yml`）、単体テストはVitest。PRにはClaudeのレビューが自動で付く。公開はVercelのGit連携 |
| その他               | Upstash（Redis。AIの窓口の回数の制限） |

## 開発について

コードはAI（Claude Code）が書き、PRは私がレビューしてからマージする。要件と設計は私が決め、設計書は役を分けたAI（セキュリティ・作る人とテストする人）にレビューさせてから直した。

開発の決まり（AIエージェント向け）は[AGENTS.md](AGENTS.md)。
