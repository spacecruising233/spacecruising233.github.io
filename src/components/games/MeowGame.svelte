<script lang="ts">
import Icon from "@iconify/svelte";
import { onDestroy, tick } from "svelte";

import {
	applyMeowOp,
	createMeowState,
	generateMeowLevel,
	isMeowDeadlock,
	isMeowSolved,
	type MeowLevel,
	type MeowOp,
	type MeowState,
	meowRemaining,
} from "@/games/meow.ts";
import { gameColor, pieceStyle } from "@/games/palette.ts";

interface Difficulty {
	id: string;
	name: string;
	/** 栈数；颜色数、牌数由 generateMeowLevel 贴着 k = 2n-1 的边界取。 */
	n: number;
}

const DIFFICULTIES: Difficulty[] = [
	{ id: "easy", name: "轻松", n: 3 },
	{ id: "normal", name: "标准", n: 4 },
	{ id: "hard", name: "挑战", n: 5 },
];

const DEMO_INTERVAL = 420;

let difficulty: Difficulty = DIFFICULTIES[0];
let level: MeowLevel = generateMeowLevel(difficulty.n);
let state: MeowState = createMeowState(level);
let history: MeowState[] = [];
let mode: "push" | "bottom" = "push";
let selected: number | null = null;
let message = "点击一个栈，把牌堆顶的卡牌放进去。";
let messageTone: "info" | "error" | "success" = "info";
let flashStacks: number[] = [];
let flashTimer: ReturnType<typeof setTimeout> | null = null;
let demoRunning = false;
let demoTimer: ReturnType<typeof setInterval> | null = null;
let demoIndex = 0;
let demoFinished = false;

$: solved = isMeowSolved(state);
$: deadlocked = isMeowDeadlock(state);
$: remaining = meowRemaining(state);
$: moves = history.length;
$: topCard = state.deck.length > 0 ? state.deck[0] : null;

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

function clearFlashTimer() {
	if (flashTimer !== null) {
		clearTimeout(flashTimer);
		flashTimer = null;
	}
}

function flash(stacks: number[]) {
	clearFlashTimer();
	flashStacks = stacks;
	flashTimer = setTimeout(() => {
		flashStacks = [];
		flashTimer = null;
	}, 380);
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
	clearFlashTimer();
	difficulty = nextDifficulty;
	level = generateMeowLevel(difficulty.n);
	restart();
}

function restart() {
	stopDemo();
	clearFlashTimer();
	state = createMeowState(level);
	history = [];
	mode = "push";
	selected = null;
	flashStacks = [];
	demoFinished = false;
	announce("点击一个栈，把牌堆顶的卡牌放进去。");
}

function commit(next: MeowState, affected: number[]) {
	history = [...history, state];
	state = next;
	selected = null;
	flash(affected);
	if (isMeowSolved(state)) {
		stopDemo();
	}
	// 栈很高时容器会出现滚动条，放牌后把视口拉回栈顶，保证新牌可见。
	tick().then(() => {
		for (const s of affected) {
			const el = document.querySelector<HTMLElement>(
				`[data-stack-cards="${s}"]`,
			);
			if (el) {
				el.scrollTop = 0;
			}
		}
	});
}

function undo() {
	if (demoRunning || history.length === 0) {
		return;
	}
	clearFlashTimer();
	flashStacks = [];
	state = history[history.length - 1];
	history = history.slice(0, -1);
	selected = null;
	demoFinished = false;
	announce("已撤销一步。");
}

function switchMode(next: "push" | "bottom") {
	stopDemo();
	mode = next;
	selected = null;
	if (next === "push") {
		announce("放牌模式：点击一个栈，放入牌堆顶的卡牌。");
	} else {
		announce("消底模式：依次点击两个栈，消除图案相同的栈底。");
	}
}

function pushToStack(s: number) {
	const card = state.deck[0];
	const result = applyMeowOp(state, { type: 1, stack: s });
	if (!result.ok) {
		announce(result.reason, "error");
		return;
	}
	commit(result.state, [s]);
	if (result.eliminated) {
		announce(`栈 ${s + 1} 顶部两张相同，自动消除。`, "success");
	} else {
		announce(`把 ${gameColor(card).glyph} 放入了栈 ${s + 1}。`);
	}
}

function handleStack(s: number) {
	if (demoRunning || solved) {
		return;
	}

	if (mode === "push") {
		if (state.deck.length === 0) {
			announce("牌堆已经空了，切换到「消底」把场上的牌清掉。", "error");
			return;
		}
		pushToStack(s);
		return;
	}

	if (selected === null) {
		if (state.stacks[s].length === 0) {
			announce("这个栈是空的，没有栈底可以消除。", "error");
			return;
		}
		selected = s;
		announce(`已选择栈 ${s + 1} 的栈底，再点一个图案相同的栈。`);
		return;
	}

	if (selected === s) {
		selected = null;
		announce("已取消选择。");
		return;
	}

	const result = applyMeowOp(state, { type: 2, a: selected, b: s });
	if (!result.ok) {
		announce(result.reason, "error");
		return;
	}
	const first = selected;
	commit(result.state, [first, s]);
	announce(`栈 ${first + 1} 和栈 ${s + 1} 的栈底消除了。`, "success");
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
	announce("正在演示本关的一种解法……");
	demoTimer = setInterval(() => {
		if (demoIndex >= level.solution.length) {
			stopDemo();
			if (!isMeowSolved(state)) {
				announce("演示没有走完，请重试。", "error");
			}
			return;
		}
		const op: MeowOp = level.solution[demoIndex++];
		const result = applyMeowOp(state, op);
		if (!result.ok) {
			stopDemo();
			announce(`演示失败：${result.reason}`, "error");
			return;
		}
		state = result.state;
		flash(op.type === 1 ? [op.stack] : [op.a, op.b]);
		if (isMeowSolved(state)) {
			stopDemo();
			demoFinished = true;
			announce("演示完成，全部消除。", "success");
		}
	}, DEMO_INTERVAL);
}

onDestroy(() => {
	stopDemo();
	clearFlashTimer();
});
</script>

<section class="card-base relative" aria-label="喵了个喵小游戏">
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
                        aria-label="换一关" title="换一关">
                    <Icon icon="material-symbols:casino" class="text-[1.1rem]" />
                    <span class="hidden sm:inline">换一关</span>
                </button>
            </div>
        </div>

        <!-- 状态 -->
        <div class="grid grid-cols-3 gap-2">
            <div class="stat-box">
                <span class="stat-label">未消除</span>
                <span class="stat-value">{remaining}</span>
            </div>
            <div class="stat-box">
                <span class="stat-label">已用步数</span>
                <span class="stat-value">{moves}</span>
            </div>
            <div class="stat-box">
                <span class="stat-label">参考步数</span>
                <span class="stat-value">{level.solution.length}</span>
            </div>
        </div>

        <!-- 牌堆 -->
        <div class="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.03] p-3 transition">
            <div class="flex items-center justify-between text-xs text-50 mb-2">
                <span class="font-bold text-75">牌堆</span>
                <span>剩余 {state.deck.length} 张 · 左侧为牌堆顶</span>
            </div>
            {#if topCard !== null}
                <div class="flex items-center gap-3">
                    <div class="flex flex-col items-center gap-1 shrink-0">
                        <div class="meow-card deck-big game-piece" style={pieceStyle(topCard)} role="img" aria-label={`牌堆顶：${gameColor(topCard).name}色 ${gameColor(topCard).glyph}`}>
                            {gameColor(topCard).glyph}
                        </div>
                        <span class="text-[0.65rem] text-50">牌堆顶</span>
                    </div>
                    <div class="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto hide-scrollbar py-1">
                        {#each state.deck.slice(1) as card}
                            <div class="meow-card deck-mini game-piece shrink-0" style={pieceStyle(card)} aria-hidden="true">
                                {gameColor(card).glyph}
                            </div>
                        {/each}
                        {#if state.deck.length === 1}
                            <span class="text-xs text-30 ml-1">这是最后一张</span>
                        {/if}
                    </div>
                </div>
            {:else}
                <p class="text-sm text-50 py-2">牌堆已经空了，用「消底」把场上剩下的牌清掉。</p>
            {/if}
        </div>

        <!-- 模式 -->
        <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="segmented" role="group" aria-label="操作模式">
                <button type="button" class="seg-btn" class:seg-active={mode === "push"} aria-pressed={mode === "push"}
                        on:click={() => switchMode("push")}>
                    <Icon icon="material-symbols:add-card-rounded" class="text-[1rem]" />
                    放牌
                </button>
                <button type="button" class="seg-btn" class:seg-active={mode === "bottom"} aria-pressed={mode === "bottom"}
                        on:click={() => switchMode("bottom")}>
                    <Icon icon="material-symbols:vertical-align-bottom-rounded" class="text-[1rem]" />
                    消底
                </button>
            </div>
            <p class="text-xs text-50">
                {#if mode === "push"}
                    点击一个栈，放入牌堆顶的{topCard !== null ? gameColor(topCard).glyph : "卡牌"}
                {:else if selected === null}
                    依次点击两个栈，消除图案相同的栈底
                {:else}
                    已选中栈 {selected + 1}，再点另一个栈
                {/if}
            </p>
        </div>

        <!-- 牌桌 -->
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-50">
            <span class="font-bold text-75">栈</span>
            <span>
                {level.n} 个栈 · {level.k} 种图案{level.k === 2 * level.n - 1 ? "（k = 2n-1，最紧）" : ""} · {level.m} 张牌
            </span>
        </div>
        <div class="board-scroll">
            <div class="board" class:board-wide={level.n >= 5}>
                {#each state.stacks as stack, s}
                    <button
                            type="button"
                            class="stack-block"
                            class:stack-selected={selected === s}
                            class:stack-flash={flashStacks.includes(s)}
                            aria-label={`栈 ${s + 1}，${stack.length} 张牌${stack.length > 0 ? `，栈底是${gameColor(stack[0]).name}色` : ""}`}
                            on:click={() => handleStack(s)}
                    >
                        <div class="stack-cards" data-stack-cards={s}>
                            {#each [...stack].reverse() as card}
                                <div class="meow-card stack-card game-piece" style={pieceStyle(card)} aria-hidden="true">
                                    {gameColor(card).glyph}
                                </div>
                            {/each}
                            {#if stack.length === 0}
                                <div class="stack-empty">空</div>
                            {/if}
                        </div>
                        <div class="flex items-center justify-between gap-1 px-0.5 text-[0.7rem] leading-none whitespace-nowrap">
                            <span class="font-bold text-75">栈 {s + 1}</span>
                            {#if stack.length > 0}
                                <span class="text-50" style={pieceStyle(stack[0])}>
                                    底 <span class="piece-glyph">{gameColor(stack[0]).glyph}</span>
                                </span>
                            {:else}
                                <span class="text-30">底 —</span>
                            {/if}
                        </div>
                    </button>
                {/each}
            </div>
        </div>

        <!-- 提示 -->
        {#if deadlocked}
            <div class="flex items-start gap-2 rounded-lg px-3 py-2 text-sm bg-[var(--btn-regular-bg)] text-[var(--admonitions-color-caution)] transition">
                <Icon icon="material-symbols:error-outline-rounded" class="text-[1.15rem] shrink-0 mt-0.5" />
                <span>牌堆已空，且没有两个栈的栈底相同，已经无法继续。撤销一步，或者重开本关吧。</span>
            </div>
        {:else}
            <div class={`min-h-[1.4rem] flex items-start gap-1.5 text-xs transition ${toneClass(messageTone)}`} aria-live="polite">
                {#if message !== ""}
                    <Icon icon={messageTone === "error" ? "material-symbols:error-outline-rounded" : messageTone === "success" ? "material-symbols:check-circle-outline-rounded" : "material-symbols:info-outline-rounded"}
                          class="text-[0.95rem] shrink-0" />
                {/if}
                <span>{message}</span>
            </div>
        {/if}

        <details class="rules">
            <summary>玩法说明</summary>
            <ul class="mt-2 space-y-1.5 text-xs text-75 leading-relaxed">
                <li>• 点击一个栈，把牌堆顶的卡牌放到这个栈的顶部。如果这个栈最上面的两张图案相同，它们会自动消掉。</li>
                <li>• 切换到「消底」后，依次点击两个栈：如果它们的<strong class="text-90">栈底</strong>图案相同，这两张牌会被消掉，上面的牌成为新的栈底。</li>
                <li>• 栈里的牌可以无限叠高；只要牌堆和所有栈都清空就通关了。每一关都保证有解，卡住了可以撤销或重开。</li>
            </ul>
        </details>
    </div>

    {#if solved}
        <div class="win-overlay absolute inset-0 z-30 flex items-center justify-center p-4">
            <div class="win-panel w-full max-w-sm rounded-2xl bg-[var(--card-bg)] px-6 py-8 text-center">
                <Icon icon="material-symbols:celebration-rounded" class="text-[3.5rem] text-[var(--primary)]" />
                <h3 class="text-2xl font-bold text-90 mt-2">全部消除！</h3>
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
                        换一关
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
        color: var(--btn-content);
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

    .meow-card {
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 700;
        line-height: 1;
        user-select: none;
        text-shadow: 0 1px 1px oklch(0 0 0 / 0.18);
    }
    .deck-big {
        width: 3rem;
        height: 4rem;
        border-radius: 0.6rem;
        font-size: 1.8rem;
    }
    .deck-mini {
        width: 1.55rem;
        height: 2.2rem;
        border-radius: 0.35rem;
        font-size: 0.85rem;
    }
    .stack-card {
        width: 100%;
        height: 1.8rem;
        border-radius: 0.4rem;
        font-size: 1rem;
    }

    .board-scroll {
        overflow-x: auto;
        padding: 0.15rem;
        scrollbar-width: none;
    }
    .board-scroll::-webkit-scrollbar {
        display: none;
    }
    .board {
        display: flex;
        justify-content: center;
        gap: 0.6rem;
        width: max-content;
        margin: 0 auto;
    }
    .board-wide {
        gap: 0.4rem;
    }
    .board-wide .stack-block {
        width: 4.1rem;
        padding: 0.2rem;
    }
    .stack-block {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        width: 5rem;
        flex: none;
        padding: 0.3rem;
        border-radius: 0.75rem;
        border: 1px solid transparent;
        transition: background 0.2s, border-color 0.2s, transform 0.15s;
    }
    .stack-block:hover {
        background: var(--btn-plain-bg-hover);
    }
    .stack-block:active {
        transform: scale(0.99);
    }
    .stack-selected {
        border-color: var(--primary);
        background: var(--btn-regular-bg);
    }
    .stack-cards {
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        gap: 0.15rem;
        min-height: 10rem;
        max-height: 20rem;
        overflow-y: auto;
        padding: 0.3rem;
        border-radius: 0.6rem;
        background: oklch(0.55 0.02 var(--hue) / 0.06);
        scrollbar-width: none;
    }
    .stack-cards::-webkit-scrollbar {
        display: none;
    }
    :global(.dark) .stack-cards {
        background: oklch(1 0 0 / 0.04);
    }
    .stack-empty {
        display: flex;
        align-items: center;
        justify-content: center;
        flex: 1;
        min-height: 8rem;
        font-size: 0.75rem;
        color: var(--btn-content);
        opacity: 0.45;
        border: 1px dashed var(--line-color);
        border-radius: 0.45rem;
    }
    .stack-flash .stack-cards {
        animation: stack-flash 0.38s ease-out;
    }
    @keyframes stack-flash {
        0% {
            transform: scale(1);
        }
        35% {
            transform: scale(1.025);
            filter: brightness(1.18);
        }
        100% {
            transform: scale(1);
            filter: brightness(1);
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

    @media (min-width: 768px) {
        .stack-cards {
            min-height: 12rem;
        }
    }

    @media (max-width: 640px) {
        .board {
            gap: 0.35rem;
        }
        .stack-block {
            width: 3.8rem;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .win-panel {
            animation: none;
        }
        .stack-flash .stack-cards {
            animation: none;
        }
        .stack-block,
        .seg-btn,
        .game-btn {
            transition: background 0.2s, color 0.2s;
        }
    }
</style>
