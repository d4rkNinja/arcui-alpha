/** Generated noticeboard artwork for a coastal ferry company: small flat SVG scenes as data URIs. Original illustrations, no photographs. */
const uri = (w: number, h: number, body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

export interface MoodboardPhoto {
  src: string
  alt: string
  width: number
  height: number
}

export const moodboardPhotos: MoodboardPhoto[] = [
  {
    alt: 'A white ferry with a red funnel crossing a calm bay',
    width: 440,
    height: 340,
    src: uri(440, 340, `<rect width="440" height="340" fill="#cfe6f2"/><rect y="190" width="440" height="150" fill="#2b6f94"/><path d="M0 214h440M0 246h440M0 282h440" stroke="#8fc3da" stroke-width="2" opacity=".6"/><path d="M60 190h320l-26 44H92z" fill="#1d3a52"/><rect x="100" y="140" width="230" height="50" fill="#f5f7f8"/><rect x="150" y="104" width="130" height="36" fill="#e6ebee"/><rect x="200" y="62" width="34" height="44" fill="#c93a2b"/><path d="M200 78h34" stroke="#f5f7f8" stroke-width="6"/><path d="M116 156h200M166 120h100" stroke="#3b6a86" stroke-width="8" stroke-dasharray="14 10"/>`),
  },
  {
    alt: 'An orange lifebuoy hanging on a blue rail',
    width: 360,
    height: 400,
    src: uri(360, 400, `<rect width="360" height="400" fill="#1d4f7a"/><path d="M0 120h360M0 280h360" stroke="#e3edf4" stroke-width="12"/><circle cx="180" cy="200" r="118" fill="#f26a2e"/><path d="M180 82a118 118 0 0 1 118 118h-60a58 58 0 0 0-58-58z M180 318a118 118 0 0 1-118-118h60a58 58 0 0 0 58 58z" fill="#f8f4ee"/><circle cx="180" cy="200" r="58" fill="#1d4f7a"/><path d="M62 200a118 118 0 0 0 236 0" stroke="#7a2f10" stroke-width="3" fill="none" opacity=".35"/>`),
  },
  {
    alt: 'Coiled mooring rope on a weathered wooden quay',
    width: 400,
    height: 400,
    src: uri(400, 400, `<rect width="400" height="400" fill="#8a6a4a"/><path d="M0 70h400M0 150h400M0 230h400M0 310h400M0 390h400" stroke="#5e4630" stroke-width="5"/><path d="M90 0v70M250 70v80M160 150v80M320 230v80M60 310v80" stroke="#5e4630" stroke-width="5"/><g fill="none" stroke="#e9dcc2" stroke-width="22"><circle cx="200" cy="205" r="104"/><circle cx="200" cy="205" r="72"/><circle cx="200" cy="205" r="40"/></g><g fill="none" stroke="#b9a37c" stroke-width="4" stroke-dasharray="8 12"><circle cx="200" cy="205" r="104"/><circle cx="200" cy="205" r="72"/><circle cx="200" cy="205" r="40"/></g>`),
  },
  {
    alt: 'A steel gangway rising to an open ferry door',
    width: 420,
    height: 330,
    src: uri(420, 330, `<rect width="420" height="330" fill="#e7d9c3"/><rect x="230" y="30" width="190" height="230" fill="#274a6b"/><rect x="262" y="76" width="126" height="184" fill="#f4b73a"/><rect x="272" y="86" width="106" height="174" fill="#fbe6b0"/><path d="M0 250h420v80H0z" fill="#6b7f8e"/><path d="M20 232l222-86 14 24L34 260z" fill="#c8d1d8"/><path d="M52 236l198-78M76 248l190-74M100 258l176-70" stroke="#8795a1" stroke-width="3"/><path d="M30 190l214-86" stroke="#c93a2b" stroke-width="6"/><path d="M30 190v50M120 156v54M210 120v52" stroke="#c93a2b" stroke-width="6"/>`),
  },
  {
    alt: 'Gulls resting on a row of yellow bollards at the pier',
    width: 440,
    height: 300,
    src: uri(440, 300, `<rect width="440" height="300" fill="#b8d4e4"/><rect y="170" width="440" height="130" fill="#3c6a86"/><rect y="200" width="440" height="100" fill="#5d7585"/><g fill="#f0b82a"><rect x="40" y="150" width="46" height="70" rx="10"/><rect x="140" y="150" width="46" height="70" rx="10"/><rect x="240" y="150" width="46" height="70" rx="10"/><rect x="340" y="150" width="46" height="70" rx="10"/></g><g fill="#fafafa"><ellipse cx="63" cy="128" rx="22" ry="16"/><ellipse cx="263" cy="128" rx="22" ry="16"/><ellipse cx="363" cy="132" rx="20" ry="14"/></g><g fill="#fafafa"><circle cx="48" cy="112" r="9"/><circle cx="248" cy="112" r="9"/></g><g fill="#e8942a"><path d="M38 112l-10 3 10 3zM238 112l-10 3 10 3z"/></g><path d="M0 224h440M0 252h440" stroke="#7f95a3" stroke-width="2"/>`),
  },
  {
    alt: 'A ticket kiosk with a green striped awning',
    width: 340,
    height: 400,
    src: uri(340, 400, `<rect width="340" height="400" fill="#f1e6d2"/><rect y="320" width="340" height="80" fill="#9aa7b0"/><rect x="50" y="140" width="240" height="190" fill="#2f5d7c"/><rect x="80" y="196" width="180" height="70" fill="#fdf6e4"/><rect x="80" y="196" width="180" height="70" fill="none" stroke="#1d3a52" stroke-width="6"/><path d="M96 232h60M176 232h68" stroke="#c4b99f" stroke-width="8"/><path d="M36 140h268l-24-62H60z" fill="#f4f0e6"/><path d="M60 78l-8 62M100 78l-4 62M140 78v62M180 78v62M220 78l4 62M260 78l8 62" stroke="#2c8a64" stroke-width="22" stroke-linecap="butt" opacity=".95"/><rect x="150" y="280" width="40" height="50" fill="#c4b99f"/>`),
  },
  {
    alt: 'A departures board with rows of times and a green dot beside each',
    width: 420,
    height: 360,
    src: uri(420, 360, `<rect width="420" height="360" fill="#1a2a38"/><rect x="24" y="24" width="372" height="312" fill="#0f1a24" stroke="#3b5368" stroke-width="4"/><g fill="#f4d35e"><rect x="48" y="56" width="62" height="14"/><rect x="48" y="112" width="62" height="14"/><rect x="48" y="168" width="62" height="14"/><rect x="48" y="224" width="62" height="14"/><rect x="48" y="280" width="62" height="14"/></g><g fill="#e8eef2"><rect x="140" y="56" width="140" height="14"/><rect x="140" y="112" width="110" height="14"/><rect x="140" y="168" width="160" height="14"/><rect x="140" y="224" width="124" height="14"/><rect x="140" y="280" width="148" height="14"/></g><g><circle cx="350" cy="63" r="9" fill="#46c28a"/><circle cx="350" cy="119" r="9" fill="#46c28a"/><circle cx="350" cy="175" r="9" fill="#e9a23b"/><circle cx="350" cy="231" r="9" fill="#46c28a"/><circle cx="350" cy="287" r="9" fill="#e5533f"/></g>`),
  },
  {
    alt: 'A harbour crane above stacked red and blue freight crates',
    width: 400,
    height: 440,
    src: uri(400, 440, `<rect width="400" height="440" fill="#f3d7a6"/><rect y="300" width="400" height="140" fill="#56768b"/><path d="M0 330h400M0 366h400M0 404h400" stroke="#89aabd" stroke-width="2" opacity=".6"/><rect x="40" y="250" width="110" height="50" fill="#c93a2b"/><rect x="150" y="250" width="110" height="50" fill="#2f5d9c"/><rect x="90" y="200" width="110" height="50" fill="#2f5d9c"/><rect x="200" y="200" width="110" height="50" fill="#e8a13a"/><path d="M270 300V70h26v230M270 70h-210M60 70l210-50 26 4M60 70v40" stroke="#243a4c" stroke-width="10" fill="none"/><path d="M60 110v56" stroke="#243a4c" stroke-width="3"/><rect x="38" y="166" width="44" height="14" fill="#243a4c"/>`),
  },
  {
    alt: 'A small passenger boat leaving a pale harbour at dawn',
    width: 400,
    height: 300,
    src: uri(400, 300, `<defs><linearGradient id="d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4b6a0"/><stop offset="1" stop-color="#fbe9c4"/></linearGradient></defs><rect width="400" height="170" fill="url(#d)"/><circle cx="300" cy="150" r="42" fill="#fff3d0"/><rect y="168" width="400" height="132" fill="#3d6786"/><path d="M0 196h400M0 226h400M0 258h400" stroke="#f1b88e" stroke-width="2.5" opacity=".6"/><path d="M110 198h140l-22 30H132z" fill="#23394b"/><rect x="150" y="164" width="64" height="34" fill="#f6f1e6"/><rect x="164" y="146" width="36" height="18" fill="#e6dccb"/><path d="M250 214c40 4 90 12 130 30" stroke="#e8f2f6" stroke-width="5" fill="none" opacity=".7"/>`),
  },
  {
    alt: 'A brass ship wheel set in a dark wooden wheelhouse',
    width: 380,
    height: 400,
    src: uri(380, 400, `<rect width="380" height="400" fill="#4a3426"/><path d="M0 90h380M0 190h380M0 290h380M0 390h380" stroke="#33231a" stroke-width="4"/><rect x="30" y="40" width="120" height="110" fill="#8fc0d6"/><path d="M90 40v110M30 95h120" stroke="#4a3426" stroke-width="8"/><g stroke="#d9a73a" stroke-width="12" stroke-linecap="round" fill="none"><circle cx="220" cy="250" r="86"/><path d="M220 130v240M100 250h240M135 165l170 170M305 165L135 335"/></g><circle cx="220" cy="250" r="22" fill="#d9a73a"/><circle cx="220" cy="250" r="9" fill="#4a3426"/><g fill="#d9a73a"><circle cx="220" cy="126" r="10"/><circle cx="220" cy="374" r="10"/><circle cx="96" cy="250" r="10"/><circle cx="344" cy="250" r="10"/></g>`),
  },
  {
    alt: 'White island cottages above a stone slipway',
    width: 360,
    height: 380,
    src: uri(360, 380, `<rect width="360" height="380" fill="#9ccbe0"/><path d="M0 190c70-30 140-50 360-20v210H0z" fill="#8bb36a"/><rect y="300" width="360" height="80" fill="#3f7498"/><path d="M60 380l60-120h120l60 120z" fill="#a39a8c"/><path d="M96 330h170M80 356h200" stroke="#7d7568" stroke-width="3"/><g><rect x="40" y="170" width="86" height="64" fill="#f7f3ea"/><path d="M30 172l53-40 53 40z" fill="#c64f36"/><rect x="150" y="150" width="76" height="82" fill="#f7f3ea"/><path d="M140 152l48-38 48 38z" fill="#2f5d7c"/><rect x="250" y="178" width="70" height="56" fill="#f7f3ea"/><path d="M240 180l45-34 45 34z" fill="#c64f36"/></g><g fill="#2f5d7c"><rect x="64" y="196" width="22" height="38"/><rect x="176" y="184" width="22" height="48"/><rect x="274" y="204" width="20" height="30"/></g>`),
  },
  {
    alt: 'A foghorn tower with a ferry fading into pale mist',
    width: 400,
    height: 430,
    src: uri(400, 430, `<defs><linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfd9de"/><stop offset="1" stop-color="#eef2f3"/></linearGradient></defs><rect width="400" height="430" fill="url(#m)"/><rect y="300" width="400" height="130" fill="#9fb5bf"/><rect x="40" y="110" width="70" height="230" fill="#e8ecee" stroke="#b0bcc2" stroke-width="3"/><path d="M30 110h90l-45-44z" fill="#6c7f8a"/><rect x="62" y="150" width="26" height="40" fill="#6c7f8a"/><path d="M110 138l56-12v36l-56-8z" fill="#c93a2b"/><g opacity=".45"><path d="M170 300h190l-20 30H190z" fill="#6c7f8a"/><rect x="200" y="262" width="130" height="38" fill="#f7f9fa"/><rect x="236" y="236" width="56" height="26" fill="#dce3e6"/></g><path d="M0 250c60-20 120 10 190-8s120 12 210-4v90H0z M0 350c80-20 150 10 220-4s120 8 180 0v84H0z" fill="#f5f8f9" opacity=".7"/>`),
  },
]
