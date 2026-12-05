<script lang="ts">
import Icon from "@iconify/svelte";
import { onDestroy } from "svelte";

import {
	applyBallMove,
	type BallLevel,
	type BallMove,
	countSortedPillars,
	createBallState,
	generateBallLevel,
	isBallSolved,
} from "@/games/ball.ts";
import { gameColor, pieceStyle } from "@/games/palette.ts";

interface Difficulty {
	id: string;
	name: string;
	n: number;
	m: number;
}

const DIFFICULTIES: Difficulty[] = [
	{ id: "easy", name: "入门", n: 4, m: 3 },
	{ id: "normal", name: "标准", n: 6, m: 4 },
	{ id: "hard", name: "挑战", n: 8, m: 5 },
];

let difficulty: Difficulty = DIFFICULTIES[1];
let level: BallLevel = generateBallLevel(difficulty.n, difficulty.m);
let pillars: number[][] = createBallState(level);
let history: number[][][] = [];
let selected: number | null = null;
let message = "点击一根柱子，拿起最上面的球。";
let messageTone: "info" | "error" | "success" = "info";
let flashPillar = -1;
let shakePillar = -1;
let flashTimer: ReturnType<typeof setTimeout> | null = null;
let shakeTimer: ReturnType<typeof setTimeout> | null = null;
let demoRunning = false;
let demoTimer: ReturnType<typeof setInterval> | null = null;
let demoIndex = 0;
let demoFinished = false;

$: solved = isBallSolved(pillars, level.m);
$: sorted = countSortedPillars(pillars, level.m);
$: moves = history.length;

function announce(text: string, tone: "info" | "error" | "success" = "info") {
	message = text;
	messageTone = tone;
}

function toneClass(tone: "info" | "error" | "success"): string {
	if (tone === "error") {
		return "text-[var(--admonitions-color-caution)]";
	}
	if (tone === "success") {
		return "text-[var(--admonitions-color-tip)]";
	}
	return "text-50";
}

function clearTimers() {
	if (flashTimer !== null) {
		clearTimeout(flashTimer);
		flashTimer = null;
	}
	if (shakeTimer !== null) {
		clearTimeout(shakeTimer);
		shakeTimer = null;
	}
	flashPillar = -1;
	shakePillar = -1;
}

function flash(p: number) {
	clearTimers();
	flashPillar = p;
	flashTimer = setTimeout(() => {
		flashPillar = -1;
		flashTimer = null;
	}, 350);
}

function shake(p: number) {
	if (shakeTimer !== null) {
		clearTimeout(shakeTimer);
	}
	shakePillar = p;
	shakeTimer = setTimeout(() => {
		shakePillar = -1;
		shakeTimer = null;
	}, 320);
}

function stopDemo() {
	if (demoTimer !== null) {
		clearInterval(demoTimer);
		demoTimer = null;
	}
	demoRunning = false;
}

function resetLevel(nextDifficulty: Difficulty = difficulty) {
	stopDemo();
	clearTimers();
	difficulty = nextDifficulty;
	level = generateBallLevel(difficulty.n, difficulty.m);
	restart();
}

function restart() {
	stopDemo();
	clearTimers();
	pillars = createBallState(level);
	history = [];
	selected = null;
	demoFinished = false;
	announce("点击一根柱子，拿起最上面的球。");
}

function undo() {
	if (demoRunning || history.length === 0) {
		return;
	}
	clearTimers();
	pillars = history[history.length - 1];
	history = history.slice(0, -1);
	selected = null;
	demoFinished = false;
	announce("已撤销一步。");
}

function handlePillar(p: number) {
	if (demoRunning || solved) {
		return;
	}

	if (selected === null) {
		if (pillars[p].length === 0) {
			announce("这根柱子是空的，先选一根有球的柱子。", "error");
			shake(p);
			return;
		}
		selected = p;
		const ball = pillars[p][pillars[p].length - 1];
		announce(`拿起了${gameColor(ball).name}色的球，再点一根柱子放上去。`);
		return;
	}

	if (selected === p) {
		selected = null;
		announce("把球放回了原处。");
		return;
	}

	const from = selected;
	const ball = pillars[from][pillars[from].length - 1];
	const result = applyBallMove(pillars, from, p, level.m);
	if (!result.ok) {
		announce(result.reason, "error");
		shake(p);
		return;
	}

	const sortedBefore = countSortedPillars(pillars, level.m);
	history = [...history, pillars];
	pillars = result.pillars;
	selected = null;
	flash(p);

	const sortedAfter = countSortedPillars(pillars, level.m);
	if (result.solved) {
		stopDemo();
		announce("全部归位，完成！", "success");
	} else if (sortedAfter > sortedBefore) {
		announce("有一根柱子归位了！", "success");
	} else {
		const fromName = from < level.n ? `柱 ${from + 1}` : "备用柱";
		const toName = p < level.n ? `柱 ${p + 1}` : "备用柱";
		announce(`把${gameColor(ball).name}色的球从${fromName}移到了${toName}。`);
	}
}

function toggleDemo() {
	if (demoRunning) {
		stopDemo();
		announce("已停止演示。");
		return;
	}
	restart();
	demoRunning = true;
	demoFinished = false;
	demoIndex = 0;
	announce(`正在演示本关的一种解法…… 0/${level.solution.length}`);
	// 高柱关卡（例如 8 色 × 5 球）有 300 多步，固定 120ms 要跑 40 秒；
	// 按步数压缩到 9 秒左右，同时保留 60ms 的下限，免得快到看不清。
	const step = Math.max(
		60,
		Math.min(140, Math.round(9000 / Math.max(1, level.solution.length))),
	);
	demoTimer = setInterval(() => {
		if (demoIndex >= level.solution.length) {
			stopDemo();
			if (!isBallSolved(pillars, level.m)) {
				announce("演示没有走完，请重试。", "error");
			}
			return;
		}
		const move: BallMove = level.solution[demoIndex++];
		const result = applyBallMove(pillars, move.from, move.to, level.m);
		if (!result.ok) {
			stopDemo();
			announce(`演示失败：${result.reason}`, "error");
			return;
		}
		pillars = result.pillars;
		flash(move.to);
		if (result.solved) {
			stopDemo();
			demoFinished = true;
			announce("演示完成，所有球都归位了。", "success");
		} else if (demoIndex % 5 === 0) {
			announce(
				`正在演示本关的一种解法…… ${demoIndex}/${level.solution.length}`,
			);
		}
	}, step);
}

onDestroy(() => {
	stopDemo();
	clearTimers();
});
</script>

<section class="card-base relative" aria-label="移球游戏小游戏">
    <div class="p-4 md:p-6 flex flex-col gap-4">
        <!-- 难度 + 操作栏 -->
        <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="segmented" role="group" aria-label="难度">
                {#each DIFFICULTIES as d}
                    <button
                            type="button"
                            class="seg-btn"
                            class:seg-active={d.id === difficulty.id}
                            aria-pressed={d.id === difficulty.id}
                            on:click={() => resetLevel(d)}
                    >
                        {d.name}
                    </button>
                {/each}
            </div>

            <div class="flex flex-wrap items-center gap-1.5">
                <button type="button" class="game-btn" on:click={undo} disabled={demoRunning || moves === 0}
                        aria-label="撤销一步" title="撤销一步">
                    <Icon icon="material-symbols:undo-rounded" class="text-[1.1rem]" />
                    <span class="hidden sm:inline">撤销</span>
                </button>
                <button type="button" class="game-btn" on:click={restart} aria-label="重新开始本关" title="重新开始本关">
                    <Icon icon="material-symbols:refresh-rounded" class="text-[1.1rem]" />
                    <span class="hidden sm:inline">重开</span>
                </button>
                <button type="button" class="game-btn" class:game-btn-active={demoRunning} on:click={toggleDemo}
                        aria-label={demoRunning ? "停止演示" : "从开局演示本关解法"} title={demoRunning ? "停止演示" : "从开局演示本关解法"}>
                    <Icon icon={demoRunning ? "material-symbols:pause-rounded" : "material-symbols:play-arrow-rounded"} class="text-[1.1rem]" />
                    <span class="hidden sm:inline">{demoRunning ? "停止" : "演示"}</span>
                </button>
                <button type="button" class="game-btn game-btn-primary" on:click={() => resetLevel()}
                        aria-label="换一局" title="换一局">
                    <Icon icon="material-symbols:casino" class="text-[1.1rem]" />
                    <span class="hidden sm:inline">换一局</span>
                </button>
            </div>
        </div>

        <!-- 状态 -->
        <div class="grid grid-cols-3 gap-2">
            <div class="stat-box">
                <span class="stat-label">已用步数</span>
                <span class="stat-value">{moves}</span>
            </div>
            <div class="stat-box">
                <span class="stat-label">已归位</span>
                <span class="stat-value">{sorted}<span class="text-xs font-normal opacity-60"> / {level.n}</span></span>
            </div>
            <div class="stat-box">
                <span class="stat-label">参考步数</span>
                <span class="stat-value">{level.solution.length}</span>
            </div>
        </div>

        <!-- 柱子 -->
        <div class="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.03] p-3 transition">
            <div class="flex items-center justify-between gap-2 text-xs text-50 mb-1">
                <span class="font-bold text-75">柱子</span>
                <span>{level.n + 1} 根 · 每根最多 {level.m} 个球 · 最后一根是备用柱</span>
            </div>
            <div class="board" class:board-dense={level.n >= 7} style={`--tube-rows: ${level.m}`}>
                {#each pillars as pillar, p}
                    <button
                            type="button"
                            class="tube-btn"
                            class:tube-btn-active={selected === p}
                            aria-label={`${p < level.n ? `第 ${p + 1} 根柱子` : "备用柱"}，${pillar.length} 个球${pillar.length > 0 ? `，最上面是${gameColor(pillar[pillar.length - 1]).name}色` : ""}`}
                            aria-disabled={demoRunning || solved}
                            on:click={() => handlePillar(p)}
                    >
                        <div
                                class="tube"
                                class:is-source={selected === p}
                                class:can-drop={selected !== null && selected !== p && pillar.length < level.m}
                                class:tube-flash={flashPillar === p}
                                class:tube-shake={shakePillar === p}
                        >
                            {#each [...pillar].reverse() as ball, index}
                                <div
                                        class="ball game-piece"
                                        class:ball-picked={selected === p && index === 0}
                                        style={pieceStyle(ball)}
                                        aria-hidden="true"
                                >
                                    {gameColor(ball).glyph}
                                </div>
                            {/each}
                            {#if pillar.length === 0}
                                <span class="tube-empty">空</span>
                            {/if}
                        </div>
                        <span class="tube-label" class:label-active={selected === p}>
                            {p < level.n ? `柱 ${p + 1}` : "备用"}
                        </span>
                    </button>
                {/each}
            </div>
        </div>

        <!-- 提示 -->
        <div class={`min-h-[1.4rem] flex items-start gap-1.5 text-xs transition ${toneClass(messageTone)}`} aria-live="polite">
            {#if message !== ""}
                <Icon icon={messageTone === "error" ? "material-symbols:error-outline-rounded" : messageTone === "success" ? "material-symbols:check-circle-outline-rounded" : "material-symbols:info-outline-rounded"}
                      class="text-[0.95rem] shrink-0" />
            {/if}
            <span>{message}</span>
        </div>

        <details class="rules">
            <summary>玩法说明</summary>
            <ul class="mt-2 space-y-1.5 text-xs text-75 leading-relaxed">
                <li>• 一共有 {level.n} 种颜色，每种 {level.m} 个球，摆在 {level.n} 根柱子上，另外还有一根备用空柱。</li>
                <li>• 每次只能移动一根柱子<strong class="text-90">最上面</strong>的球，并且目标柱子不能超过 {level.m} 个球。</li>
                <li>• 把每种颜色的球都集中到同一根柱子上就通关了。点一下拿起球，再点一下放下去；点同一根柱子可以把球放回原处。</li>
            </ul>
        </details>
    </div>

    {#if solved}
        <div class="win-overlay absolute inset-0 z-30 flex items-center justify-center p-4">
            <div class="win-panel w-full max-w-sm rounded-2xl bg-[var(--card-bg)] px-6 py-8 text-center">
                <Icon icon="material-symbols:celebration-rounded" class="text-[3.5rem] text-[var(--primary)]" />
                <h3 class="text-2xl font-bold text-90 mt-2">全部分好啦！</h3>
                <p class="text-sm text-75 mt-1">
                    {#if demoFinished}
                        演示完成 · 参考解法 {level.solution.length} 步
                    {:else}
                        你用了 {moves} 步 · 参考解法 {level.solution.length} 步
                    {/if}
                </p>
                <div class="flex flex-wrap justify-center gap-2 mt-5">
                    <button type="button" class="game-btn game-btn-primary px-4" on:click={restart}>
                        <Icon icon="material-symbols:refresh-rounded" class="text-[1.05rem]" />
                        再来一次
                    </button>
                    <button type="button" class="game-btn px-4" on:click={() => resetLevel()}>
                        <Icon icon="material-symbols:casino" class="text-[1.05rem]" />
                        换一局
                    </button>
                </div>
            </div>
        </div>
    {/if}
</section>

<style>
    .segmented {
        display: inline-flex;
        align-items: center;
        gap: 0.15rem;
        padding: 0.2rem;
        border-radius: 0.75rem;
        background: var(--btn-regular-bg);
    }
    .seg-btn {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
        padding: 0.35rem 0.75rem;
        border-radius: 0.55rem;
        font-size: 0.8rem;
        font-weight: 700;
        color: var(--btn-content);
        transition: background 0.2s, color 0.2s, box-shadow 0.2s, transform 0.15s;
    }
    .seg-btn:active {
        transform: scale(0.96);
    }
    .seg-btn.seg-active {
        background: var(--card-bg);
        color: var(--primary);
        box-shadow: 0 1px 3px oklch(0 0 0 / 0.08);
    }

    .game-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.3rem;
        height: 2.25rem;
        padding: 0 0.7rem;
        border-radius: 0.6rem;
        font-size: 0.8rem;
        font-weight: 700;
        color: var(--btn-content);
        background: var(--btn-regular-bg);
        transition: background 0.2s, color 0.2s, transform 0.15s, opacity 0.2s;
    }
    .game-btn:hover:not(:disabled) {
        background: var(--btn-regular-bg-hover);
    }
    .game-btn:active:not(:disabled) {
        transform: scale(0.95);
        background: var(--btn-regular-bg-active);
    }
    .game-btn:disabled {
        opacity: 0.4;
        pointer-events: none;
    }
    .game-btn-active {
        color: var(--primary);
        background: var(--btn-regular-bg-active);
    }
    .game-btn-primary {
        background: var(--btn-regular-bg-hover);
    }

    .stat-box {
        display: flex;
        flex-direction: column;
        gap: 0.1rem;
        padding: 0.5rem 0.75rem;
        border-radius: 0.6rem;
        background: var(--btn-regular-bg);
    }
    .stat-label {
        font-size: 0.65rem;
        color: var(--btn-content);
        opacity: 0.8;
    }
    .stat-value {
        font-size: 1.05rem;
        font-weight: 700;
        line-height: 1.2;
        color: var(--btn-content);
    }

    .board {
        --ball: 2rem;
        --ball-gap: 0.2rem;
        display: flex;
        justify-content: center;
        align-items: flex-end;
        gap: 0.45rem;
        overflow-x: auto;
        padding: 0.65rem 0.15rem 0.25rem;
    }
    .tube-btn {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.35rem;
        flex: none;
        border-radius: 0.7rem;
        transition: transform 0.15s;
    }
    .tube-btn:active {
        transform: scale(0.98);
    }
    .tube {
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        align-items: center;
        gap: var(--ball-gap);
        width: calc(var(--ball) + 1rem);
        height: calc(var(--tube-rows) * (var(--ball) + var(--ball-gap)) + 0.7rem);
        padding: 0.35rem;
        border-radius: 0.45rem 0.45rem 1.3rem 1.3rem;
        background: oklch(0.55 0.02 var(--hue) / 0.06);
        border: 1px solid var(--line-color);
        transition: background 0.2s, border-color 0.2s, box-shadow 0.2s;
    }
    :global(.dark) .tube {
        background: oklch(1 0 0 / 0.04);
    }
    .tube-btn:hover .tube {
        border-color: var(--primary);
    }
    .tube.is-source {
        border-color: var(--primary);
        background: var(--btn-regular-bg);
        box-shadow: 0 0 0 2px var(--primary);
    }
    .tube.can-drop:hover {
        border-color: var(--primary);
        background: var(--btn-regular-bg);
        box-shadow: 0 0 0 2px var(--primary);
    }
    .tube-label {
        font-size: 0.68rem;
        font-weight: 700;
        color: var(--btn-content);
        opacity: 0.75;
        transition: color 0.2s, opacity 0.2s;
    }
    .tube-label.label-active {
        color: var(--primary);
        opacity: 1;
    }

    .ball {
        width: var(--ball);
        height: var(--ball);
        flex: none;
        border-radius: 9999px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: calc(var(--ball) * 0.48);
        font-weight: 700;
        line-height: 1;
        text-shadow: 0 1px 1px oklch(0 0 0 / 0.18);
        transition: transform 0.18s, box-shadow 0.18s;
    }
    .ball-picked {
        transform: translateY(-0.45rem) scale(1.06);
        box-shadow: 0 0 0 2px var(--card-bg), 0 0 0 4px var(--primary),
            0 4px 10px oklch(0 0 0 / 0.18);
        z-index: 2;
    }
    .tube-empty {
        margin: auto;
        font-size: 0.7rem;
        color: var(--btn-content);
        opacity: 0.45;
    }
    .tube-flash {
        animation: tube-flash 0.35s ease-out;
    }
    .tube-shake {
        animation: tube-shake 0.3s ease-in-out;
    }
    @keyframes tube-flash {
        0% {
            filter: brightness(1);
            transform: translateY(0);
        }
        40% {
            filter: brightness(1.18);
            transform: translateY(-2px);
        }
        100% {
            filter: brightness(1);
            transform: translateY(0);
        }
    }
    @keyframes tube-shake {
        0%,
        100% {
            transform: translateX(0);
        }
        25% {
            transform: translateX(-3px);
        }
        75% {
            transform: translateX(3px);
        }
    }

    .win-overlay {
        background: oklch(0 0 0 / 0.18);
        backdrop-filter: blur(2px);
        -webkit-backdrop-filter: blur(2px);
    }
    .win-panel {
        border: 1px solid var(--line-color);
        box-shadow: 0 16px 48px oklch(0 0 0 / 0.18);
        animation: win-pop 0.28s ease-out;
    }
    @keyframes win-pop {
        from {
            opacity: 0;
            transform: translateY(10px) scale(0.97);
        }
        to {
            opacity: 1;
            transform: none;
        }
    }

    .rules {
        border-top: 1px dashed var(--line-color);
        padding-top: 0.75rem;
    }
    .rules summary {
        cursor: pointer;
        font-size: 0.8rem;
        font-weight: 700;
        color: var(--btn-content);
        user-select: none;
    }

    @media (max-width: 640px) {
        .board {
            --ball: 1.6rem;
            --ball-gap: 0.15rem;
            gap: 0.3rem;
            justify-content: flex-start;
        }
        .board.board-dense {
            --ball: 1.35rem;
            --ball-gap: 0.1rem;
            gap: 0.2rem;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .win-panel {
            animation: none;
        }
        .tube-flash,
        .tube-shake,
        .ball-picked {
            animation: none;
            transform: none;
        }
        .tube-btn,
        .seg-btn,
        .game-btn {
            transition: background 0.2s, color 0.2s;
        }
    }
</style>
