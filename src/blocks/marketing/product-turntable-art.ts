/** Colours for the turning stone lantern. Kept here so the style sheet only uses semantic tokens. */

/** Light and shadow used to shade each slat of the lantern as it turns. */
export const SHADE_TONES: Record<string, string> = {
  '--lit': 'white',
  '--dim': 'black',
  '--ember': 'color-mix(in oklab, var(--tone-amber) 70%, white)',
}

/** Stone colours per finish id. The deep tone is used for the roof and the window lattice. */
export const FINISH_TONES: Record<string, Record<string, string>> = {
  basalt: {
    '--stone': 'color-mix(in oklab, var(--text-secondary) 70%, black)',
    '--stone-deep': 'color-mix(in oklab, var(--text-secondary) 40%, black)',
  },
  pumice: {
    '--stone': 'color-mix(in oklab, var(--tone-amber) 20%, var(--text-muted))',
    '--stone-deep': 'color-mix(in oklab, var(--tone-amber) 25%, var(--text-secondary))',
  },
  moss: {
    '--stone': 'color-mix(in oklab, var(--success) 45%, var(--text-muted))',
    '--stone-deep': 'color-mix(in oklab, var(--success) 50%, var(--text-secondary))',
  },
}

/** Returns the stone colours for a finish, falling back to basalt for ids the art does not know. */
export function finishTones(id: string): Record<string, string> {
  return FINISH_TONES[id] ?? FINISH_TONES.basalt
}
