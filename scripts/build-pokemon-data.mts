// PokéAPIの公開データから、スカーレット・バイオレット（SV）で使えるポケモンの一覧と詳しいデータを作り、data/に書き出す。
// 流し方：npm run data:pokemon
//
// - SVで使えるかは、手で一覧を書かず、PokéAPIの「SV（本編・追加コンテンツ）で覚える技の記録」があるかで見分ける。
//   HOMEから移せばSVで使えるポケモンにも、この記録がある（SVに移せないトゲピーや、メガシンカの姿には無い）
// - 戦闘中だけの姿（マイティフォルムなど）は、PokéAPIの「戦闘中だけ」の印で外す。印が無いメテノのコアの姿だけは、名前を指定して外す
// - 同じ図鑑の番号の姿は、タイプ・特性・種族値のどれかが違う時だけ、別々のポケモンとして並べる
// - SVで覚える技には、進化前の姿（その前の姿も含む）のSVで覚える技も足す。
//   PokéAPIは、タマゴから覚える技を進化前の姿にだけ載せているため（例：ねこだましは、ゼニガメにはあり、カメールには無い）
// - PokéAPIから取ったデータは、手元に保存する（scripts/pokeapi.mts）

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PokemonDetail, PokemonListItem } from "../lib/pokemon-data";
import { API, findName, getJson, jaName, mapLimit, type LangName, type Named } from "./pokeapi.mts";

const OUT_DIR = path.join(import.meta.dirname, "..", "data");
// SVの本編と、追加コンテンツ（碧の仮面・藍の円盤）
const SV_VERSION_GROUPS = new Set(["scarlet-violet", "the-teal-mask", "the-indigo-disk"]);

// 進化前の姿は、同じ地方の姿（例：sandslash-alola → sandshrew-alola）、無ければ基本の姿にする。
// この規則で決まらない物だけを、手で書く（進化後の姿 → 進化前の姿）
const MANUAL_PRE_EVOLUTIONS: Record<string, string> = {
  // 地方の姿から、別の種類へ進化する
  perrserker: "meowth-galar",
  sneasler: "sneasel-hisui",
  overqwil: "qwilfish-hisui",
  clodsire: "wooper-paldea",
  "basculegion-male": "basculin-white-striped",
  "basculegion-female": "basculin-white-striped",
  // たそがれのすがたには、マイペースのイワンコだけが進化する
  "lycanroc-dusk": "rockruff-own-tempo",
};
// PokéAPIのSVのデータに無い、ソルガレオ・ルナアーラと合体した時に覚える技
const EXTRA_MOVES: Record<string, string[]> = {
  "necrozma-dusk": ["sunsteel-strike"],
  "necrozma-dawn": ["moongeist-beam"],
};

type Species = {
  id: number;
  name: string;
  names: LangName[];
  is_legendary: boolean;
  is_mythical: boolean;
  evolves_from_species: Named | null;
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

  // 4. SVで覚える技を決めて、タイプ・特性・技の名前を取る
  const svMoves = (p: Pokemon) => p.moves.filter((m) => m.version_group_details.some((d) => SV_VERSION_GROUPS.has(d.version_group.name))).map((m) => m.move);
  const speciesByName = new Map(allSpecies.map((s) => [s.name, s]));
  const pokemonByName = new Map(fetched.map((v) => [v.pokemon.name, v.pokemon]));
  for (const [from, to] of Object.entries(MANUAL_PRE_EVOLUTIONS)) {
    if (!pokemonByName.has(from) || !pokemonByName.has(to)) throw new Error(`手で書いた進化前の姿が、PokéAPIにありません：${from} → ${to}`);
  }
  // 進化前の姿を、近い順に並べる（例：カメックス → カメール、ゼニガメ）
  const preEvolutions = (species: Species, pokemon: Pokemon): Pokemon[] => {
    const pre = species.evolves_from_species && speciesByName.get(species.evolves_from_species.name);
    if (!pre) return [];
    const suffix = pokemon.name.slice(species.name.length); // 例：sandslash-alola → -alola
    const name =
      MANUAL_PRE_EVOLUTIONS[pokemon.name] ??
      pre.varieties.find((v) => v.pokemon.name === `${pre.name}${suffix}`)?.pokemon.name ??
      pre.varieties.find((v) => v.is_default)!.pokemon.name;
    const prePokemon = pokemonByName.get(name)!;
    return [prePokemon, ...preEvolutions(pre, prePokemon)];
  };
  // SVでどれかのポケモンが覚える技（ドーブルは、スケッチで相手の技をほぼどれでも覚えられるので、これを全部入れる）
  const allSvMoves = new Map(kept.flatMap((v) => svMoves(v.pokemon)).map((m) => [m.name, m]));
  const learnable = (v: (typeof kept)[number]): Named[] => {
    if (v.species.name === "smeargle") return [...allSvMoves.values()];
    const extras = (EXTRA_MOVES[v.pokemon.name] ?? []).map((name) => {
      const move = allSvMoves.get(name);
      if (!move) throw new Error(`手で足す技が、SVで覚える技にありません：${v.pokemon.name} の ${name}`);
      return move;
    });
    const moves = [...[v.pokemon, ...preEvolutions(v.species, v.pokemon)].flatMap(svMoves), ...extras];
    return [...new Map(moves.map((m) => [m.name, m])).values()]; // 同じ技は1つにする（最初に出た順）
  };
  const movesById = new Map(kept.map((v) => [v.pokemon.name, learnable(v)]));
  const urls = new Set(
    kept.flatMap((v) => [...v.pokemon.types.map((t) => t.type.url), ...v.pokemon.abilities.map((a) => a.ability.url), ...movesById.get(v.pokemon.name)!.map((m) => m.url)]),
  );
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
    moves: movesById.get(e.v.pokemon.name)!.map((m) => ja(m.url)),
    isLegendary: e.v.species.is_legendary,
    isMythical: e.v.species.is_mythical,
  }));

  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(path.join(OUT_DIR, "pokemon-list.json"), JSON.stringify(list, null, 2) + "\n");
  await writeFile(path.join(OUT_DIR, "pokemon-details.json"), JSON.stringify(details, null, 2) + "\n");
  console.log(`種類 ${allSpecies.length}・姿 ${fetched.length} のうち、SVで使える姿 ${usable.length}（まとめた後 ${list.length}）を書き出しました`);
}

await main();
