import { describe, expect, test } from "vitest";
import { getPokemonList } from "@/lib/pokemon-data";
import { getSmogonSetIds, getSmogonSets, type BattleFormat } from "@/lib/smogon-sets";

const formats: BattleFormat[] = ["singles", "doubles"];

describe("決まったポケモンの型に、候補が割合つきでそろっている", () => {
  test("クレベース（シングル）：技・持ち物・特性・性格と努力値が、割合の大きい順に並ぶ", () => {
    const avalugg = getSmogonSets("singles", "avalugg");
    expect(avalugg?.moves.slice(0, 4)).toEqual([
      { name: "recover", percent: 77.1 },
      { name: "irondefense", percent: 71.4 },
      { name: "avalanche", percent: 60 },
      { name: "bodypress", percent: 51.4 },
    ]);
    // 2.9%のassaultvestは、5%に届かないので入らない
    expect(avalugg?.items).toEqual([
      { name: "heavydutyboots", percent: 40 },
      { name: "rockyhelmet", percent: 37.1 },
      { name: "leftovers", percent: 8.6 },
      { name: "electricseed", percent: 5.7 },
      { name: "lifeorb", percent: 5.7 },
    ]);
    expect(avalugg?.abilities).toEqual([
      { name: "sturdy", percent: 77.1 },
      { name: "icebody", percent: 22.9 },
    ]);
    expect(avalugg?.spreads[0]).toEqual({
      nature: "Relaxed",
      evs: { hp: 252, attack: 4, defense: 248, specialAttack: 0, specialDefense: 0, speed: 0 },
      percent: 45.7,
    });
  });

  test("ダブルの型は、シングルとは別に入っている（ガオガエンのダブルには、ねこだましがある）", () => {
    const singles = getSmogonSets("singles", "incineroar");
    const doubles = getSmogonSets("doubles", "incineroar");
    expect(doubles?.moves.map((m) => m.name)).toContain("fakeout");
    expect(doubles).not.toEqual(singles);
    for (const sets of [singles, doubles]) {
      expect(sets?.items.length).toBeGreaterThan(0);
      expect(sets?.abilities.length).toBeGreaterThan(0);
      expect(sets?.spreads.length).toBeGreaterThan(0);
    }
  });
});

describe("どの割合も5%以上で、大きい順に並んでいる", () => {
  test.each(formats)("%s", (format) => {
    for (const id of getSmogonSetIds(format)) {
      const sets = getSmogonSets(format, id);
      for (const entries of [sets?.moves, sets?.items, sets?.abilities, sets?.spreads]) {
        const percents = (entries ?? []).map((e) => e.percent);
        for (const p of percents) {
          expect(p, id).toBeGreaterThanOrEqual(5);
          expect(p, id).toBeLessThanOrEqual(100);
        }
        expect(percents, id).toEqual([...percents].sort((a, b) => b - a));
      }
    }
  });
});

describe("姿違いのポケモンの型が、正しい姿ごとの印に付いている", () => {
  test("イエッサンのオスとメスは、別々の型になっている", () => {
    expect(getSmogonSets("doubles", "indeedee-female")?.items[0].name).toBe("psychicseed");
    expect(getSmogonSets("doubles", "indeedee-male")?.items[0].name).toBe("focussash");
  });

  test("規則で合う姿（オーガポンのいどのめん・パルデアのケンタロス・ウーラオスのれんげきのかた）に付いている", () => {
    expect(getSmogonSets("doubles", "ogerpon-wellspring-mask")?.items).toEqual([{ name: "wellspringmask", percent: 100 }]);
    expect(getSmogonSets("doubles", "tauros-paldea-aqua-breed")).toBeDefined();
    expect(getSmogonSets("doubles", "urshifu-rapid-strike")).toBeDefined();
  });

  test("くちたけんを持つザシアン（Smogonでは別の名前）は、元の姿のザシアンにまとまっている", () => {
    const items = getSmogonSets("doubles", "zacian")?.items ?? [];
    expect(items.map((i) => i.name)).toEqual(["rustedsword"]);
    // くちたけんを持たないザシアンの数も合わせて数えるので、100%にはならない
    expect(items[0].percent).toBeLessThan(100);
  });
});

describe("タスク4の一覧に無いポケモンの型が入っていない", () => {
  test.each(formats)("%s", (format) => {
    const listIds = new Set(getPokemonList().map((p) => p.id));
    const ids = getSmogonSetIds(format);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.filter((id) => !listIds.has(id))).toEqual([]);
  });

  test("一覧に無い印（くちたけんを持つ姿の zacian-crowned）を渡すと、型は返らない", () => {
    expect(getSmogonSets("doubles", "zacian-crowned")).toBeUndefined();
  });
});
