// PokéAPIからデータを取る部品。ポケモンのデータ（build-pokemon-data.mts）と、対戦でよく使われる型（build-smogon-sets.mts）の両方で使う。
//
// - 取ったデータは scripts/.cache/pokeapi/ に保存し、2回目からはPokéAPIを呼ばない
//   （PokéAPIの利用の決まりで、手元に保存するよう頼まれているため）。新しいデータで作り直す時は、scripts/.cache/ を消してから流す

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export const API = "https://pokeapi.co/api/v2/";
const CACHE_DIR = path.join(import.meta.dirname, ".cache", "pokeapi");
// PokéAPIへ同時に送る数。相手の負担を抑えるため、少なめにする
const CONCURRENCY = 8;

export type Named = { name: string; url: string };
export type LangName = { name: string; language: Named };

// PokéAPIから1つ取る。手元に保存した物があれば、それを使う
export async function getJson<T>(resourceUrl: string): Promise<T> {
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
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(`${file}.tmp`, text);
  await rename(`${file}.tmp`, file);
  return body as T;
}

// 一覧の1つずつに fn を、同時に CONCURRENCY 個まで流す（結果の並びは元の並びのまま）
export async function mapLimit<T, R>(items: T[], fn: (item: T) => Promise<R>): Promise<R[]> {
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

export function findName(names: LangName[], language: string): string | undefined {
  return names.find((n) => n.language.name === language)?.name;
}

// 日本語の名前（かな）。無ければ止める（英語で代わりに埋めない）
export function jaName(names: LangName[], what: string): string {
  const name = findName(names, "ja-hrkt") ?? findName(names, "ja");
  if (name === undefined) throw new Error(`日本語の名前がありません：${what}`);
  return name;
}
