// 「水豚噜噜」光标主题 · 设计基础色板
// 全部画笔都取自这一份调色板，保证 18 个光标状态的配色完全一致。

export const P = {
  // 轮廓：深可可色，保证在浅色 / 深色桌面上都清晰可辨
  outline: '#3F2C1D',
  // 噜噜的毛色（由亮到暗）
  furLight: '#F1D6B2',
  fur: '#E0B98C',
  furMid: '#C89A66',
  furDark: '#A87843',
  // 肚子 / 手掌 / 口鼻的奶油色
  cream: '#FDF3E5',
  creamDeep: '#F3E2C9',
  // 五官
  eye: '#3A2A1D',
  nose: '#5C3D2B',
  blush: '#F2A69E',
  // 点缀色
  leaf: '#8CBF74',
  leafDark: '#6A9D55',
  danger: '#C05E57',
  dangerLight: '#E08C86',
  white: '#FFFFFF',
  shadow: '#3A2617',
};

// 设计稿基准画布（正方形），所有坐标都在 0..32 的设计空间里
export const GRID = 32;
