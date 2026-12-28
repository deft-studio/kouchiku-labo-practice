// PokéAPIの公開データから、スカーレット・バイオレット（SV）で使えるポケモンの一覧と詳しいデータを作り、data/に書き出す。
// 流し方：npm run data:pokemon
//
// - SVで使えるかは、手で一覧を書かず、PokéAPIの「SV（本編・追加コンテンツ）で覚える技の記録」があるかで見分ける。
//   HOMEから移せばSVで使えるポケモンにも、この記録がある（SVに移せないトゲピーや、メガシンカの姿には無い）
// - 戦闘中だけの姿（マイティフォルムなど）は、PokéAPIの「戦闘中だけ」の印で外す。印が無いメテノのコアの姿だけは、名前を指定して外す
// - 同じ図鑑の番号の姿は、タイプ・特性・種族値のどれかが違う時だけ、別々のポケモンとして並べる
// - 取ったデータは scripts/.cache/pokeapi/ に保存し、2回目からはPokéAPIを呼ばない
//   （PokéAPIの利用の決まりで、手元に保存するよう頼まれているため）。新しいデータで作り直す時は、scripts/.cache/ を消してから流す

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PokemonDetail, PokemonListItem } from "../lib/pokemon-data";

const API = "https://pokeapi.co/api/v2/";
const CACHE_DIR = path.join(import.meta.dirname, ".cache", "pokeapi");
const OUT_DIR = path.join(import.meta.dirname, "..", "data");
// SVの本編と、追加コンテンツ（碧の仮面・藍の円盤）
const SV_VERSION_GROUPS = new Set(["scarlet-violet", "the-teal-mask", "the-indigo-disk"]);
// PokéAPIへ同時に送る数。相手の負担を抑えるため、少なめにする
const CONCURRENCY = 8;

type Named = { name: string; url: string };
type LangName = { name: string; language: Named };
type Species = {
  id: number;
  name: string;
  names: LangName[];
  is_legendary: boolean;
  is_mythical: boolean;
  varieties: { is_default: boolean; pokemon: Named }[];
};
type Pokemon = {
  id: number;
  name: string;
  types: { slot: number; type: Named }[];
  stats: { base_stat: number; stat: Named }[];
  abilities: { slot: number; is_hidden: boolean; ability: Named }[];
  moves: { move: Named; version_group_details: { version_group: Named }[] }[];
  forms: Named[];
};
type PokemonForm = { is_default: boolean; is_battle_only: boolean; names: LangName[]; form_names: LangName[] };
type HasNames = { names: LangName[] };

// PokéAPIから1つ取る。手元に保存した物があれば、それを使う
async function getJson<T>(resourceUrl: string): Promise<T> {
  // 末尾の「/」を外して取る（末尾に「/」が付いたURLだけ、データの代わりに {"status":200,"message":"OK"} が返ることがあった。docs/gotchas.md）
  const url = resourceUrl.replace(/\/$/, "");
  const file = path.join(CACHE_DIR, url.replace(API, "").replace(/[^a-z0-9-]+/gi, "_") + ".json");
  const cached = await readFile(file, "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null; // まだ保存していない
    throw error;
  });
  if (cached !== null) return JSON.parse(cached) as T;

  const response = await fetch(url);
  if (!response.ok) throw new Error(`PokéAPIから取れませんでした：${response.status} ${url}`);
  const text = await response.text();
  const body = JSON.parse(text);
  if (typeof body.id !== "number" && !Array.isArray(body.results)) {
    throw new Error(`PokéAPIの返事にデータがありません：${url} ${text.slice(0, 100)}`);
  }
  // 途中で止まっても書きかけのファイルが残らないよう、別の名前で書いてから名前を変える
  await writeFile(`${file}.tmp`, text);
  await rename(`${file}.tmp`, file);
  return body as T;
}

// 一覧の1つずつに fn を、同時に CONCURRENCY 個まで流す（結果の並びは元の並びのまま）
async function mapLimit<T, R>(items: T[], fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return results;
}

function findName(names: LangName[], language: string): string | undefined {
  return names.find((n) => n.language.name === language)?.name;
}

// 日本語の名前（かな）。無ければ止める（英語で代わりに埋めない）
function jaName(names: LangName[], what: string): string {
  const name = findName(names, "ja-hrkt") ?? findName(names, "ja");
  if (name === undefined) throw new Error(`日本語の名前がありません：${what}`);
  return name;
}

function enName(names: LangName[], what: string): string {
  const name = findName(names, "en");
  if (name === undefined) throw new Error(`英語の名前がありません：${what}`);
  return name;
}

const STAT_KEYS: Record<string, keyof PokemonDetail["baseStats"]> = {
  hp: "hp",
  attack: "attack",
  defense: "defense",
  "special-attack": "specialAttack",
  "special-defense": "specialDefense",
  speed: "speed",
};

function baseStats(pokemon: Pokemon): PokemonDetail["baseStats"] {
  const stats: Partial<PokemonDetail["baseStats"]> = {};
  for (const s of pokemon.stats) {
    const key = STAT_KEYS[s.stat.name];
    if (key) stats[key] = s.base_stat;
  }
  for (const key of Object.values(STAT_KEYS)) {
    if (stats[key] === undefined) throw new Error(`種族値がそろっていません：${pokemon.name} の ${key}`);
  }
  return stats as PokemonDetail["baseStats"];
}

async function main() {
  await mkdir(CACHE_DIR, { recursive: true });

  // 1. すべての種類（図鑑の番号ごと）と、その姿（PokéAPIのpokemon）を取る
  const speciesList = await getJson<{ results: Named[] }>(`${API}pokemon-species?limit=100000`);
  const allSpecies = await mapLimit(speciesList.results, (s) => getJson<Species>(s.url));
  const varieties = allSpecies.flatMap((species) => species.varieties.map((v) => ({ species, isDefault: v.is_default, url: v.pokemon.url })));
  const fetched = await mapLimit(varieties, async (v) => ({ ...v, pokemon: await getJson<Pokemon>(v.url) }));

  // 2. SVで覚える技の記録がある姿だけを残し、戦闘中だけの姿を外す
  const inSv = fetched.filter((v) => v.pokemon.moves.some((m) => m.version_group_details.some((d) => SV_VERSION_GROUPS.has(d.version_group.name))));
  const withForm = await mapLimit(inSv, async (v) => {
    // 形が1つだけの姿では、PokéAPIの「基本の形」の印が付いていないことがある（コライドンの乗り物の形など）ので、
    // 形が2つ以上ある時だけ、最初の形が基本の形かを確かめる
    const form = await getJson<PokemonForm>(v.pokemon.forms[0].url);
    if (v.pokemon.forms.length > 1 && !form.is_default) throw new Error(`姿の最初の形が、その姿の基本の形ではありません：${v.pokemon.name}`);
    return { ...v, form };
  });
  // PokéAPIに「戦闘中だけ」の印が無いが、実際は戦闘中だけの姿も外す。
  // メテノのコアの姿（minior-redなど）は、戦闘中にHPが半分以下になった時だけの姿で、チームには流星の姿（minior-*-meteor）しか入れられない
  const unmarkedBattleOnly = (v: (typeof withForm)[number]) => v.species.name === "minior" && !v.pokemon.name.endsWith("-meteor");
  const usable = withForm.filter((v) => !v.form.is_battle_only && !unmarkedBattleOnly(v));

  // 3. 同じ種類の中で、タイプ・特性・種族値がすべて同じ姿は1つにまとめる（基本の姿か、番号の小さい方を残す）
  const sameKey = (p: Pokemon) =>
    JSON.stringify([p.types.map((t) => t.type.name), p.abilities.map((a) => [a.ability.name, a.is_hidden]), p.stats.map((s) => s.base_stat)]);
  const kept: typeof usable = [];
  for (const v of [...usable].sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.pokemon.id - b.pokemon.id)) {
    if (!kept.some((k) => k.species === v.species && sameKey(k.pokemon) === sameKey(v.pokemon))) kept.push(v);
  }
  kept.sort((a, b) => a.species.id - b.species.id || a.pokemon.id - b.pokemon.id);

  // 4. タイプ・特性・SVで覚える技の名前を取る
  const svMoves = (p: Pokemon) => p.moves.filter((m) => m.version_group_details.some((d) => SV_VERSION_GROUPS.has(d.version_group.name)));
  const urls = new Set(kept.flatMap((v) => [...v.pokemon.types.map((t) => t.type.url), ...v.pokemon.abilities.map((a) => a.ability.url), ...svMoves(v.pokemon).map((m) => m.move.url)]));
  const namesByUrl = new Map<string, LangName[]>();
  await mapLimit([...urls], async (url) => {
    namesByUrl.set(url, (await getJson<HasNames>(url)).names);
  });
  const ja = (url: string) => jaName(namesByUrl.get(url) ?? [], url);

  // 5. 名前を付ける。基本の姿は種類の名前だけ、ほかの姿は「種類の名前（姿の名前）」。
  //    PokéAPIに日本語の姿の名前が無い姿（特性だけが違う、きずなへんげのゲッコウガなど）は、姿の名前の代わりに特性の名前を書き添える。
  //    姿の名前まで同じになる時（パルデアのケンタロスの3つなど）は、タイプも書き添える
  const entries = kept.map((v) => {
    const types = v.pokemon.types.sort((a, b) => a.slot - b.slot).map((t) => ja(t.type.url));
    const speciesJa = jaName(v.species.names, `種類 ${v.species.id}`);
    const speciesEn = enName(v.species.names, `種類 ${v.species.id}`);
    const formNameJa = findName(v.form.form_names, "ja-hrkt") ?? findName(v.form.form_names, "ja");
    const formJa = v.isDefault ? null : (formNameJa ?? v.pokemon.abilities.map((a) => ja(a.ability.url)).join("・"));
    const nameEn = v.isDefault ? speciesEn : (findName(v.form.names, "en") ?? `${speciesEn} (${enName(v.form.form_names, `姿 ${v.pokemon.name}`)})`);
    return { v, types, speciesJa, formJa, nameJa: formJa === null ? speciesJa : `${speciesJa}（${formJa}）`, nameEn };
  });
  // 重なっている名前を先にすべて数えてから直す（1つずつ直すと、最後の1つが重なりの無い名前に見えて直されないため）
  const nameCount = new Map<string, number>();
  for (const e of entries) nameCount.set(e.nameJa, (nameCount.get(e.nameJa) ?? 0) + 1);
  for (const e of entries) {
    if (e.formJa !== null && (nameCount.get(e.nameJa) ?? 0) > 1) e.nameJa = `${e.speciesJa}（${e.formJa}・${e.types.join("・")}）`;
  }
  const duplicated = entries.filter((e) => entries.filter((o) => o.nameJa === e.nameJa).length > 1);
  if (duplicated.length > 0) throw new Error(`日本語の名前が重なっています：${duplicated.map((e) => e.v.pokemon.name).join(", ")}`);

  const list: PokemonListItem[] = entries.map((e) => ({
    id: e.v.pokemon.name,
    dexNumber: e.v.species.id,
    nameJa: e.nameJa,
    nameEn: e.nameEn,
    types: e.types,
  }));
  const details: PokemonDetail[] = entries.map((e) => ({
    id: e.v.pokemon.name,
    dexNumber: e.v.species.id,
    nameJa: e.nameJa,
    types: e.types,
    baseStats: baseStats(e.v.pokemon),
    abilities: e.v.pokemon.abilities.sort((a, b) => a.slot - b.slot).map((a) => ({ nameJa: ja(a.ability.url), isHidden: a.is_hidden })),
    moves: svMoves(e.v.pokemon).map((m) => ja(m.move.url)),
    isLegendary: e.v.species.is_legendary,
    isMythical: e.v.species.is_mythical,
  }));

  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(path.join(OUT_DIR, "pokemon-list.json"), JSON.stringify(list, null, 2) + "\n");
  await writeFile(path.join(OUT_DIR, "pokemon-details.json"), JSON.stringify(details, null, 2) + "\n");
  console.log(`種類 ${allSpecies.length}・姿 ${fetched.length} のうち、SVで使える姿 ${usable.length}（まとめた後 ${list.length}）を書き出しました`);
}

await main();
