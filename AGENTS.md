# 開発の決まり（AIエージェント向け）

パスは、リポジトリの直下からの位置で書く。

## 進め方
- 推測しない：仕様・接続先・APIの使い方は、設計書・コード・公式の文書で確かめてから書く。確かめられなければ止まって人に聞く
- おかしいと気づいたら、その場で止まって人に報告する。勝手に別の手段や代わりの実装に切り替えない
- シンプルに作る：頼まれたことに要るものだけを作る。頼まれていない機能・設定の切り替え、1回しか使わない共通化、起こりえない場合のエラー処理を足さない。もっと簡単なやり方があれば、作る前に人に言う
- 必要な所だけ変える：頼まれた変更に要る所だけを直す。周りのコードの書き方の直し・整理を、ついでにしない。関係ない所の不具合や使われていないコードに気づいたら、直したり消したりせず人に報告する（自分の変更で使われなくなったものは消す）
- モック・スタブはテストの中だけで使う。本番のコードに置かない。エラーを握りつぶして、動いているように見せない
- 土台から積む：ポケモンのデータ（JSONのファイル）と外部（Claude API・Upstash）とのつながりを先に作り、本物で動くことを確かめてから、その上に画面を作る
- 1つの部品には1つの役割だけ。判定・計算（候補の検索・入力の確かめ・AIの返事の合格の基準・回数の制限）は`lib/`、AIを呼ぶ所は`lib/`の中の1か所だけ、画面は`app/`・`components/`、データを作るスクリプトは`scripts/`に分ける
- 1文で言える小さい変更（文言・色・明らかな不具合の直し等）は、計画やタスク分割を飛ばして直してよい。仕様・データの形・権限が変わるものは、先に`docs/tasks.md`にタスクを書く

## 完了の基準
- 判定・計算などのロジックは、テストを先に書き、そのテストが通ることを完了とする
- 変更のたびに、全テスト・lint・型チェック・ビルド（`npm test`・`npm run lint`・`npm run typecheck`・`npm run build`）を流す。成否は出力の最後の行ではなく、終了コードで確かめる
- 画面を変えたら、AIが自分でブラウザで開いて確かめ、スクリーンショットをPRに貼る（ログインが要る画面は、人に確認の手順を伝える）
- PRを作ると、ClaudeのレビューがGitHubで自動で付く（`.github/workflows/claude-review.yml`）。直すのは、正しさ（不具合・セキュリティ）と要件に関わる指摘だけ。好みの指摘は直さなくてよい。直した後にもう一度見てほしい時は、PRに`@claude`と書く
- レビューでは、コードと資料の食い違いも見る。下の「いつ何を直すか」に沿って資料を直し、直した資料をPRに書く

## セキュリティ
- AIの窓口には、回数の制限（Upstashにつながらない時は止める）と、決まった値だけを通す入力の確かめを必ず付ける。AIの出力は画面にただの文字として表示するだけで、保存や外部への送信をさせない
- AnthropicとUpstashの鍵は、サーバー側だけで使い、ブラウザに出さない（`NEXT_PUBLIC_`で始まる名前にしない）。エラーをまるごとログに出さない
- 秘密の値（鍵・トークン）を、コード・ログ・PRに出さない。秘密のファイル（`.env*`・`.dev.vars*`・`*.pem`）をコミットしない
- 機密情報・個人情報（本当の氏名・住所・年収・資産・会社名など）を、コード・コメント・テストデータ・資料・PR・コミットメッセージ・スクリーンショットに書かない（リポジトリの公開・非公開を問わない）

## このリポジトリの資料
| 資料 | 書くこと |
| --- | --- |
| `docs/design-spec.md` | なぜ作るか・誰向けかと、今の姿（機能・権限・技術を選んだ理由・やらないこと） |
| `docs/tasks.md` | やること（唯一の置き場。将来やるかもしれないことは「後でやること」） |
| `docs/decisions/` | 後から変えるのが大変な判断 |
| `README.md` | 見せるための紹介（特徴・技術・公開URL・スクリーンショット） |
| `scripts/` | アプリ本体以外のスクリプト（ポケモンのデータを作るものなど） |

## いつ何を直すか
| こんな変更をした時 | 直す資料 |
| --- | --- |
| 機能・画面・データの形・権限が変わった | `docs/design-spec.md`（画面の決まりなら`docs/ui-rules.md`） |
| 後から変えるのが大変な判断をした（DB・ログインの方式・公開先・中心のライブラリなど） | `docs/decisions/`に新しい記録を足す。前の記録は書き換えず、置き換えられたことだけ書く |
| 目的・対象が変わった | `docs/design-spec.md`の「なぜ・誰向け」 |
| 将来やるかもしれないことが増えた・変わった | `docs/tasks.md`の「後でやること」 |
| タスクが終わった | `docs/tasks.md`の見出しを1行＋PRのリンクに縮める（完了条件の全文はPRの本文に残す） |
| やることが増えた | `docs/tasks.md`（Issueは受付の箱。やると決めたらtasksへ移してIssueを閉じる） |
| 実装でハマった | `docs/gotchas.md`（無ければ作る） |
| 実機・実地で技術を確かめた | `docs/tech-check.md` |
| 異常が起きた | 何が起きて何をしたかを、直したPRの本文に書く（影響が大きい事故は、直した後に`docs/postmortems/`へ振り返りを書く。手順は`_infra/runbooks/`） |
| 特徴・技術・公開URL・見た目が変わった | `README.md` |
| コマンドが変わった | このファイルの「コマンド」 |

## コマンド
- 起動：`npm run dev`
- 確かめる：`npm test`・`npm run lint`・`npm run typecheck`・`npm run build`
- ポケモンのデータを作り直す：`npm run data:pokemon`（PokéAPIから取って`data/`に書き出す。取った物は`scripts/.cache/`に保存され、2回目からはPokéAPIを呼ばない。PokéAPIの新しいデータで作り直す時は、`scripts/.cache/`を消してから流す）
- 対戦でよく使われる型を作り直す：`npm run data:smogon`（Smogonの使用率の統計を取って`data/smogon-sets.json`に書き出す。`data/pokemon-list.json`の姿ごとの印に合わせるので、ポケモンのデータを作り直した後に流す。ポケモンの名前を合わせられないと止まるので、`scripts/build-smogon-sets.mts`の手で書く一覧に足すかを決める。技・持ち物・特性・性格の日本語の名前はPokéAPIから取り〈保存は`scripts/.cache/`〉、PokéAPIの名前に合わせられない物があっても止まる）
- 公開：PRごとにVercelがプレビューを作り、mainへのマージで本番に公開する（手で公開しない）

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
