// Smogonの使用率の統計から、対戦でよく使われる型（技・持ち物・特性・性格と努力値の候補と割合）を作り、data/smogon-sets.json に書き出す。
// 流し方：npm run data:smogon（data/pokemon-list.json の姿ごとの印に合わせるので、ポケモンのデータを作り直した後に流す）
//
// - 使うのは、Smogonの使用率の統計（集計した数字）。Smogonの記事の型は、著作権がSmogonと書き手にあるので使わない
// - SVのランクバトルと同じルールのデータを使う：シングルは3匹選出（Battle Stadium Singles）、ダブルは4匹選出（VGC）。
//   2026年4月に公式の対戦が新しいゲームへ移り、Smogonでこのルールを遊ぶ人が減ったので、数が足りる最後の月（2026年3月）に固定する。
//   SVのランクバトルは、それからもレギュレーションIのまま変わっていない
// - すべての強さの試合を使う（末尾が -0 のファイル）。強い試合だけに絞ると、シングルで型のあるポケモンが半分ほどに減るため
// - 項目ごとに、そのポケモンを使った数のうち5%以上で使われていた物を、割合つきで全部残す（技は4つ覚えるので、合計が100%を超える）
// - 技の空き（""）と持ち物なし（"nothing"）は、技・持ち物ではないので入れない
// - 技・持ち物・特性・性格の名前は、PokéAPIの日本語の名前に置き換えてから書き出す。合わせられない名前があれば止める（英語のまま残さない）。
//   PokéAPIから取ったデータは、手元に保存する（scripts/pokeapi.mts）

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PokemonListItem } from "../lib/pokemon-data";
import type { BattleFormat, SmogonSets, SpreadEntry, UsageEntry } from "../lib/smogon-sets";
import { API, getJson, jaName, mapLimit, type LangName, type Named } from "./pokeapi.mts";

const MONTH = "2026-03";
const SOURCES: Record<BattleFormat, string> = {
  singles: `https://www.smogon.com/stats/${MONTH}/chaos/gen9bssregi-0.json`,
  doubles: `https://www.smogon.com/stats/${MONTH}/chaos/gen9vgc2026regi-0.json`,
};
const MIN_RATIO = 0.05;
const DATA_DIR = path.join(import.meta.dirname, "..", "data");

// 下の規則で合わせられない名前だけを、手で書く（Smogonの名前 → タスク4の姿ごとの印）
const MANUAL_IDS: Record<string, string> = {
  "Basculegion-F": "basculegion-female",
  "Indeedee-F": "indeedee-female",
  "Oinkologne-F": "oinkologne-female",
  "Necrozma-Dawn-Wings": "necrozma-dawn",
  "Necrozma-Dusk-Mane": "necrozma-dusk",
  // くちたけん・くちたたてを持つと、戦闘に出た時に姿が変わる。PokéAPIでは戦闘中だけの姿なので、タスク4の一覧には元の姿だけがある
  "Zacian-Crowned": "zacian",
  "Zamazenta-Crowned": "zamazenta",
};

type Counts = Record<string, number>;
type ChaosPokemon = { Abilities: Counts; Items: Counts; Moves: Counts; Spreads: Counts };
type Chaos = { data: Record<string, ChaosPokemon> };

// 名前を比べやすい形にする（例：「Mr. Mime」→「mr-mime」、「Flabébé」→「flabebe」）
const normalize = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[%.:'’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

// Smogonの名前を、タスク4の姿ごとの印に合わせる。合わなければ undefined
function toListId(smogonName: string, list: PokemonListItem[]): string | undefined {
  if (MANUAL_IDS[smogonName]) return MANUAL_IDS[smogonName];
  const key = normalize(smogonName);
  // 1. 印と同じ（例：Rotom-Wash → rotom-wash）
  if (list.some((p) => p.id === key)) return key;
  // 2. 英語名と同じ（例：Urshifu → urshifu-single-strike。基本の姿の英語名は種類の名前だけ）
  const byName = list.filter((p) => normalize(p.nameEn) === key);
  if (byName.length === 1) return byName[0].id;
  // 3. その名前で始まる印が1つだけ（例：Tauros-Paldea-Aqua → tauros-paldea-aqua-breed）
  const byPrefix = list.filter((p) => p.id.startsWith(`${key}-`));
  if (byName.length === 0 && byPrefix.length === 1) return byPrefix[0].id;
  return undefined;
}

const percent = (count: number, total: number) => Math.round((count / total) * 1000) / 10;

// 5%以上の物を、割合の大きい順（同じ割合ならSmogonの英語の印の順）に並べる
function usage(counts: Counts, total: number, skip: string[] = []): UsageEntry[] {
  return Object.entries(counts)
    .filter(([name, count]) => !skip.includes(name) && count / total >= MIN_RATIO)
    .map(([name, count]) => ({ name, percent: percent(count, total) }))
    .sort((a, b) => b.percent - a.percent || a.name.localeCompare(b.name));
}

// 「Impish:252/0/252/0/4/0」を性格と努力値に分ける
function parseSpread(key: string, pct: number): SpreadEntry {
  const [nature, evText] = key.split(":");
  const evs = (evText ?? "").split("/").map(Number);
  if (!nature || evs.length !== 6 || evs.some((n) => !Number.isInteger(n))) throw new Error(`性格と努力値の形が違います：${key}`);
  const [hp, attack, defense, specialAttack, specialDefense, speed] = evs;
  return { nature, evs: { hp, attack, defense, specialAttack, specialDefense, speed }, percent: pct };
}

function addCounts(into: Counts, from: Counts) {
  for (const [name, count] of Object.entries(from)) into[name] = (into[name] ?? 0) + count;
}

async function buildFormat(url: string, list: PokemonListItem[]): Promise<Record<string, SmogonSets>> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Smogonから取れませんでした：${response.status} ${url}`);
  const chaos = (await response.json()) as Chaos;
  if (typeof chaos.data !== "object" || chaos.data === null) throw new Error(`Smogonの返事にデータがありません：${url}`);

  // Smogonで別の名前でも、同じ姿ごとの印になる物（くちたけんを持つザシアンと、持たないザシアンなど）は、数を足してから割合を出す
  const merged = new Map<string, ChaosPokemon>();
  const unmatched: string[] = [];
  for (const [name, stats] of Object.entries(chaos.data)) {
    const id = toListId(name, list);
    if (id === undefined) {
      unmatched.push(name);
      continue;
    }
    const into = merged.get(id) ?? { Abilities: {}, Items: {}, Moves: {}, Spreads: {} };
    for (const field of ["Abilities", "Items", "Moves", "Spreads"] as const) addCounts(into[field], stats[field]);
    merged.set(id, into);
  }
  // 合わない名前は、手で書く一覧（MANUAL_IDS）に足すかを人が決める
  if (unmatched.length > 0) throw new Error(`タスク4の一覧に合わせられない名前があります：${unmatched.join(", ")}（${url}）`);

  const result: Record<string, SmogonSets> = {};
  // タスク4の一覧の順（図鑑の番号の順）に並べる
  for (const { id } of list) {
    const stats = merged.get(id);
    if (!stats) continue;
    // ポケモン1匹に特性は1つなので、特性の数の合計が、そのポケモンを使った数になる
    const total = Object.values(stats.Abilities).reduce((sum, n) => sum + n, 0);
    if (total === 0) continue;
    result[id] = {
      moves: usage(stats.Moves, total, [""]),
      items: usage(stats.Items, total, ["nothing"]),
      abilities: usage(stats.Abilities, total),
      spreads: usage(stats.Spreads, total).map((s) => parseSpread(s.name, s.percent)),
    };
  }
  return result;
}

// 名前を置き換える物の種類（PokéAPIの窓口の名前）
type Kind = "move" | "item" | "ability" | "nature";
type JaNames = Record<Kind, Map<string, string>>;

// Smogonの印とPokéAPIの名前を、比べやすい形にする（例：「bodypress」「body-press」→「bodypress」、性格の「Relaxed」→「relaxed」）
const toKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

// Smogonの英語の印 → PokéAPIの日本語の名前、の表を作る。PokéAPIの名前に1つに合わせられない印があれば、まとめて止める
async function buildJaNames(kind: Kind, smogonNames: Set<string>): Promise<Map<string, string>> {
  const all = await getJson<{ results: Named[] }>(`${API}${kind}?limit=100000`);
  const urlsByKey = new Map<string, string[]>();
  for (const { name, url } of all.results) urlsByKey.set(toKey(name), [...(urlsByKey.get(toKey(name)) ?? []), url]);

  const unmatched = [...smogonNames].filter((name) => urlsByKey.get(toKey(name))?.length !== 1);
  if (unmatched.length > 0) throw new Error(`PokéAPIの${kind}の名前に合わせられない印があります：${unmatched.join(", ")}`);

  const result = new Map<string, string>();
  await mapLimit([...smogonNames], async (name) => {
    const url = urlsByKey.get(toKey(name))![0];
    result.set(name, jaName((await getJson<{ names: LangName[] }>(url)).names, `${kind} ${name}`));
  });
  return result;
}

// 1匹分の型の名前を、日本語の名前に置き換える（表は、使われている名前を全部集めて作るので、表に無い名前は来ない）
function toJa(sets: SmogonSets, ja: JaNames): SmogonSets {
  const rename = (entries: UsageEntry[], kind: Kind) => entries.map((e) => ({ ...e, name: ja[kind].get(e.name)! }));
  return {
    moves: rename(sets.moves, "move"),
    items: rename(sets.items, "item"),
    abilities: rename(sets.abilities, "ability"),
    spreads: sets.spreads.map((s) => ({ ...s, nature: ja.nature.get(s.nature)! })),
  };
}

async function translateAll(formats: Record<BattleFormat, Record<string, SmogonSets>>): Promise<Record<BattleFormat, Record<string, SmogonSets>>> {
  // 両方の形式で使われている名前を、種類ごとに集めてから、PokéAPIで日本語の名前を引く
  const used: Record<Kind, Set<string>> = { move: new Set(), item: new Set(), ability: new Set(), nature: new Set() };
  for (const sets of Object.values(formats).flatMap((byId) => Object.values(byId))) {
    for (const e of sets.moves) used.move.add(e.name);
    for (const e of sets.items) used.item.add(e.name);
    for (const e of sets.abilities) used.ability.add(e.name);
    for (const s of sets.spreads) used.nature.add(s.nature);
  }
  const ja: JaNames = {
    move: await buildJaNames("move", used.move),
    item: await buildJaNames("item", used.item),
    ability: await buildJaNames("ability", used.ability),
    nature: await buildJaNames("nature", used.nature),
  };
  const translate = (byId: Record<string, SmogonSets>) => Object.fromEntries(Object.entries(byId).map(([id, sets]) => [id, toJa(sets, ja)]));
  return { singles: translate(formats.singles), doubles: translate(formats.doubles) };
}

async function main() {
  const list = JSON.parse(await readFile(path.join(DATA_DIR, "pokemon-list.json"), "utf8")) as PokemonListItem[];
  for (const [name, id] of Object.entries(MANUAL_IDS)) {
    if (!list.some((p) => p.id === id)) throw new Error(`手で書いた印が、タスク4の一覧にありません：${name} → ${id}`);
  }
  const { singles, doubles } = await translateAll({
    singles: await buildFormat(SOURCES.singles, list),
    doubles: await buildFormat(SOURCES.doubles, list),
  });
  await writeFile(path.join(DATA_DIR, "smogon-sets.json"), JSON.stringify({ singles, doubles }, null, 2) + "\n");
  console.log(`${MONTH}の統計から、シングル ${Object.keys(singles).length}匹・ダブル ${Object.keys(doubles).length}匹の型を書き出しました`);
}

await main();
