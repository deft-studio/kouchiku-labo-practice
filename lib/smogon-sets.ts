// 対戦でよく使われる型（JSONのファイル）を読む部品。
// データは scripts/build-smogon-sets.mts でSmogonの使用率の統計から作る（npm run data:smogon）。

import setsJson from "@/data/smogon-sets.json";

/** 形式。シングル（3匹選出）とダブル（4匹選出） */
export type BattleFormat = "singles" | "doubles";

/** 候補の1つと、そのポケモンを使った数のうち、それを使っていた割合（%。小数1桁） */
export type UsageEntry = { name: string; percent: number };

/** 性格と努力値の組の候補 */
export type SpreadEntry = {
  nature: string;
  evs: {
    hp: number;
    attack: number;
    defense: number;
    specialAttack: number;
    specialDefense: number;
    speed: number;
  };
  percent: number;
};

/**
 * 1匹分の型。どの項目も、5%以上使われていた物を割合の大きい順に全部並べた候補の一覧。
 * 技・持ち物・特性・性格の名前は、PokéAPIの日本語の名前（例：ボディプレス）。技は4つ覚えるので、割合の合計は100%を超える
 */
export type SmogonSets = {
  moves: UsageEntry[];
  items: UsageEntry[];
  abilities: UsageEntry[];
  spreads: SpreadEntry[];
};

const sets: Record<BattleFormat, Record<string, SmogonSets>> = setsJson;

/** その形式で型があるポケモンの、姿ごとの印の一覧（図鑑の番号の順） */
export function getSmogonSetIds(format: BattleFormat): string[] {
  return Object.keys(sets[format]);
}

/** 形式と姿ごとの印から、型を返す。型が無いポケモンなら undefined */
export function getSmogonSets(format: BattleFormat, id: string): SmogonSets | undefined {
  return Object.hasOwn(sets[format], id) ? sets[format][id] : undefined;
}
