# AGENTS.md

给 AI / 新协作者的工程约定。**改代码前先读这一份**，它描述的是本仓库已经形成的风格，
不是"理想风格"。新代码要长得像旧代码，而不是像另一个项目。

---

## 1. 项目概览

- 个人博客，基于 **Astro 5** + **Svelte 5** + **Tailwind CSS 3**，主题为 fuwari 的自定义分支。
- 输出纯静态站点，部署到 GitHub Pages（`site: https://spacecruising233.github.io`，`base: "/"`，
  `trailingSlash: "always"` → **所有内部链接以 `/` 结尾**）。
- 页面切换用 **Swup**（`containers: ["main", "#toc"]`），不是 Astro View Transitions。
- 搜索用 **Pagefind**（只在 `astro build` 后可用，dev 环境返回假结果）。
- 代码块用 **Expressive Code**，公式用 **KaTeX**，图标用 **astro-icon / @iconify/svelte**，
  图表用 **Mermaid**（remark 侧接入）。

目录职责：

```
src/
├─ components/
│  ├─ control/    # 可复用"控件"：ButtonLink、ButtonTag、Pagination、BackToTop
│  ├─ widget/     # 侧边栏/浮层等成块 UI：Profile、Categories、Tags、TOC、DisplaySettings…
│  ├─ misc/       # 具象实现：BannerVideo、ImageWrapper、Markdown、License
│  ├─ games/      # 小游戏 UI：MeowGame、BallGame、GameHeader
│  └─ *.astro/.svelte  # 顶部级组件：Navbar、Footer、PostCard、GameCard、PostPage、Search…
├─ layouts/       # Layout（<head>、全局变量）、MainGridLayout（栅格）
├─ pages/         # 路由；动态路由为 [...page].astro、posts/[...slug].astro；小游戏在 pages/games/
├─ games/         # 小游戏逻辑与题库生成：meow、ball、palette
├─ plugins/       # remark / rehype / expressive-code 插件（构建期）
├─ styles/        # main.css（组件层 class）、variables.styl（设计变量）、其它
├─ utils/         # url-utils、content-utils、setting-utils、date-utils
├─ i18n/          # I18nKey 枚举 + languages/*.ts
├─ constants/     # 常量（PAGE_SIZE、主题模式、banner 高度、PAGE_WIDTH…）
├─ types/         # config.ts 等类型
├─ config.ts      # 站点/导航/个人资料/许可证/代码块主题 的唯一配置入口
└─ content/       # posts/<slug>/index.md、spec/about.md
```

---

## 2. 命令（只允许 pnpm）

`package.json` 有 `preinstall: npx only-allow pnpm`，**不要用 npm / yarn / bun 安装依赖**。
pnpm 固定在 `12.14.0`（`packageManager` 字段）；`.npmrc` 里关掉了
`manage-package-manager-versions`，避免版本不一致或 store 只读时自动切换/下载。
`pnpm-lock.yaml` 里由 pnpm 12 写入的 `packageManagerDependencies` 是正常格式，不要手删；
改 pnpm 版本会连带影响 `packageManager` 与锁文件，先确认是有意为之。
仓库里有一个 `pnpm-workspace.yaml`，**只用来放依赖构建脚本的白名单**（`allowBuilds`），
不要往里加 `packages` / catalog。pnpm 12 默认 `strictDepBuilds: true`，依赖里出现没审核过的
install/postinstall 脚本时，安装会直接以 `ERR_PNPM_IGNORED_BUILDS` 失败（CI 挂的就是这一步）。
新增带安装脚本的依赖时 pnpm 会自动补一条占位项，确认后改成 `true`（允许跑）或 `false`
（明确不跑），不要留着不管。

| 命令 | 作用 |
| --- | --- |
| `pnpm dev` | 本地开发（搜索不可用，属正常） |
| `pnpm check` | `astro check`，CI 关卡，必须 **0 errors** |
| `pnpm lint` | `biome check --write ./src`（改代码后必跑，含 import 排序） |
| `pnpm format` | `biome format --write ./src` |
| `pnpm build` | `astro build && pagefind --site dist`（产物进 `dist/`） |
| `pnpm preview` | 预览构建产物（验证搜索/视频等真实行为只能靠它） |
| `pnpm new-post <name>` | 生成 `src/content/posts/<name>/` 模板 |
| `pnpm type-check` | `tsc --noEmit --isolatedDeclarations` |

CI（`.github/workflows/`）跑三件事：
`biome ci ./src --reporter=github`、`pnpm astro check`、`pnpm astro build`（Node 22/23）。

> 交付前自检顺序：`pnpm lint` → `pnpm check` → 涉及渲染/交互时 `pnpm build && pnpm preview`。
> 当前仓库状态：`biome ci ./src` 75 个文件全通过，`astro check` 0 errors —— 不要把基线弄脏。

---

## 3. 代码风格（Biome 是唯一事实来源）

配置在 `biome.json`，编辑器默认格式化器是 `biomejs.biome`，保存时自动 fix + 排序 import。

硬性规则：

- **缩进用 tab**（`indentStyle: "tab"`），**字符串用双引号**，JS/TS 语句带分号。
- import 由 Biome 自动排序并合并，别手排；未使用的 import 会被报错。
- lint 基线是 `recommended` + `style` 里的一批 error：`noParameterAssign`、
  `useConst`、`useSingleVarDeclarator`、`noUselessElse`、`useSelfClosingElements`、
  `noInferableTypes`、`useAsConstAssertion`、`useEnumInitializers`、`noUnusedTemplateLiteral`。
- `.svelte` / `.astro` / `.vue` 的 override 关掉了 `useConst`、`useImportType`、
  `noUnusedVariables`、`noUnusedImports` —— 这是为模板/框架语法让路，**不是**可以留死代码的许可。
- **`src/**/*.css` 被 Biome 忽略**：`main.css`、`variables.styl` 等手工维护，改完靠肉眼 + 预览验证。
- `src/plugins/*` 这类构建期脚本沿用双引号 + tab；`scripts/new-post.js` 是上游遗留风格（无分号，
  2 空格），**不要当样板**。

`.astro` 文件的排版是两段式，必须保持：

- **Frontmatter（`---` 之间）用 tab**（Biome 管的）；
- **模板部分用 4 空格**（Biome 不清洗 Astro 模板，这是历史习惯，别改成 tab，否则 diff 崩）。

其他习惯：

- 空 `interface Props {}` 声明每个组件的 props，`?` 标可选；无默认值的必填项不给 `?`。
- 取 `class` prop 用 `const className = Astro.props.class;`（不写进解构里）；
  其余 props 正常解构，可带默认值（`alt = "Banner"`）。
- `class:list={[className, "...", {"cond": bool}]}` 是合并 className 的标准写法；
  `style` prop 直接透传到根节点（用于传入 `animation-delay`）。
- 组件里派生出的常量（`COLLAPSED_HEIGHT`、`coverWidth`）用 `const` 提到 frontmatter 顶部。
- 注释：只解释"为什么"，可以写得较长（见 `BannerVideo.astro`）。**新改动处的注释用中文**；
  上游 fuwari 留下的英文注释原样保留，不要为了"统一语言"去翻译。不要写"这里设置了 x"这种复述代码的注释。

---

## 4. 路径别名与 import

`tsconfig.json` 提供：`@/*`、`@components/*`、`@assets/*`、`@constants/*`、`@utils/*`、
`@i18n/*`、`@layouts/*`（都指向 `src/`）。

现状是**两种并存**：`.svelte` 基本用别名（`@utils/setting-utils.ts`、`@/config`），
`.astro` 多数用相对路径（`../../utils/url-utils`）。遵循"就近沿用"：

- 改 Svelte 文件 → 用别名；
- 改 Astro 文件 → 跟随该文件已有风格，不要为了一致性批量重写 import（会制造噪音 diff）。

---

## 5. 设计系统：颜色与尺寸只能走变量

所有颜色集中在 `src/styles/variables.styl`，通过 `define({...})` 一次性声明
**「亮色 暗色」成对值**（`:root` / `:root.dark` 自动展开）。核心变量：

| 变量 | 用途 |
| --- | --- |
| `--primary` | 主色（`oklch(… var(--hue))`） |
| `--page-bg` / `--card-bg` / `--float-panel-bg` | 页面 / 卡片 / 浮层背景 |
| `--btn-content` | 按钮上的前景色 |
| `--btn-regular-bg` + `-hover` / `-active` | 实心按钮三态 |
| `--btn-plain-bg-hover` / `--btn-plain-bg-active` | 透明按钮悬停/按下 |
| `--btn-card-bg-hover` / `--btn-card-bg-active` | 卡片型按钮 |
| `--enter-btn-bg` + `-hover` / `-active` | "进入"箭头按钮（PostCard 用） |
| `--radius-large`（1rem）、`--content-delay`（150ms） | 圆角 / 入场动画延迟 |
| `--line-divider`、`--meta-divider`、`--link-underline`… | 分隔线、元信息、下划线 |

规则：

1. **禁止硬编码色值**（`#fff`、`text-blue-500`）。要么用上表变量，要么写
   `oklch(L C var(--hue))` —— 这样换主题色（hue 0–360）时整站跟着变。
   现存的例外写法是允许的：暗色实心按钮 `oklch(0.45_0.01_var(--hue))` 系列、
   横幅遮罩 `bg-black/30`、边框 `border-black/10 dark:border-white/[0.15]`。
2. 亮/暗两套用 **`dark:` 前缀**（`darkMode: "class"`），不要写 `@media (prefers-color-scheme)`；
   例外见 `variables.styl` 里的 `define()`。
3. 圆角：卡片/按钮 `rounded-lg`（8px）或 `rounded-xl`、大容器 `rounded-[var(--radius-large)]`（16px）。
4. 页面宽度用 `max-w-[var(--page-width)]`（值来自 `PAGE_WIDTH = 75` rem），不要另造宽度。
5. 布局间距用 Tailwind 步进（`p-3`、`gap-4`、`mb-3.5`）；**图标尺寸用绝对像素**
   （`text-[1.25rem]`、`text-[1.75rem]`），这是本仓库固定写法。
6. 每个交互都要有 `transition`（Tailwind 的 `transition` 类），这是主题的统一语言。
7. **小游戏棋盘的固定调色板是例外**：`src/games/palette.ts` 的 `GAME_COLORS` +
   `main.css` 里的 `.game-piece` / `.piece-glyph`。游戏需要一组一眼能分辨的固定色相
   （目前 9 种，第 9 种靛色靠图案区分），不跟 `--hue` 走；新增游戏颜色继续用这套，
   不要临时写别的色值。

---

## 6. 控件（Button 家族）

### 6.1 先认清：没有叫 `Button` 的组件

按钮是 **「全局 class + 少量封装组件」** 两层结构。新增按钮时**优先复用 class**，
只有出现复用两次以上、且语义明确的场景才封装成 `src/components/control/*.astro`。

全局 class 定义在 `src/styles/main.css` 的 `@layer components`：

| class | 语义 | 典型用法 |
| --- | --- | --- |
| `.btn-regular` | 实心块状按钮（默认底色 + 三态） | 图标按钮、Tag 药丸 |
| `.btn-plain` | 透明按钮，悬停才出底色，文字变 `--primary` | 导航项、顶栏图标按钮 |
| `.btn-plain.scale-animation` | 透明按钮 + `before` 缩放展开动画 | 顶栏、菜单项 |
| `.btn-card` | 白/暗卡片底按钮 | 分页、返回顶部 |
| `.btn-card.disabled` | 置灰且 `pointer-events-none` | 分页首尾页 |
| `.btn-regular-dark` | 暗底按钮（正文/固定深浅场景） | License、代码复制按钮 |
| `.btn-regular-dark.success` | 成功态（绿） | 复制成功 |
| `.expand-animation` | 只带 `before` 缩放底色的通用动画壳 | `.link` 的基础 |
| `.link` / `.link-lg` | 行内链接（`p-1` / `p-1.5` 负边距对齐） | 正文内链 |

尺寸约定（照抄，不要自创）：

- 方形图标按钮：`h-11 w-11 rounded-lg`（44px，触控最小尺寸），图标 `text-[1.25rem]`（顶栏）
  或 `text-[1.75rem]`（分页箭头、BackToTop）；
- 胶囊/文字按钮：`h-8~h-10 px-3~px-5 rounded-lg font-bold`；
- 交互反馈：`active:scale-90`（图标）/ `active:scale-95`（文字、卡片）；
- 需要"箭头 ↔ 悬停高亮"的卡片，参考 `PostCard.astro` 的 `group` + `group-hover:` 组合。

必须遵守的无障碍要求：

- **每个按钮/链接都要 `aria-label`**（纯文字按钮至少给 `name`），图标按钮尤其不能漏；
- 装饰性图标给 `aria-hidden="true"`；
- 图标一律 `import { Icon } from "astro-icon/components"`（Astro）或
  `import Icon from "@iconify/svelte"`（Svelte），图标名用 `material-symbols:*` / `fa6-*`
  前缀（需要新图标集时先 `pnpm add @iconify-json/<set>` 并加进 `astro.config.mjs` 的 `icon.include`）。

### 6.2 已封装的控件

**`ButtonLink`** — 分类列表用的"整行按钮"，左侧文本、可选右侧数字徽章：

```astro
<ButtonLink url={c.url} badge={String(c.count)} label={`View all posts in the ${c.name.trim()} category`}>
    {c.name.trim()}
</ButtonLink>
```

`Props: { badge?: string; url?: string; label?: string }`。外层 `<a>` 包 `<button>`，
靠 `hover:pl-3` 做内推微动。注意它的 `class:list` 用的是裸模板字符串（历史写法），修改时保持可读即可。

**`ButtonTag`** — 药丸标签，`btn-regular` + 可选前置圆点：

```astro
<ButtonTag href={getTagUrl(t.name)} label={`View all posts with the ${t.name.trim()} tag`}>
    {t.name.trim()}
</ButtonTag>
```

`Props: { size?: string; dot?: boolean; href?: string; label?: string }`（`size` 目前未使用，别依赖）。

**`Pagination`** — 归档/首页分页。`Props: { page: Page; class?: string; style?: string }`，
内部用 `btn-card` + `disabled` + `active:scale-[0.85]`，页码窗口算法（`ADJ_DIST = 2`）写在 frontmatter 里。
调用时通过 `style` 传入场动画延迟：

```astro
<Pagination class="mx-auto onload-animation" page={page} style={`animation-delay: calc(var(--content-delay) + ${len * 50}ms)`} />
```

**`BackToTop`** — 滚动到顶部；`#back-to-top-btn` + `.hide` 控制显隐，
脚本用 `<script is:raw is:inline>` 定义全局 `backToTop()`，样式用 Stylus `<style lang="stylus">`。

### 6.3 容器 / 其它通用 class

`.card-base`（卡片底：圆角 + `--card-bg` + 过渡）、`.card-shadow`、`.float-panel` +
`.float-panel-closed`（浮层：导航菜单、搜索、主题设置，靠加/删 `float-panel-closed` 开关）、
`.meta-icon`（元信息小图标底）、`.with-divider`（`/` 分隔）、`.text-90 / .text-75 / .text-50 /
.text-30 / .text-25`（文字层级，等价 `text-black/xx dark:text-white/xx`）、`.hide-scrollbar`、
`.onload-animation`（入场动画，配合 `style="animation-delay: …"`）、`.transition-swup-fade`。
小游戏另有 `.game-piece`（彩色卡牌/球）和 `.piece-glyph`（同色相的文字图案），
色相由内联的 `--piece-hue` 提供，来源见 `src/games/palette.ts`。

---

## 7. 脚本与交互约定（Swup 环境）

- **初始化必须幂等**：脚本会在首屏执行一次，Swup 换页时 `<main>` 内节点被替换。用
  `data-*` 标记去重（如 `data-video-ready`）或自定义元素 `customElements.define` 前先
  `if (!customElements.get(...))`；如需响应换页，再挂 `document.addEventListener("astro:page-load", …)`。
- 简单逻辑用 `<script>` + `getElementById`；纯内联且无需打包的用 `is:inline`（见 `BackToTop`）；
  确实要访问 `import.meta`/模块作用域时才用普通 `<script>`。
- 需要"先判断再请求"的昂贵资源（视频、大图、搜索索引）遵循 `BannerVideo.astro` 的模式：
  服务端不输出 `src` → 客户端检查能力/网络/视口 → 满足才注入，失败静默回退。
- 媒体类型由**真实扩展名**推导，别信声明；编解码由 config 里的 `codec` 字段显式声明
  （如 `av01.0.05M.08`），**不要靠文件名推断**，横幅视频就叫 `public/videos/banner.mp4`。
- 设置读写统一走 `src/utils/setting-utils.ts`（`getHue/setHue/getStoredTheme/setTheme`）。
  唯一的例外是 `Navbar.astro` 里上游遗留的内联 `switchTheme()`（直接读写 `localStorage.theme`），
  **新代码不要再照抄它**，也无需专门去重写它。

---

## 8. i18n

- 新增文案：在 `src/i18n/i18nKey.ts` 的 `enum I18nKey` 加 key，然后在
  `src/i18n/languages/` **全部 10 个文件**（en、zh_CN、zh_TW、ja、ko、es、th、vi、tr、id）
  补上对应翻译。`Translation` 是 `{[K in I18nKey]: string}` 的映射类型，缺一个就类型报错。
- 组件里用 `i18n(I18nKey.xxx)`，不要写死中文/英文；`siteConfig.lang`（当前 `zh_CN`）决定实际语言。

---

## 9. 文章（content collection）

- 位置：`src/content/posts/<slug>/index.md`；文章自己的图片**放在同一目录**（`./cover.png`），
  frontmatter 的 `image` 写同目录相对路径即可，`ImageWrapper` 靠 `import.meta.glob` 解析。
- frontmatter 字段（`src/content/config.ts` 校验）：`title`、`published`、`updated?`、`draft?`、
  `description?`、`image?`、`tags?: string[]`、`category?: string`、`lang?`。
- 正文可用：`$...$` / `$$...$$`（KaTeX）、```` ```mermaid ````、`::: tip/note/warning/…`
  （GitHub admonition 或指令式写法）、`::github{repo="owner/name"}` 卡片。
- 正文习惯：`## 01 标题` 这类带序号的二级标题；`tags` 用中文短词（`OI`、`数据结构`）、
  `category` 单值（如 `OI`）。
- 新增文章用 `pnpm new-post <name>` 生成骨架，别手抄 frontmatter。

---

## 10. 提交与协作

- 分支：直接在 `main` 上迭代（仓库现状）。提交信息用 **Conventional Commits 前缀 + 英文主题**
  （`feat: add Mermaid diagram support`、`fix: resolve astro check type error`），需要时正文用中文。
- 提交粒度：一个提交只做一件事；文章内容与技术改动分开（`feat: post <name>` 单独一条）。
- 不要提交：`dist/`、`.astro/`、`temp_res/`（已 gitignore，属本地验证脚本）、`node_modules/`。
- 不要手改：`pnpm-lock.yaml`（pnpm 12 会在 pnpm 版本变化时自动补 `packageManagerDependencies`，
  这是正常的，不要手删）、`LICENSE` / `LICENSE_fuwari`、`public/videos/*` 的编码参数。
- 大改前先 `git status`：本仓库常有未提交的横幅/视频改动在进行中。

---

## 11. 常见坑

1. `pnpm dev` 下搜不到东西是正常的（Pagefind 只在 build 后生成）；验证搜索必须 `build + preview`。
2. 内部链接**必须**过 `url()`（`src/utils/url-utils.ts`），它负责拼 `BASE_URL`；
   外部链接直接写，并加 `target="_blank" rel="noreferrer"`（或现成的 `external` 字段走 Navbar）。
3. 分页路径是 `/<page>/`，`trailingSlash: "always"`，写 `href="/about"` 会多一跳重定向。
4. 亮/暗两套色必须同时给（`text-neutral-700 dark:text-neutral-300`），只写一套在暗色下会糊。
5. Biome 不处理 `.astro` 模板缩进，也不处理 `.css`/`.styl`；这两类改完只能靠预览确认。
6. `astro check` 对 `.astro` 的类型要求 strict（`astro/tsconfigs/strict` + `strictNullChecks`），
   `page.url.prev` 这类可空值要显式判空。
7. 新增图标集 / Expressive Code 插件时，`astro.config.mjs` 与 `package.json` 要一起改，否则 CI build 失败。
8. `pnpm dev` 首屏如果一直停在「正在准备棋盘」，多半是浏览器缓存了旧的 Vite deps hash：
   停掉 dev，删 `node_modules/.vite`，重启后强刷一次。Swup 的运行时依赖已经在
   `astro.config.mjs` 的 `optimizeDeps.include` 里预构建，正常不会再触发中途 reload。
9. CI 的 `pnpm install` 报 `ERR_PNPM_IGNORED_BUILDS` 时，看报错里列出的包，去
   `pnpm-workspace.yaml` 的 `allowBuilds` 里给它们写 `true` / `false`；本地可以用
   `pnpm approve-builds` 确认「没有待审核的包」。
