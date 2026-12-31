import { describe, expect, test } from "vitest";
import { getPokemonDetail, getPokemonList } from "@/lib/pokemon-data";

const listIds = () => getPokemonList().map((p) => p.id);

describe("決まったポケモンのデータが正しい", () => {
  test("ピカチュウの日本語名・タイプが正しく、伝説・幻の印が付いていない", () => {
    const pikachu = getPokemonDetail("pikachu");
    expect(pikachu?.nameJa).toBe("ピカチュウ");
    expect(pikachu?.dexNumber).toBe(25);
    expect(pikachu?.types).toEqual(["でんき"]);
    expect(pikachu?.isLegendary).toBe(false);
    expect(pikachu?.isMythical).toBe(false);
  });

  test("伝説のポケモン（コライドン）に伝説の印が付く", () => {
    const koraidon = getPokemonDetail("koraidon");
    expect(koraidon?.nameJa).toBe("コライドン");
    expect(koraidon?.types).toEqual(["かくとう", "ドラゴン"]);
    expect(koraidon?.isLegendary).toBe(true);
    expect(koraidon?.isMythical).toBe(false);
  });

  test("幻のポケモン（モモワロウ）に幻の印が付く", () => {
    const pecharunt = getPokemonDetail("pecharunt");
    expect(pecharunt?.nameJa).toBe("モモワロウ");
    expect(pecharunt?.types).toEqual(["どく", "ゴースト"]);
    expect(pecharunt?.isLegendary).toBe(false);
    expect(pecharunt?.isMythical).toBe(true);
  });

  test("詳しいデータに、種族値・特性・SVで覚える技が入っている", () => {
    const pikachu = getPokemonDetail("pikachu");
    expect(pikachu?.baseStats).toEqual({ hp: 35, attack: 55, defense: 40, specialAttack: 50, specialDefense: 50, speed: 90 });
    expect(pikachu?.abilities).toEqual([
      { nameJa: "せいでんき", isHidden: false },
      { nameJa: "ひらいしん", isHidden: true },
    ]);
    expect(pikachu?.moves).toContain("１０まんボルト");
  });
});

describe("SVで覚える技に、進化前の姿の技も入っている", () => {
  test("カメールに、ゼニガメがタマゴから覚えるねこだましがある。進化後のカメックスだけが覚えるハイドロカノンは無い", () => {
    expect(getPokemonDetail("wartortle")?.moves).toContain("ねこだまし");
    expect(getPokemonDetail("wartortle")?.moves).not.toContain("ハイドロカノン");
  });

  test("地方の姿は、同じ地方の進化前の姿の技を持つ（アローラのサンドパンに、アローラのサンドのこおりのつぶて）", () => {
    expect(getPokemonDetail("sandslash-alola")?.moves).toContain("こおりのつぶて");
  });

  test("規則で決まらない進化前の姿は、手で指定した姿の技を持つ（イダイトウに、しろすじのバスラオのおはかまいり）", () => {
    expect(getPokemonDetail("basculegion-male")?.moves).toContain("おはかまいり");
    expect(getPokemonDetail("basculegion-female")?.moves).toContain("おはかまいり");
  });

  test("ドーブルは、スケッチで覚えられるほかのポケモンの技（キノコのほうし）を持つ", () => {
    expect(getPokemonDetail("smeargle")?.moves).toContain("キノコのほうし");
  });

  test("ネクロズマの日食の姿にメテオドライブ、月食の姿にシャドーレイがある（合体した時に覚える技）", () => {
    expect(getPokemonDetail("necrozma-dusk")?.moves).toContain("メテオドライブ");
    expect(getPokemonDetail("necrozma-dawn")?.moves).toContain("シャドーレイ");
  });
});

describe("スカーレット・バイオレットで使えるポケモンが入っている", () => {
  test("追加コンテンツのポケモン（碧の仮面のオーガポン・藍の円盤のテラパゴス）が入っている", () => {
    expect(listIds()).toEqual(expect.arrayContaining(["ogerpon", "terapagos"]));
  });

  test("ゲームの中には出てこないが、HOMEから移せるポケモン（ラブトロス・アヤシシ）が入っている", () => {
    const names = getPokemonList().map((p) => p.nameJa);
    expect(names).toEqual(expect.arrayContaining(["ラブトロス", "アヤシシ"]));
  });
});

describe("同じ図鑑の番号でタイプが違う姿は、別々に入っている", () => {
  test("ケンタロスと、パルデアの3つの姿が、それぞれ違う印・名前・タイプで入っている", () => {
    const tauros = getPokemonList().filter((p) => p.dexNumber === 128);
    expect(tauros.map((p) => [p.id, p.nameJa, p.types])).toEqual([
      ["tauros", "ケンタロス", ["ノーマル"]],
      ["tauros-paldea-combat-breed", "ケンタロス（パルデアのすがた・かくとう）", ["かくとう"]],
      ["tauros-paldea-blaze-breed", "ケンタロス（パルデアのすがた・かくとう・ほのお）", ["かくとう", "ほのお"]],
      ["tauros-paldea-aqua-breed", "ケンタロス（パルデアのすがた・かくとう・みず）", ["かくとう", "みず"]],
    ]);
  });

  test("ロトムと、ウォッシュロトムが別々に入っている", () => {
    expect(getPokemonDetail("rotom")?.types).toEqual(["でんき", "ゴースト"]);
    expect(getPokemonDetail("rotom-wash")?.nameJa).toBe("ロトム（ウォッシュロトム）");
    expect(getPokemonDetail("rotom-wash")?.types).toEqual(["でんき", "みず"]);
  });
});

describe("対象外のポケモンが入っていない", () => {
  test("SVに移せないポケモン（トゲピー）が入っていない", () => {
    expect(listIds()).not.toContain("togepi");
  });

  test("SVでは使えないメガシンカの姿（メガリザードンX）が入っていない", () => {
    expect(listIds()).not.toContain("charizard-mega-x");
  });

  test("戦闘中だけの姿（イルカマンのマイティフォルム）は入らず、基本の姿だけが入っている", () => {
    expect(listIds()).toContain("palafin-zero");
    expect(listIds()).not.toContain("palafin-hero");
  });

  test("PokéAPIに印が無い戦闘中だけの姿（メテノのコアの姿）は入らず、流星の姿だけが入っている", () => {
    expect(getPokemonList().filter((p) => p.dexNumber === 774).map((p) => p.id)).toEqual(["minior-red-meteor"]);
  });

  test("タイプ・特性・種族値がすべて同じ姿（コライドンの乗り物の形）は、1つにまとまっている", () => {
    expect(getPokemonList().filter((p) => p.dexNumber === 1007).map((p) => p.id)).toEqual(["koraidon"]);
  });
});

describe("一覧と詳しいデータがそろっている", () => {
  test("一覧のどのポケモンにも、同じ印・名前・タイプの詳しいデータがある", () => {
    for (const p of getPokemonList()) {
      const detail = getPokemonDetail(p.id);
      expect([detail?.id, detail?.nameJa, detail?.types]).toEqual([p.id, p.nameJa, p.types]);
    }
  });

  test("印と日本語名に重なりが無い", () => {
    const list = getPokemonList();
    expect(new Set(list.map((p) => p.id)).size).toBe(list.length);
    expect(new Set(list.map((p) => p.nameJa)).size).toBe(list.length);
  });

  test("無い印を渡すと、詳しいデータは返らない", () => {
    expect(getPokemonDetail("no-such-pokemon")).toBeUndefined();
  });
});
