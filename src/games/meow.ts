import { MAX_GAME_COLORS } from "./palette.ts";

/**
 * 「喵了个喵」的题库生成与官方题解构造。
 *
 * 关卡不靠"倒着走"来保证有解，而是随机发一副合法牌，再用 NOIP2022 官方题解的
 * k ≤ 2n-1 做法现场求一组操作。官方数据的 1~3 号点是 k = 2n-2，4~20 号点是
 * k = 2n-1，所以这里按后者（更紧的边界）来实现：
 *
 * - 始终留一根空栈当辅助栈，其余栈里同一种图案最多出现一张；
 * - 当前牌是栈顶：直接放上去消掉；
 * - 当前牌是栈底：先放进辅助栈，再用操作 2 消掉两个栈底；
 * - 当前牌没出现过：放进任意还有空位的栈；
 * - 走不下去时（其余 n-1 根栈都塞满了两张不同的牌，来的又是第 2n-1 种图案），
 *   往后扫到第一张"不是栈顶"的牌 X，分三种情况处理（见 solveMeowDeck）。
 *
 * 这样任意一副"每种图案偶数张、k ≤ 2n-1"的牌都有解。
 */
export type MeowOp =
	| { type: 1; stack: number }
	| { type: 2; a: number; b: number };

export interface MeowLevel {
	n: number;
	k: number;
	m: number;
	deck: number[];
	/** 从初始局面出发的完整解法，同时用作「演示」数据。 */
	solution: MeowOp[];
}

export interface MeowState {
	deck: number[];
	stacks: number[][];
}

export type MeowApplyResult =
	| { ok: true; state: MeowState; eliminated: boolean }
	| { ok: false; reason: string };

export function createMeowState(level: MeowLevel): MeowState {
	return {
		deck: [...level.deck],
		stacks: Array.from({ length: level.n }, () => [] as number[]),
	};
}

function cloneState(state: MeowState): MeowState {
	return {
		deck: [...state.deck],
		stacks: state.stacks.map((stack) => [...stack]),
	};
}

export function meowTop(stack: number[]): number | null {
	return stack.length > 0 ? stack[stack.length - 1] : null;
}

export function meowBottom(stack: number[]): number | null {
	return stack.length > 0 ? stack[0] : null;
}

export function meowRemaining(state: MeowState): number {
	return (
		state.deck.length +
		state.stacks.reduce((sum, stack) => sum + stack.length, 0)
	);
}

export function isMeowSolved(state: MeowState): boolean {
	return (
		state.deck.length === 0 && state.stacks.every((stack) => stack.length === 0)
	);
}

/**
 * 牌堆空了、场上还有牌，且任意两个栈的栈底都不同 —— 已经无路可走。
 * 还在牌堆没空时不做判断：那只是「暂时没消」，不是真的死局。
 */
export function isMeowDeadlock(state: MeowState): boolean {
	if (state.deck.length > 0 || isMeowSolved(state)) {
		return false;
	}
	const bottoms = state.stacks
		.map(meowBottom)
		.filter((color): color is number => color !== null);
	return new Set(bottoms).size === bottoms.length;
}

export function applyMeowOp(state: MeowState, op: MeowOp): MeowApplyResult {
	const next = cloneState(state);

	if (op.type === 1) {
		if (next.deck.length === 0) {
			return { ok: false, reason: "牌堆已经空了" };
		}
		const stack = next.stacks[op.stack];
		if (!stack) {
			return { ok: false, reason: "没有这个栈" };
		}
		const card = next.deck.shift();
		if (card === undefined) {
			return { ok: false, reason: "牌堆已经空了" };
		}
		stack.push(card);
		let eliminated = false;
		if (
			stack.length >= 2 &&
			stack[stack.length - 1] === stack[stack.length - 2]
		) {
			stack.pop();
			stack.pop();
			eliminated = true;
		}
		return { ok: true, state: next, eliminated };
	}

	if (op.a === op.b) {
		return { ok: false, reason: "需要选择两个不同的栈" };
	}
	const a = next.stacks[op.a];
	const b = next.stacks[op.b];
	if (!a || !b) {
		return { ok: false, reason: "没有这个栈" };
	}
	if (a.length === 0 || b.length === 0) {
		return { ok: false, reason: "空栈没有栈底可以消除" };
	}
	if (a[0] !== b[0]) {
		return { ok: false, reason: "两个栈底的图案不同" };
	}
	a.shift();
	b.shift();
	return { ok: true, state: next, eliminated: true };
}

export function replayMeow(level: MeowLevel): {
	state: MeowState;
	ok: boolean;
} {
	let state = createMeowState(level);
	for (const op of level.solution) {
		const result = applyMeowOp(state, op);
		if (!result.ok) {
			return { state, ok: false };
		}
		state = result.state;
	}
	return { state, ok: isMeowSolved(state) };
}

function randomInt(max: number): number {
	return Math.floor(Math.random() * max);
}

function shuffle<T>(items: T[]): T[] {
	for (let i = items.length - 1; i > 0; i--) {
		const j = randomInt(i + 1);
		[items[i], items[j]] = [items[j], items[i]];
	}
	return items;
}

export interface MeowSolution {
	ops: MeowOp[];
	/** 走了多少次"全满又来新图案"的特殊分支，用来给生成器挑边界局面。 */
	special: number;
}

/**
 * 官方 100 分构造（k ≤ 2n-1）。传入的牌堆只要每种图案是偶数张就能解。
 *
 * 平时就按 k = 2n-2 的思路走：新牌找空位、栈顶直接消、栈底借辅助栈消。
 * 真正的难点是「其余 n-1 个栈都满了、来的是第 2n-1 种图案」：
 * 此时往后看，跳过所有当前栈顶的牌（它们随后都能自由地一放一消），
 * 设第一张不是栈顶的牌为 X：
 *
 * 1. X 就是当前图案：把当前牌放进辅助栈，中间自由消，第二张 X 来时也在辅助栈消掉；
 * 2. X 是某栈 S 的栈底，S 的栈顶 Y 在中间出现奇数次：当前牌进辅助栈，中间自由消，
 *    Y 消光后 X 升到栈顶，再把 X 放上 S 消掉，S 变空，接替辅助栈；
 * 3. Y 出现偶数次：当前牌压到 S 上，中间的 Y 全塞进辅助栈成对消掉，
 *    最后把 X 放进辅助栈，与 S 的栈底做一次操作 2。
 *
 * 三种情况结束后都恢复「存在一根空栈、每栈最多两张、每种图案最多一张在场」的不变式。
 */
export function solveMeowDeck(deck: number[], n: number): MeowSolution {
	const m = deck.length;
	const cards: number[][] = Array.from({ length: n }, () => [] as number[]);
	const size = new Array<number>(n).fill(0);
	const colorCount = deck.reduce((max, color) => Math.max(max, color), -1) + 1;
	const pos = new Array<number>(colorCount).fill(-1);
	const home = new Array<number>(colorCount).fill(-1);
	const ops: MeowOp[] = [];
	const freeList: number[] = [];
	const inFree = new Array<boolean>(n).fill(false);
	let special = 0;
	let sp = n - 1;

	const addFree = (stack: number) => {
		if (!inFree[stack]) {
			inFree[stack] = true;
			freeList.push(stack);
		}
	};

	/** 惰性删除：队尾可能已经满了，弹掉再取。 */
	const takeFree = (): number => {
		while (freeList.length > 0) {
			const stack = freeList[freeList.length - 1];
			if (stack === sp || size[stack] >= 2) {
				freeList.pop();
				inFree[stack] = false;
			} else {
				return stack;
			}
		}
		return -1;
	};

	const isTop = (color: number): boolean => {
		const stack = pos[color];
		return stack !== -1 && cards[stack][size[stack] - 1] === color;
	};

	const pushCard = (stack: number, color: number) => {
		ops.push({ type: 1, stack });
		home[color] = stack;
		if (size[stack] > 0 && cards[stack][size[stack] - 1] === color) {
			size[stack]--;
			pos[color] = -1;
			addFree(stack);
		} else {
			cards[stack][size[stack]++] = color;
			pos[color] = stack;
		}
	};

	const removeBottom = (stack: number) => {
		for (let i = 1; i < size[stack]; i++) {
			cards[stack][i - 1] = cards[stack][i];
		}
		size[stack]--;
	};

	const matchBottom = (a: number, b: number) => {
		ops.push({ type: 2, a, b });
		pos[cards[a][0]] = -1;
		removeBottom(a);
		removeBottom(b);
		addFree(a);
		addFree(b);
	};

	for (let i = 0; i < n - 1; i++) {
		addFree(i);
	}

	let i = 0;
	while (i < m) {
		const card = deck[i];

		if (pos[card] !== -1) {
			const stack = pos[card];
			if (isTop(card)) {
				pushCard(stack, card);
			} else {
				pushCard(sp, card);
				matchBottom(sp, stack);
			}
			i++;
			continue;
		}

		const free = takeFree();
		if (free !== -1) {
			pushCard(free, card);
			i++;
			continue;
		}

		// 走不下去了：场上 2n-2 种图案各一张、栈全满，来的是第 2n-1 种。
		special++;
		let j = i + 1;
		while (j < m && isTop(deck[j])) {
			j++;
		}
		const next = deck[j];

		if (next === card) {
			pushCard(sp, card);
			for (let t = i + 1; t < j; t++) {
				pushCard(home[deck[t]], deck[t]);
			}
			pushCard(sp, card);
		} else {
			const target = pos[next];
			const topColor = cards[target][1];
			let count = 0;
			for (let t = i + 1; t < j; t++) {
				if (deck[t] === topColor) {
					count++;
				}
			}
			if (count % 2 === 1) {
				pushCard(sp, card);
				for (let t = i + 1; t < j; t++) {
					pushCard(home[deck[t]], deck[t]);
				}
				pushCard(target, next);
				const previous = sp;
				sp = target;
				addFree(previous);
			} else {
				pushCard(target, card);
				for (let t = i + 1; t < j; t++) {
					if (deck[t] === topColor) {
						pushCard(sp, topColor);
					} else {
						pushCard(home[deck[t]], deck[t]);
					}
				}
				pos[topColor] = target;
				home[topColor] = target;
				pushCard(sp, next);
				matchBottom(sp, target);
			}
		}

		// deck[i..j] 都已经被这次特殊处理消费掉了。
		i = j + 1;
	}

	return { ops, special };
}

/**
 * 发牌。`rounds` 让每种图案都在第一轮出现一次（最贴近"栈全被填满"的边界），
 * `shuffle` 是完全随机。
 */
function buildDeck(
	colorCount: number,
	cardCount: number,
	shape: "shuffle" | "rounds",
): number[] {
	const counts = new Array<number>(colorCount).fill(2);
	let left = cardCount - colorCount * 2;
	while (left >= 2) {
		counts[randomInt(colorCount)] += 2;
		left -= 2;
	}

	const deck: number[] = [];
	if (shape === "shuffle") {
		for (let color = 0; color < colorCount; color++) {
			for (let i = 0; i < counts[color]; i++) {
				deck.push(color);
			}
		}
		return shuffle(deck);
	}

	const remain = [...counts];
	while (deck.length < cardCount) {
		const available: number[] = [];
		for (let color = 0; color < colorCount; color++) {
			if (remain[color] > 0) {
				available.push(color);
			}
		}
		if (available.length === 0) {
			break;
		}
		shuffle(available);
		for (const color of available) {
			deck.push(color);
			remain[color]--;
		}
	}
	return deck;
}

/**
 * 每个难度只给栈数，颜色数和牌数贴着官方数据的边界取：
 * k 在 2n-1（最紧）和 2n-2 之间偏向前者，牌数在 2k 和 2k+4 之间偏向 2k。
 */
export function generateMeowLevel(n: number): MeowLevel {
	const stackCount = Math.max(2, n);
	const tight = Math.min(MAX_GAME_COLORS, 2 * stackCount - 1);
	const loose = Math.min(tight, Math.max(2, 2 * stackCount - 2));
	const colorCount = Math.random() < 0.75 || tight === loose ? tight : loose;
	const extra = [0, 0, 0, 2, 2, 4][randomInt(6)];
	const cardCount = 2 * colorCount + extra;

	// 多生成几副，挑"特殊分支"触发最多的那副，让局面更贴近边界。
	let best: MeowLevel | null = null;
	let bestScore = -1;
	const attempts = 24;
	for (let attempt = 0; attempt < attempts; attempt++) {
		const shape = attempt % 2 === 0 ? "rounds" : "shuffle";
		const deck = buildDeck(colorCount, cardCount, shape);
		const { ops, special } = solveMeowDeck(deck, stackCount);
		const score = special * attempts + randomInt(attempts);
		if (score > bestScore) {
			bestScore = score;
			best = {
				n: stackCount,
				k: colorCount,
				m: deck.length,
				deck,
				solution: ops,
			};
		}
	}

	if (best === null) {
		throw new Error("生成关卡失败");
	}
	return best;
}
