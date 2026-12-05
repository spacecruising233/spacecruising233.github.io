/**
 * 两个小游戏共用的卡牌/球配色。
 *
 * 颜色不跟站点主题色走：游戏里需要多种一眼能分辨的颜色，而站点主色只有一个 hue。
 * 这里给出固定的 hue 值，明暗两套的亮度/彩度写在 main.css 的 `.game-piece` 里，
 * 保证浅色和暗色主题下都有足够的对比度。
 *
 * 顺序是「先红绿蓝、再黄粉青紫黄绿」，这样 k=3/4 的小关卡也能拿到差别最大的几种颜色。
 * 第 9 种靛色是给「喵了个喵」的 k = 2n-1 = 9 留的：色相夹在蓝和紫之间，
 * 主要靠图案（◈）区分。
 */
export interface GameColor {
	hue: number;
	glyph: string;
	name: string;
}

export const GAME_COLORS: GameColor[] = [
	{ hue: 20, glyph: "●", name: "红" },
	{ hue: 150, glyph: "◆", name: "绿" },
	{ hue: 250, glyph: "✚", name: "蓝" },
	{ hue: 55, glyph: "▲", name: "黄" },
	{ hue: 340, glyph: "⬢", name: "粉" },
	{ hue: 200, glyph: "★", name: "青" },
	{ hue: 300, glyph: "✖", name: "紫" },
	{ hue: 100, glyph: "■", name: "黄绿" },
	{ hue: 275, glyph: "◈", name: "靛" },
];

export const MAX_GAME_COLORS = GAME_COLORS.length;

export function gameColor(index: number): GameColor {
	return GAME_COLORS[index % GAME_COLORS.length];
}

export function pieceStyle(index: number): string {
	return `--piece-hue: ${gameColor(index).hue}`;
}
