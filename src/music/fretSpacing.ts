/** Position of a fret between the nut (0) and the last drawn fret (1), using equal-temperament spacing. */
export function fretFraction(fret: number, fretCount: number): number {
  return (1 - 2 ** (-fret / 12)) / (1 - 2 ** (-fretCount / 12));
}
