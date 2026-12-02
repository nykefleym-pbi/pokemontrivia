/**
 * Which arena artwork a battle is fought on, and where its two platforms are.
 *
 * The owner supplied a Morning and an Evening field and asked for them to be
 * picked by the local clock, so a battle at 8am and one at 9pm do not look like
 * the same afternoon.
 */

export const BATTLE_FIELDS = {
  morning: "/battle/field/bg-morning-tall.png",
  evening: "/battle/field/bg-evening-tall.png",
} as const;

export type BattleFieldId = keyof typeof BATTLE_FIELDS;

/** Evening art from 18:00 to 05:59 local, morning art through the day. */
export function battleFieldIdFor(date: Date = new Date()): BattleFieldId {
  const h = date.getHours();
  return h >= 18 || h < 6 ? "evening" : "morning";
}

/**
 * The value for the `--battle-field-art` custom property.
 *
 * Both filenames contain spaces, and a bare space inside `url()` is a parse
 * error that silently drops the whole declaration — the field would just not
 * paint, with nothing in the console. `encodeURI` is not optional here.
 */
export function battleFieldCssUrl(id: BattleFieldId = battleFieldIdFor()): string {
  return `url("${encodeURI(BATTLE_FIELDS[id])}")`;
}
