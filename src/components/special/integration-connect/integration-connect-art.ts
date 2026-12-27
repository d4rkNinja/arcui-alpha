/** Line drawings for the night train tool glyphs. Each is a set of stroked paths on a 24 by 24 grid. */
export const connectorArt = {
  /** A hand lantern, for the crew chat. */
  dispatch: { tone: 'var(--tone-amber)', paths: ['M9 3h6', 'M10 3v2', 'M14 3v2', 'M8 9a4 4 0 0 1 8 0v8H8z', 'M7 17h10', 'M10 21h4', 'M12 9v4'] },
  /** A guard's cap, for rosters. */
  roster: { tone: 'var(--tone-violet)', paths: ['M4 15h16', 'M6 15c0-5 2.5-8 6-8s6 3 6 8', 'M9 18h6', 'M12 7V5'] },
  /** A station clock. */
  timetable: { tone: 'var(--tone-sky)', paths: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M12 7v5l3.5 2'] },
  /** A depot shed. */
  depot: { tone: 'var(--tone-teal)', paths: ['M3 11l9-6 9 6', 'M5 10v10h14V10', 'M10 20v-6h4v6'] },
  /** A signal post with two lamps. */
  signals: { tone: 'var(--tone-rose)', paths: ['M12 3v18', 'M8 5h8v4H8z', 'M8 11h8v4H8z', 'M9 21h6'] },
  /** A bunk with two berths. */
  berths: { tone: 'var(--tone-orchid)', paths: ['M4 4v16', 'M20 4v16', 'M4 9h16', 'M4 15h16', 'M7 7h4', 'M7 13h4'] },
  /** A goods wagon. */
  freight: { tone: 'var(--tone-amber)', paths: ['M3 6h18v9H3z', 'M12 6v9', 'M7 15v3', 'M17 15v3', 'M3 10h18'] },
  /** A forgotten suitcase. */
  lostprop: { tone: 'var(--tone-sky)', paths: ['M5 8h14v11H5z', 'M9 8V5h6v3', 'M5 13h14', 'M11 13v2h2v-2'] },
} as const
