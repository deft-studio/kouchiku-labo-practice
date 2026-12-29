# gotchas

実装中にハマった落とし穴のメモ。ドキュメントでも作業ログでもなく、次に同じ実装をする時にまた踏まないためのリストだけ。

## PokéAPIが、末尾に「/」が付いたURLだけ、データの代わりに`{"status":200,"message":"OK"}`を返すことがある

2026-12-27に、`https://pokeapi.co/api/v2/move/520/`だけが、HTTPの200で`{"status":200,"message":"OK"}`を返し続けた（`/move/520`や`/move/grass-pledge/`は正しいデータを返す）。PokéAPIの返事の中のURLは、末尾に「/」が付いている。`scripts/build-pokemon-data.mts`では、末尾の「/」を外して取り、`id`も`results`も無い返事は保存せずに止める。

## スクリプトが途中で止まると、書きかけの保存ファイルが残る

保存ファイルに直接書くと、エラーで止まった時に中身が空のファイルが残り、次に流した時にそれを読んで壊れる。別の名前（`.tmp`）で書いてから名前を変える。

## PokéAPIの姿の「基本の形」の印・日本語の名前は、そろっていない

- 形が1つしかない姿でも、その形に「基本の形」（`is_default`）の印が付いていないことがある（コライドンの乗り物の形など）
- 姿の日本語の名前（`form_names`）が無い姿がある（きずなへんげのゲッコウガ・マイペースのイワンコ。ドイツ語だけが入っている）
- 違う姿に、同じ日本語の名前が付いていることがある（パルデアのケンタロスの3つは、どれも「パルデアのすがた」）

名前の付け方は、`scripts/build-pokemon-data.mts`の手順5のコメントを見る。

## PokéAPIの「戦闘中だけ」の印が付いていない、戦闘中だけの姿がある

メテノのコアの姿（`minior-red`など7色）は、戦闘中にHPが半分以下になった時だけの姿だが、`is_battle_only`が付いていない。SVで覚える技の記録もあるので、印だけで見分けると一覧に入ってしまう。`scripts/build-pokemon-data.mts`の手順2で、名前を指定して外している。

## Smogonの統計の名前・中身は、PokéAPIとそろっていない

- ポケモンの名前：メスの姿は`Indeedee-F`（PokéAPIは`indeedee-female`）、ネクロズマは`Necrozma-Dusk-Mane`（`necrozma-dusk`）のように、印の付け方が違う。くちたけんを持つザシアン（`Zacian-Crowned`）は、持たないザシアン（`Zacian`）と別の名前で数えられている。PokéAPIでは戦闘中だけの姿なので、タスク4の一覧には無い
- 技・持ち物・特性：空白も記号も無い英語の印（`bodypress`・`heavydutyboots`）で、PokéAPIの名前（`body-press`）と形が違う
- 技の空き（`""`）と持ち物なし（`nothing`）が、技・持ち物と同じ並びに入っている

合わせ方は、`scripts/build-smogon-sets.mts`の`toListId`と`MANUAL_IDS`を見る。
