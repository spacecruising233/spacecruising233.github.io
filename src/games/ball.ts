/**
 * 「移球游戏」的题库生成与官方题解构造。
 *
 * 现在不再用「从终局倒着打乱」来保证可解：直接随机发一副题面（n 根满柱 + 1 根空柱），
 * 再用 NOIP2020 官方题解的构造现场求一组解。
 *
 * 官方构造的核心是固定一根空柱，逐种颜色把同色球归位：
 * 先借助空柱和相邻柱造出一根"全 0 柱"，再用它把当前颜色的球全部搬到一起。
 * 下面的实现按列维护逻辑编号 p（把某一列当作空柱/全 0 柱），把操作翻译回真实柱号。
 */
export interface BallMove {
	from: number;
	to: number;
}

export interface BallLevel {
	n: number;
	m: number;
	initial: number[][];
	/** 从初始局面出发，把球全部归位的一组解。 */
	solution: BallMove[];
}

export type BallApplyResult =
	| { ok: true; pillars: number[][]; solved: boolean }
	| { ok: false; reason: string };

export function createBallState(level: BallLevel): number[][] {
	return level.initial.map((pillar) => [...pillar]);
}

export function clonePillars(pillars: number[][]): number[][] {
	return pillars.map((pillar) => [...pillar]);
}

export function isBallSolved(pillars: number[][], m: number): boolean {
	return pillars.every(
		(pillar) =>
			pillar.length === 0 ||
			(pillar.length === m && pillar.every((ball) => ball === pillar[0])),
	);
}

export function countSortedPillars(pillars: number[][], m: number): number {
	return pillars.filter(
		(pillar) =>
			pillar.length === m && pillar.every((ball) => ball === pillar[0]),
	).length;
}

export function applyBallMove(
	pillars: number[][],
	from: number,
	to: number,
	m: number,
): BallApplyResult {
	if (from === to) {
		return { ok: false, reason: "起点和终点不能是同一根柱子" };
	}
	const source = pillars[from];
	const target = pillars[to];
	if (!source || !target) {
		return { ok: false, reason: "没有这根柱子" };
	}
	if (source.length === 0) {
		return { ok: false, reason: "这根柱子上没有球" };
	}
	if (target.length >= m) {
		return { ok: false, reason: "目标柱子已经放满了" };
	}
	const next = clonePillars(pillars);
	const ball = next[from].pop();
	if (ball === undefined) {
		return { ok: false, reason: "这根柱子上没有球" };
	}
	next[to].push(ball);
	return { ok: true, pillars: next, solved: isBallSolved(next, m) };
}

export function replayBall(level: BallLevel): {
	pillars: number[][];
	ok: boolean;
} {
	let pillars = createBallState(level);
	for (const move of level.solution) {
		const result = applyBallMove(pillars, move.from, move.to, level.m);
		if (!result.ok) {
			return { pillars, ok: false };
		}
		pillars = result.pillars;
	}
	return { pillars, ok: isBallSolved(pillars, level.m) };
}

/**
 * 官方构造：1 基的柱号、球色，内部维护 a/cnt/p；对外输出 0 基操作。
 * 传入的 pillar 是 n 根满柱 + 1 根空柱，颜色 0..n-1。
 */
export function solveBallLevel(
	pillars: number[][],
	n: number,
	m: number,
): BallMove[] {
	const a: number[][] = Array.from({ length: n + 2 }, () =>
		Array(m + 1).fill(0),
	);
	const cnt: number[] = Array(n + 2).fill(0);
	const p: number[] = Array(n + 2).fill(0);
	for (let i = 1; i <= n; i++) {
		cnt[i] = m;
		for (let j = 1; j <= m; j++) {
			a[i][j] = pillars[i - 1][j - 1] + 1;
		}
	}
	cnt[n + 1] = 0;
	for (let i = 1; i <= n + 1; i++) {
		p[i] = i;
	}

	const operations: BallMove[] = [];
	const move = (x: number, y: number) => {
		operations.push({ from: x - 1, to: y - 1 });
		a[y][++cnt[y]] = a[x][cnt[x]--];
	};
	const count = (x: number, color: number) => {
		let result = 0;
		for (let i = 1; i <= m; i++) {
			if (a[x][i] === color) result++;
		}
		return result;
	};
	const top = (x: number) => a[x][cnt[x]];

	for (let now = n; now >= 3; now--) {
		let tmp = count(p[1], now);
		for (let i = 1; i <= tmp; i++) {
			move(p[now], p[now + 1]);
		}
		for (let i = 1; i <= m; i++) {
			if (top(p[1]) === now) move(p[1], p[now]);
			else move(p[1], p[now + 1]);
		}
		for (let i = 1; i <= m - tmp; i++) {
			move(p[now + 1], p[1]);
		}
		for (let i = 1; i <= m; i++) {
			if (top(p[2]) === now || cnt[p[1]] === m) move(p[2], p[now + 1]);
			else move(p[2], p[1]);
		}

		// 造出一根全 0 柱。
		[p[1], p[now]] = [p[now], p[1]];
		[p[2], p[now + 1]] = [p[now + 1], p[2]];
		for (let k = 1; k < now; k++) {
			tmp = count(p[k], now);
			for (let i = 1; i <= tmp; i++) {
				move(p[now], p[now + 1]);
			}
			for (let i = 1; i <= m; i++) {
				if (top(p[k]) === now) move(p[k], p[now]);
				else move(p[k], p[now + 1]);
			}
			[p[k], p[now + 1]] = [p[now + 1], p[k]];
			[p[k], p[now]] = [p[now], p[k]];
		}
		for (let i = 1; i < now; i++) {
			while (top(p[i]) === now) move(p[i], p[now + 1]);
		}
		for (let i = 1; i < now; i++) {
			while (cnt[p[i]] < m) move(p[now], p[i]);
		}
		// 全 1 柱已经构造好，继续处理剩下的颜色。
	}

	// n=2 时上面的大循环不会跑，单独处理颜色 1。
	const tmp = count(p[1], 1);
	for (let i = 1; i <= tmp; i++) {
		move(p[2], p[3]);
	}
	for (let i = 1; i <= m; i++) {
		if (top(p[1]) === 1) move(p[1], p[2]);
		else move(p[1], p[3]);
	}
	for (let i = 1; i <= tmp; i++) {
		move(p[2], p[1]);
	}
	for (let i = 1; i <= m - tmp; i++) {
		move(p[3], p[1]);
	}
	while (cnt[p[3]]) {
		move(p[3], p[2]);
	}
	for (let i = 1; i <= m - tmp; i++) {
		move(p[1], p[3]);
	}
	for (let i = 1; i <= m; i++) {
		if (top(p[2]) === 1) move(p[2], p[1]);
		else move(p[2], p[3]);
	}

	return operations;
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

/**
 * 边界局面：第 i 根柱子的第 j 层放颜色 (i + perm[j]) mod n。
 *
 * 这是一个拉丁方 —— 每根柱子上的 m 个球颜色两两不同，每种颜色的 m 个球也分散在
 * m 根不同的柱子上。既没有"一柱同色"可以白捡，也没有相邻同色可以顺手消掉，
 * 每一个球都必须真的搬一次；柱子越高，这个结构越接近最难的情形。
 */
function latinPillars(colorCount: number, ballCount: number): number[][] {
	const perm = shuffle(Array.from({ length: colorCount }, (_, i) => i));
	const pillars: number[][] = [];
	for (let i = 0; i < colorCount; i++) {
		const pillar: number[] = [];
		for (let j = 0; j < ballCount; j++) {
			pillar.push((i + perm[j]) % colorCount);
		}
		pillars.push(pillar);
	}
	pillars.push([]);
	return pillars;
}

/** 随机局面，但拒绝那些"太送"的：有整柱同色、或柱内相邻同色。 */
function randomPillars(colorCount: number, ballCount: number): number[][] {
	const balls: number[] = [];
	for (let color = 0; color < colorCount; color++) {
		for (let i = 0; i < ballCount; i++) {
			balls.push(color);
		}
	}

	for (let attempt = 0; attempt < 400; attempt++) {
		shuffle(balls);
		const pillars: number[][] = [];
		for (let i = 0; i < colorCount; i++) {
			pillars.push(balls.slice(i * ballCount, (i + 1) * ballCount));
		}
		pillars.push([]);
		if (isBallSolved(pillars, ballCount)) {
			continue;
		}
		if (pillars.some((pillar) => pillar.every((ball) => ball === pillar[0]))) {
			continue;
		}
		if (
			pillars.some((pillar) =>
				pillar.some((ball, index) => index > 0 && ball === pillar[index - 1]),
			)
		) {
			continue;
		}
		return pillars;
	}

	const fallback: number[][] = [];
	for (let i = 0; i < colorCount; i++) {
		fallback.push(balls.slice(i * ballCount, (i + 1) * ballCount));
	}
	fallback.push([]);
	return fallback;
}

export function generateBallLevel(n: number, m: number): BallLevel {
	const colorCount = Math.max(2, n);
	const ballCount = Math.max(2, m);

	// 六成出拉丁方（最难的边界），其余随机但筛掉了白捡的局面。
	const useLatin = ballCount <= colorCount && Math.random() < 0.6;
	const pillars = useLatin
		? latinPillars(colorCount, ballCount)
		: randomPillars(colorCount, ballCount);

	return {
		n: colorCount,
		m: ballCount,
		initial: pillars,
		solution: solveBallLevel(pillars, colorCount, ballCount),
	};
}
