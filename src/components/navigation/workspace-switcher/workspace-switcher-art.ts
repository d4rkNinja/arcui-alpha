/** Hand drawn marks for the six sample workspaces. Each is a 20 by 20 drawing on its own tile color. */
export interface WorkspaceMarkShape {
  d: string
  /** Fill the shape instead of stroking it. */
  solid?: boolean
}
export interface WorkspaceArt {
  background: string
  color: string
  shapes: WorkspaceMarkShape[]
}

export const workspaceArt: Record<string, WorkspaceArt> = {
  northwind: {
    background: '#34483c',
    color: '#f3efe4',
    shapes: [{ d: 'M3 16 5.5 9 10 5 15.5 8.5 17 16z', solid: true }],
  },
  harbor: {
    background: '#1d2a3a',
    color: '#f2c14e',
    shapes: [{ d: 'M3 17V9l7-5h7' }, { d: 'M9.5 13.5a1.6 1.6 0 1 0 3.2 0 1.6 1.6 0 1 0-3.2 0z', solid: true }],
  },
  meridian: {
    background: '#0f5c63',
    color: '#e6f4f1',
    shapes: [{ d: 'M2.5 8c1.5-2.5 3-2.5 4.5 0s3 2.5 4.5 0 3-2.5 4.5 0' }, { d: 'M2.5 13c1.5-2.5 3-2.5 4.5 0s3 2.5 4.5 0 3-2.5 4.5 0' }],
  },
  copper: {
    background: '#efe9db',
    color: '#3a342b',
    shapes: [{ d: 'M4 16 16 4' }, { d: 'M5 7.2a1.2 1.2 0 1 0 2.4 0 1.2 1.2 0 1 0-2.4 0z', solid: true }, { d: 'M12.6 13.4a1.2 1.2 0 1 0 2.4 0 1.2 1.2 0 1 0-2.4 0z', solid: true }],
  },
  lumen: {
    background: '#8c3b2a',
    color: '#fbeee0',
    shapes: [{ d: 'M2 16 8 6l3 5 2-3 5 8z', solid: true }],
  },
  atlas: {
    background: '#5b3f6e',
    color: '#f6ecff',
    shapes: [{ d: 'M2 7q5-3 8 2 3-5 8-2-5 1-8 7-3-6-8-7z', solid: true }],
  },
}

/** Sample marks for workspaces added later. They draw a plain block shape. */
export const fallbackArt: WorkspaceArt = {
  background: '#4a4f57',
  color: '#f1f1ee',
  shapes: [{ d: 'M3 16 6 8l5-3 5 4 1 7z', solid: true }],
}
