/** Small line marks for the two sample agents. Strokes use currentColor. */
export type AgentMarkKind = 'code' | 'research'

export const agentMarks: Record<AgentMarkKind, { viewBox: string; paths: readonly string[] }> = {
  code: {
    viewBox: '0 0 16 16',
    paths: ['M8 2v12', 'M2.800 5l10.400 6', 'M13.200 5 2.800 11'],
  },
  research: {
    viewBox: '0 0 16 16',
    paths: ['M8 2c.600 3.600 2.400 5.400 6 6-3.600.600-5.400 2.400-6 6-.600-3.600-2.400-5.400-6-6 3.600-.600 5.400-2.400 6-6z'],
  },
}
