/**
 * The two doors of /entrar (SIEWEB_REGISTER SW-01): families and students, and the school's
 * staff. A door only chooses the words and the photo: the code goes to the address on file
 * and the account decides where the person lands, so a wrong door never says who exists.
 * The cookie remembers the door on this device, never the person.
 */
export const DOORS = ["familias", "colegio"] as const;
export type DoorKey = (typeof DOORS)[number];

export const DOOR_COOKIE = "fp_puerta";
/** Half a year: a family that comes back after the holidays still finds its door. */
export const DOOR_COOKIE_MAX_AGE = 60 * 60 * 24 * 180;

export function parseDoor(value: unknown): DoorKey | null {
  return DOORS.includes(value as DoorKey) ? (value as DoorKey) : null;
}
