/** Generated artwork for the member profile: flat landscape covers as data URIs, no remote images. */
const uri = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="320" viewBox="0 0 960 320" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

const hills = (sky: string, sun: string, far: string, mid: string, near: string, x: number) =>
  `<rect width="960" height="320" fill="${sky}"/><circle cx="${x}" cy="112" r="46" fill="${sun}"/><path d="M0 210C110 150 190 130 300 170s190 60 300 0 230-70 360 10v140H0z" fill="${far}"/><path d="M0 262c130-70 250-60 370-20s220 20 320-34 190-30 270 24v88H0z" fill="${mid}"/><path d="M0 300c160-50 300-20 440-6s300-40 520-10v36H0z" fill="${near}"/>`

export const profileArt = {
  cover: uri(hills('#cfe3dc', '#f4c98a', '#8fbcae', '#4f8c80', '#205c54', 720)),
  checkout: uri(hills('#d9e4f2', '#f3d9a4', '#a5bede', '#6f8fbf', '#3f5f91', 250)),
  billing: uri(hills('#eee3d6', '#e8a978', '#d3b59a', '#a98263', '#6f5340', 640)),
  mobile: uri(hills('#e6def1', '#f2c0a8', '#bfaedb', '#8f7ab8', '#594887', 340)),
  system: uri(hills('#dcecdf', '#f1dc8c', '#a9cda9', '#6fa27c', '#3d6b4f', 560)),
} as const
