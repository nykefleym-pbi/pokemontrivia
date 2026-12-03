// Characterization/wiring test for WhosThatPokemon after Phase 4's
// server-authority wiring: round generation and reward grant now flow
// through startWhosThat()/submitWhosThat() (the whos-that Edge Function),
// not a client-generated makeRound() + direct store mutations. Mirrors the
// discipline used for Mega Raid/Daily Quest — render the REAL component via
// RTL and drive it through scripted plays.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => options,
  useNavigate: () => vi.fn(),
}));

const { playCryNow } = vi.hoisted(() => ({ playCryNow: vi.fn() }));
vi.mock("@/lib/audio", () => ({
  playCry: vi.fn(),
  playCryNow,
  playSfx: vi.fn(),
  stopBgm: vi.fn(),
  revealPokemon: vi.fn(),
  playWhosThatShout: vi.fn(),
}));

vi.mock("@/lib/social", () => ({ syncActivity: vi.fn().mockResolvedValue(undefined) }));

const { startWhosThat, submitWhosThat } = vi.hoisted(() => ({
  startWhosThat: vi.fn(),
  submitWhosThat: vi.fn(),
}));
vi.mock("@/services/client/whos-that", () => ({ startWhosThat, submitWhosThat }));

import { WhosThatPokemon } from "./whos-that-pokemon";
import { useGameStore } from "@/lib/store";
import { findPokemon } from "@/lib/pokemon-data";
import type { WhosThatRound } from "@/lib/whos-that";

const PARTNER = findPokemon(1)!; // Bulbasaur

const ROUND_1A: WhosThatRound = {
  monId: 25, // Pikachu
  name: "Pikachu",
  types: ["electric"],
  mode: "1A",
  isShiny: false,
  rewardId: "potion",
  rewardName: "Potion",
  rewardIcon: "/icons/potion.png",
  cropBack: false,
  cropDX: 0,
  cropDY: 0,
  choices: ["Pikachu", "Raichu", "Pichu", "Eevee"],
};

const ROUND_1B: WhosThatRound = { ...ROUND_1A, mode: "1B" };

let initialStoreState: ReturnType<typeof useGameStore.getState>;

beforeEach(() => {
  if (!initialStoreState) initialStoreState = useGameStore.getState();
  startWhosThat.mockReset();
  submitWhosThat.mockReset();
  startWhosThat.mockResolvedValue({ locked: false, roundId: "round-1", round: ROUND_1A });
});

afterEach(() => {
  cleanup();
  useGameStore.setState(initialStoreState, true);
});

function seedStore() {
  useGameStore.setState({ ...initialStoreState, pokemon: PARTNER }, true);
}

describe("WhosThatPokemon server-authority wiring", () => {
  it("guessing correctly applies the server's returned reward and shows the win screen", async () => {
    submitWhosThat.mockResolvedValue({
      correct: true,
      reward: { xp: 100, itemId: "potion", itemQty: 1 },
      monId: 25,
      name: "Pikachu",
      isShiny: false,
    });
    seedStore();
    render(<WhosThatPokemon />);

    const input = await screen.findByPlaceholderText("Type the Pokémon's name…");
    fireEvent.change(input, { target: { value: "Pikachu" } });
    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });

    expect(await screen.findByText("Home")).toBeTruthy();
    expect(submitWhosThat).toHaveBeenCalledWith("round-1", { guessText: "Pikachu" });
    const state = useGameStore.getState();
    expect(state.xp).toBe(initialStoreState.xp + 100);
    expect(state.inventory.potion ?? 0).toBe((initialStoreState.inventory.potion ?? 0) + 1);
    expect(state.pokedex[25]).toBeTruthy();
    // Seen, not caught (Paul 2026-12-03).
    expect(state.pokedex[25]?.caught).toBeFalsy();
  });

  it("5 Clues: a wrong name shows the next clue and only the right one goes to the server", async () => {
    startWhosThat.mockResolvedValue({ locked: false, roundId: "round-6", round: { ...ROUND_1A, mode: "6" } });
    submitWhosThat.mockResolvedValue({
      correct: true,
      reward: { xp: 100, itemId: "potion", itemQty: 1 },
      monId: 25,
      name: "Pikachu",
      isShiny: false,
    });
    seedStore();
    render(<WhosThatPokemon />);

    expect(await screen.findByText("Single type: Electric")).toBeTruthy();
    expect(screen.queryByText("First found in Kanto")).toBeNull();
    const input = await screen.findByPlaceholderText("Type the Pokémon's name…");
    fireEvent.change(input, { target: { value: "Raichu" } });
    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });
    expect(screen.getByText("First found in Kanto")).toBeTruthy();
    expect(screen.getByText(/Not Raichu!/)).toBeTruthy();
    expect(submitWhosThat).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "Pikachu" } });
    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });
    expect(submitWhosThat).toHaveBeenCalledWith("round-6", { guessText: "Pikachu" });
    expect(await screen.findByText("Home")).toBeTruthy();
  });

  it("cry round: Play cry plays the cry (even with sound effects off), spends a play only when it plays, and the choices submit", async () => {
    startWhosThat.mockResolvedValue({ locked: false, roundId: "round-3", round: { ...ROUND_1A, mode: "3" } });
    submitWhosThat.mockResolvedValue({ correct: true, reward: { xp: 100, itemId: "potion", itemQty: 1 }, monId: 25, name: "Pikachu", isShiny: false });
    seedStore();
    render(<WhosThatPokemon />);

    const cry = await screen.findByRole("button", { name: /Play cry/ });
    playCryNow.mockResolvedValueOnce(false);
    await act(async () => {
      fireEvent.click(cry);
    });
    expect(playCryNow).toHaveBeenLastCalledWith(25, true);
    expect(screen.getByText(/Couldn't play the cry/)).toBeTruthy();

    playCryNow.mockResolvedValueOnce(true);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Play cry/ }));
    });
    expect(screen.getByText("2 plays left")).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Raichu" }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Pikachu" }));
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });
    expect(submitWhosThat).toHaveBeenCalledWith("round-3", { guessChoice: "Pikachu" });
  });

  it("guessing wrong applies no reward and shows the answer", async () => {
    submitWhosThat.mockResolvedValue({ correct: false, reward: null, monId: 25, name: "Pikachu", isShiny: false });
    seedStore();
    render(<WhosThatPokemon />);

    const input = await screen.findByPlaceholderText("Type the Pokémon's name…");
    fireEvent.change(input, { target: { value: "Bulbasaur" } });
    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });

    // The screen names the species that got away — that is what "shows the
    // answer" means here, and it survives the wording of the heading changing
    // (it has, twice) because it asserts the DATA rather than the copy.
    expect(await screen.findByText("Pikachu")).toBeTruthy();
    expect((await screen.findAllByText("IT FLED!")).length).toBeGreaterThan(0);
    // The wrong-guess wording, not the timeout wording. Both paths land on this
    // same screen, and telling a player who answered that they ran out of time
    // is simply false — which is what it used to say.
    expect(screen.getByText(/wasn’t the right guess/)).toBeTruthy();
    expect(screen.queryByText(/in time/)).toBeNull();
    const state = useGameStore.getState();
    expect(state.xp).toBe(initialStoreState.xp);
    expect(state.pokedex[25]).toBeFalsy();
  });

  it("running out of time shows the timeout wording, not the wrong-guess one", async () => {
    submitWhosThat.mockResolvedValue({
      correct: false,
      reward: null,
      monId: 25,
      name: "Pikachu",
      isShiny: false,
    });
    seedStore();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<WhosThatPokemon />);

    await screen.findByPlaceholderText("Type the Pokémon's name…");
    // Drain the round clock without answering. The timer resolves the round
    // with an empty guess, which is the ONLY thing distinguishing this path
    // from a wrong answer server-side — hence the explicit flag it passes.
    for (let i = 0; i < 25; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
    }

    expect((await screen.findAllByText("IT FLED!")).length).toBeGreaterThan(0);
    expect(screen.getByText(/in time/)).toBeTruthy();
    expect(screen.queryByText(/wasn’t the right guess/)).toBeNull();
    vi.useRealTimers();
  });

  it("sends the selected types for a 1B round, validated server-side", async () => {
    startWhosThat.mockResolvedValue({ locked: false, roundId: "round-2", round: ROUND_1B });
    submitWhosThat.mockResolvedValue({
      correct: true,
      reward: { xp: 100, itemId: "potion", itemQty: 1 },
      monId: 25,
      name: "Pikachu",
      isShiny: false,
    });
    seedStore();
    render(<WhosThatPokemon />);

    const typeButton = await screen.findByText("electric");
    await act(async () => {
      fireEvent.click(typeButton);
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });

    expect(await screen.findByText("Home")).toBeTruthy();
    expect(submitWhosThat).toHaveBeenCalledWith("round-2", { guessTypes: ["electric"] });
  });

  it("applies nothing when the server reports alreadyGranted", async () => {
    submitWhosThat.mockResolvedValue({ correct: true, alreadyGranted: true, reward: null, monId: 25, name: "Pikachu", isShiny: false });
    seedStore();
    render(<WhosThatPokemon />);

    const input = await screen.findByPlaceholderText("Type the Pokémon's name…");
    fireEvent.change(input, { target: { value: "Pikachu" } });
    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });

    await screen.findByText("Home");
    const state = useGameStore.getState();
    expect(state.xp).toBe(initialStoreState.xp);
    expect(state.inventory.potion ?? 0).toBe(initialStoreState.inventory.potion ?? 0);
  });

  it("falls back to a local guess check (no reward) when the submit call fails", async () => {
    submitWhosThat.mockRejectedValue(new Error("network down"));
    seedStore();
    render(<WhosThatPokemon />);

    const input = await screen.findByPlaceholderText("Type the Pokémon's name…");
    fireEvent.change(input, { target: { value: "Pikachu" } });
    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });

    expect(await screen.findByText("Home")).toBeTruthy();
    // No reward applied — a network failure never grants XP/items locally.
    expect(useGameStore.getState().xp).toBe(initialStoreState.xp);
  });

  it("shows the locked screen when the server reports the hourly gate is active", async () => {
    startWhosThat.mockResolvedValue({ locked: true, msToNextHour: 12 * 60 * 1000 });
    seedStore();
    render(<WhosThatPokemon />);

    expect(await screen.findByText("Play again in")).toBeTruthy();
    expect(submitWhosThat).not.toHaveBeenCalled();
  });
});
