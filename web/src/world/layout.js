// 大观园布局：3D 坐标的唯一来源。x 向东，z 向南，单位约 1 米；正门在南墙。
// 地点的「站位 stand」是 NPC 实际走去的位置；院落的 gate 是院门朝向。

export const BOUNDS = { x0: -80, x1: 80, z0: -62, z1: 60 };
export const WATER_LEVEL = 0;
export const GROUND = 0.45;

// ---------------------------------------------------------------- 水系
export const LAKE = { cx: 6, cz: -6, rx: 22, rz: 14 };
export const STREAMS = [
  { name: '沁芳溪', w: 2.6, pts: [[-4, 4], [-3, 16], [-5, 26], [-12, 36], [-22, 43], [-34, 50], [-52, 54], [-84, 55]] },
  { name: '翠烟溪', w: 2.0, pts: [[60, -36], [48, -26], [38, -18], [31, -10], [26, -7]] },
];

// ---------------------------------------------------------------- 山
export const HILLS = [
  { x: 64, z: -44, r: 15, h: 7.5 },   // 栊翠庵所在山坡
  { x: 46, z: -54, r: 12, h: 4 },
  { x: -64, z: -50, r: 16, h: 5 },
  { x: -72, z: 12, r: 14, h: 3 },
  { x: 24, z: -52, r: 10, h: 2.5 },
  { x: 72, z: 14, r: 10, h: 2.2 },
  { x: -40, z: 52, r: 10, h: 1.6 },
];

// ---------------------------------------------------------------- 建筑群
// type 决定 buildings.js 用哪种做法；facing 为院门朝向；w/d 为院落尺寸
export const COMPOUNDS = {
  怡红院: { type: 'courtyard', x: 41, z: 28, w: 20, d: 16, facing: 'W', roof: 'hip', color: '#b8322a', plants: ['banana', 'begonia'] },
  潇湘馆: { type: 'courtyard', x: -41, z: 22, w: 16, d: 14, facing: 'E', roof: 'gable', color: '#7a5a3a', plants: ['bamboo', 'banana', 'pear'] },
  蘅芜苑: { type: 'courtyard', x: -45, z: -36, w: 18, d: 16, facing: 'E', roof: 'hip', color: '#6d6a72', plants: ['rocks', 'vines'] },
  秋爽斋: { type: 'courtyard', x: 45, z: -6, w: 16, d: 14, facing: 'W', roof: 'hip', color: '#8c4b2f', plants: ['banana', 'phoenix'] },
  暖香坞: { type: 'courtyard', x: 27, z: -30, w: 14, d: 12, facing: 'E', roof: 'gable', color: '#7a4b3a', plants: ['osmanthus'] },
  议事厅: { type: 'courtyard', x: 65, z: 46, w: 16, d: 13, facing: 'W', roof: 'gable', color: '#8c2f2a', plants: ['pine'] },
  栊翠庵: { type: 'temple', x: 64, z: -42, w: 14, d: 12, facing: 'W', roof: 'hip', color: '#6b5a4a', plants: ['plum'] },
  稻香村: { type: 'farm', x: -61, z: -4, w: 18, d: 16, facing: 'E' },
  紫菱洲: { type: 'waterhall', x: -19, z: -23, w: 9, d: 7, rot: 0.6, color: '#8c5a7a' },
  藕香榭: { type: 'waterpavilion', x: 19, z: 1, w: 9, d: 7, rot: 0.2, color: '#8c4b2f' },
  凹晶馆: { type: 'waterpavilion', x: 2, z: -21.5, w: 7, d: 5, rot: 0, color: '#7a5a3a', small: true },
  大观楼: { type: 'tower', x: 0, z: -50, w: 22, d: 12, facing: 'S' },
  正门: { type: 'gatehouse', x: 0, z: 60, w: 14, d: 6 },
};

// ---------------------------------------------------------------- 地点站位（NPC 目标点）
export const STANDS = {
  正门: [0, 54], 翠嶂: [6, 47], 沁芳亭: [-5, 27], 葬花冢: [-14, 49],
  潇湘馆: [-40, 22], 怡红院: [40, 28], 议事厅: [64, 46], 稻香村: [-56, -4], 蘅芜苑: [-44, -36],
  紫菱洲: [-21, -27], 沁芳池: [9, 13], 藕香榭: [19, 1], 暖香坞: [26, -30], 凹晶馆: [2, -22],
  大观楼: [0, -40], 秋爽斋: [44, -6], 栊翠庵: [63, -42],
  太虚幻境: [0, 6], 薄命司: [-10, -4], 孽海情天: [10, -4],
};

// ---------------------------------------------------------------- 路网
export const NODES = {
  gate: [0, 56], g1: [0, 50], rockW: [-9, 45], rockE: [9, 45], zh: [-14, 49],
  e1: [5, 31], qfz: [-5, 27], w1: [-15, 22],
  lakeS: [9, 13.5], e2: [18, 20], yh: [29, 27], yhIn: [40, 28], e3: [30, 8], ox0: [27, 5], ox: [19, 1],
  qsG: [34, -6], qsIn: [44, -6], s2s: [35, -16], s2n: [41, -25], nxG: [36, -30], nxIn: [26, -30],
  lc1: [51, -35], lcG: [55, -42], lcIn: [63, -42],
  e4: [46, 40], ysG: [55, 46], ysIn: [64, 46],
  w2: [-26, 21], xxG: [-31, 22], xxIn: [-40, 22], w3: [-27, 4], dx: [-48, -4], dxIn: [-57, -4],
  w4: [-25, -14], zl: [-21, -27], nw: [-26, -36], hwG: [-34, -36], hwIn: [-44, -36],
  n1: [-12, -37], dg: [0, -40], aj0: [3, -29], aj: [2, -22], n2: [16, -36], zhW: [-27, 38],
  // 绕开院墙的拐点：怡红院南侧、暖香坞北侧
  yhS: [28, 42.4], nxN1: [19, -39.5], nxN2: [37, -38.5],
};
// 入园广场：玩家出生处（牌坊、菊台、银杏），植被散布时避开
export const PLAZA = { x: 5, z: 31, r: 7.5 };
export const EDGES = [
  ['gate', 'g1'], ['g1', 'rockW'], ['g1', 'rockE'], ['rockW', 'zh'], ['rockW', 'e1'], ['rockE', 'e1'],
  ['e1', 'qfz'], ['qfz', 'w1'], ['e1', 'lakeS'], ['e1', 'e2'], ['lakeS', 'e2'], ['e2', 'yh'], ['yh', 'yhIn'],
  ['e2', 'e3'], ['e3', 'ox0'], ['ox0', 'ox'], ['e3', 'qsG'], ['qsG', 'qsIn'], ['qsG', 's2s'], ['s2s', 's2n'],
  ['s2n', 'nxG'], ['nxG', 'nxIn'], ['s2n', 'lc1'], ['lc1', 'lcG'], ['lcG', 'lcIn'],
  ['yh', 'yhS'], ['rockE', 'yhS'], ['yhS', 'e4'], ['e4', 'ysG'], ['ysG', 'ysIn'],
  ['w1', 'w2'], ['w2', 'xxG'], ['xxG', 'xxIn'], ['w2', 'w3'], ['w3', 'dx'], ['dx', 'dxIn'], ['w3', 'w4'],
  ['w4', 'zl'], ['zl', 'nw'], ['nw', 'hwG'], ['hwG', 'hwIn'], ['nw', 'n1'], ['n1', 'dg'], ['dg', 'aj0'],
  ['aj0', 'aj'], ['dg', 'n2'], ['n2', 'nxN1'], ['nxN1', 'nxN2'], ['nxN2', 'nxG'], ['zh', 'zhW'], ['zhW', 'w2'], ['dx', 'nw'],
];
// 站位 → 最近的路网节点（入口）
export const STAND_NODE = {
  正门: 'g1', 翠嶂: 'rockE', 沁芳亭: 'qfz', 葬花冢: 'zh', 潇湘馆: 'xxIn', 怡红院: 'yhIn', 议事厅: 'ysIn',
  稻香村: 'dxIn', 蘅芜苑: 'hwIn', 紫菱洲: 'zl', 沁芳池: 'lakeS', 藕香榭: 'ox', 暖香坞: 'nxIn', 凹晶馆: 'aj',
  大观楼: 'dg', 秋爽斋: 'qsIn', 栊翠庵: 'lcIn',
};

// 玩家出生点 / 太虚幻境浮岛的世界坐标偏移
export const SPAWN = [4, 33];
export const TAIXU = { x: 0, y: 46, z: -150, r: 24 };
