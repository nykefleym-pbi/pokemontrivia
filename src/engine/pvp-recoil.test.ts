// Pheromosa's High Jump Kick (owner 2026-12-02): a wrong answer that breaks the streak the
// ability fired on costs recoil on top of the flat wrong-answer chip. Pinned through the real
// answer engine, which is what the pvp-live-resolve-turn Edge Function bundles.
import { describe, expect, it } from "vitest";
import { INITIAL_PVP_ENGINE_STATE, resolvePvpAnswer, type PvpAnswerInput } from "./pvp-live-answer";
import { SIGNATURE_ABILITIES, signatureRecoil } from "../lib/signature-abilities";

const wrong = (dex: number, extra: Partial<PvpAnswerInput> = {}): PvpAnswerInput => ({
  questionIndex: 4,
  correct: false,
  frozen: false,
  answerElapsedMs: 3000,
  personalTimerMs: 20000,
  selfHp: 100,
  oppHp: 100,
  maxHp: 100,
  myAttackStage: 0,
  myCritStage: 0,
  oppDefenseStage: 0,
  burned: false,
  suppressed: false,
  engine: SIGNATURE_ABILITIES[dex]?.engine,
  sigDisabled: false,
  oppType: ["normal"],
  oppSpecies: 1,
  myTypes: undefined,
  storedAbilityId: null,
  hasAnyStatus: false,
  hasConfusedStatus: false,
  hasPoisonedStatus: false,
  newCategory: false,
  questionCategory: "",
  pokedexCount: 0,
  rng: () => 0.5,
  ...extra,
});

describe("signature recoil", () => {
  it("costs Pheromosa 12 extra HP only when a wrong answer breaks a 3+ streak", () => {
    const at = (streak: number, extra?: Partial<PvpAnswerInput>) =>
      resolvePvpAnswer(wrong(795, extra), { ...INITIAL_PVP_ENGINE_STATE, streak }).selfDmg;
    expect(at(3)).toBe(20);
    expect(at(5)).toBe(20);
    expect(at(2)).toBe(8);
    expect(at(3, { suppressed: true })).toBe(8);
    expect(at(3, { sigDisabled: true })).toBe(8);
  });

  it("is nothing for rows without recoil", () => {
    expect(signatureRecoil(SIGNATURE_ABILITIES[793].engine, 5)).toBe(0);
    expect(resolvePvpAnswer(wrong(793), { ...INITIAL_PVP_ENGINE_STATE, streak: 4 }).selfDmg).toBe(8);
  });
});
