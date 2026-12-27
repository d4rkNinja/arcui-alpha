export type ChannelDrawing = { paths: string[]; dots: Array<[number, number]> }

/** Drawing data for the share rows. The ids x and linkedin are kept for compatibility; here they draw the club noticeboard and the district network. */
export const channelArt: Record<'board' | 'network', ChannelDrawing> = {
  board: {
    paths: ['M4 5.5h16v10H4z', 'M8 9h8', 'M8 12h5', 'M9 20l3-4.5 3 4.5'],
    dots: [],
  },
  network: {
    paths: ['M10.8 7.8 7.6 15', 'M13.2 7.8l3.2 7.2', 'M8.8 17.5h6.4'],
    dots: [[12, 6], [6.8, 17.5], [17.2, 17.5]],
  },
}
