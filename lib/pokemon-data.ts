// ポケモンのデータ（JSONのファイル）を読む部品。
// データは scripts/build-pokemon-data.mts でPokéAPIから作る（npm run data:pokemon）。

import listJson from "@/data/pokemon-list.json";
import detailsJson from "@/data/pokemon-details.json";

/** ポケモンの一覧（検索用）の1匹分 */
export type PokemonListItem = {
  /** 姿ごとに違う印（PokéAPIのポケモンの名前。例：rotom-wash） */
  id: string;
  /** 図鑑の番号。姿違いは同じ番号になる */
  dexNumber: number;
  nameJa: string;
  nameEn: string;
  /** 日本語のタイプ（1つか2つ） */
  types: string[];
};

/** ポケモンの詳しいデータの1匹分 */
export type PokemonDetail = {
  id: string;
  dexNumber: number;
  nameJa: string;
  types: string[];
  baseStats: {
    hp: number;
    attack: number;
    defense: number;
    specialAttack: number;
    specialDefense: number;
    speed: number;
  };
  /** 特性。isHiddenは隠れ特性の印 */
  abilities: { nameJa: string; isHidden: boolean }[];
  /** スカーレット・バイオレットで覚える技（日本語の名前）。進化前の姿の技も入っている */
  moves: string[];
  isLegendary: boolean;
  isMythical: boolean;
};

const list: PokemonListItem[] = listJson;
const details: PokemonDetail[] = detailsJson;
const detailById = new Map(details.map((d) => [d.id, d]));

/** スカーレット・バイオレットで使えるポケモンの一覧（図鑑の番号の順） */
export function getPokemonList(): PokemonListItem[] {
  return list;
}

/** 姿ごとの印から、詳しいデータを返す。無い印なら undefined */
export function getPokemonDetail(id: string): PokemonDetail | undefined {
  return detailById.get(id);
}
