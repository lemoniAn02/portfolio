// Stops along the journey, in order. t is where the stop sits on the path (0 – 1).
// landmark names the prop beside it, button the project name on its hotspot, reach how near counts as arrived,
// showInLowerView keeps its hotspot low on screen, and underwater marks the stop seen from under the sea.
export const stations = [
  { id: 'hero', t: 0, label: '출발' },
  { id: 'about', t: 0.11, label: '소개', landmark: '모닥불' },
  { id: 'awards', t: 0.19, label: '수상', landmark: '트로피' },
  { id: 'skills', t: 0.26, label: '기술', landmark: '이정표' },
  { id: 'roady', t: 0.42, label: 'ROADY', landmark: '순찰 로봇', button: '[AIoT] Roady' },
  { id: 'kings', t: 0.64, label: '킹스퍼레이드', landmark: '왕의 마차', button: '[게임] King’s PaRaid' },
  {
    id: 'immersed',
    t: 0.766,
    label: 'Immersed',
    landmark: '달빛 바다',
    button: '[Web] Immersed',
    reach: 0.031,
    showInLowerView: true,
    underwater: true,
  },
  { id: 'noddsay', t: 0.86, label: '노디세이', landmark: '뗏목', button: '[게임] Noddsay' },
  { id: 'home', t: 0.955, label: '집', landmark: '연락처' },
];

export const stationById = Object.fromEntries(stations.map((station) => [station.id, station]));
export const stationT = (id) => stationById[id].t;
