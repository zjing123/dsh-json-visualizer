# JSON/YAML Visualizer

在 DeepSeek Harness（DSH）右侧栏的文件预览中，以 **图形**、**树** 和 **只读源码** 三种视图查看 JSON、JSONC、YAML、YML 文件。

本插件是 [orca-json-visualizer](https://github.com/faisalmuhammad/orca-json-visualizer) 的 DSH 只读移植，并参考 [JSON-handle](https://jsonhandle.com/) 的树视图与节点面板展示方式。预览只读，不修改文件、不发起模型请求、不上传文件内容。

## 目录

- [安装](#安装)
- [使用](#使用)
- [组件与独立启停](#组件与独立启停)
- [只读与隐私](#只读与隐私)
- [限制与已知问题](#限制与已知问题)
- [常见问题](#常见问题)
- [开发与维护](#开发与维护)
- [English](#english)
- [许可证与致谢](#许可证与致谢)

## 安装

### 环境要求

- DSH `0.4.0-rc.1` 或兼容版本（插件声明 `engines.dsh: ^0.4.0-rc.1`）。
- 从 GitHub 安装时需要本机能访问 GitHub；无法访问时请使用[本地目录安装](#方式二从本地目录安装)。
- 本地目录安装需要本机已安装 Node.js（包含 `npm`），用于建立组件依赖链接。
- 仓库已包含全部构建产物，**不需要**为了安装而执行构建。

### 方式一：在 DSH 中通过 GitHub 地址安装（推荐）

1. 打开 DSH 左侧栏的 **插件** 页面。
2. 点击 **添加插件**。
3. 在 **包名或地址** 中填入仓库地址：

   ```text
   https://github.com/zjing123/dsh-json-visualizer
   ```

4. 点击 **安装**，等待安装完成。
5. 如果 DSH 提示需要重启，请按提示重启 DSH。
6. 在插件列表中确认 **JSON/YAML 可视化**（包名 `dsh-json-visualizer`）已启用。打开插件详情，在 **包含的组件** 中确认以下两个组件均已启用：
   - **JSON 可视化**（`dsh-json-visualizer`）
   - **YAML 可视化**（`dsh-yaml-visualizer`）
7. 在右侧栏 **文件** 页打开一个 `.json`、`.jsonc`、`.yaml` 或 `.yml` 文件，在预览的查看器菜单中选择对应的可视化器即可。

安装完成后应能看到：

- 插件列表中新增 **JSON/YAML 可视化**；
- 文件预览的查看器菜单中新增 **JSON 可视化** 或 **YAML 可视化**（按文件扩展名显示）；
- 插件详情页的 **设置** 中出现 **默认显示类型**。

### 方式二：从本地目录安装

> DSH 对本地目录使用链接安装，不会自动安装插件自己的组件依赖，因此需要在插件目录先执行一次 `npm install`。

1. 克隆或下载本仓库：

   ```sh
   git clone https://github.com/zjing123/dsh-json-visualizer.git
   cd dsh-json-visualizer
   ```

2. 在插件目录安装两个 `file:` 组件依赖：

   ```sh
   npm install
   ```

3. 在 DSH 的 **插件** 页面点击 **添加插件**。
4. 在 **包名或地址** 中填入插件目录的**绝对路径**（例如 `/Users/name/dsh-json-visualizer`），点击 **安装**。
5. 按提示重启 DSH（如需要），然后确认插件及两个组件已启用。
6. 打开 JSON/YAML 文件验证预览。

### 方式三：命令行安装（可选）

除了插件页面，也可以使用 `dsh plugin` 命令把插件装进指定 profile。把 `<profile>` 换成要使用的 profile 名称（DSH Desktop 通常为 `desktop`，以你本机实际 profile 为准）。

从 GitHub 安装：

```sh
dsh plugin --profile <profile> add github:zjing123/dsh-json-visualizer
```

从本地目录安装（先按方式二在插件目录执行 `npm install`）：

```sh
dsh plugin --profile <profile> add /absolute/path/to/dsh-json-visualizer
```

从离线压缩包安装：

```sh
# 在本仓库目录生成压缩包
npm pack
# 安装生成的压缩包
dsh plugin --profile <profile> add ./dsh-json-visualizer-0.1.0.tgz
```

卸载：

```sh
dsh plugin --profile <profile> remove dsh-json-visualizer
```

> 本插件目前**没有发布到 npm**，因此不能直接执行 `dsh plugin add dsh-json-visualizer` 或只输入包名安装；请使用 GitHub 地址、本地目录或 tarball。
>
> 仓库已包含构建产物，且 `package.json` 没有 `prepare` 等安装脚本，因此从 GitHub 安装时不需要为构建脚本做 `allowBuilds` 授权。如果以后加入了安装期构建脚本，需要按 DSH 官方文档在 profile 的 `pnpm-workspace.yaml` 中允许该包执行脚本。

### 更新、卸载与重新安装

- **卸载**：在 **插件** 页面打开本插件，点击 **卸载**；两个组件及其预览会一起移除。
- **更新（GitHub 安装）**：先卸载旧版，再按[方式一](#方式一在-dsh-中通过-github-地址安装推荐)重新安装。DSH 对非内置插件不提供原地更新。
- **更新（本地目录安装）**：在插件目录执行 `git pull && npm install`，然后重启 DSH；如果仍显示旧版本，可卸载后重新添加本地目录。
- **只启用一种格式**：打开插件详情，在 **包含的组件** 中关闭 **JSON 可视化** 或 **YAML 可视化**。关闭后对应格式的预览消失，另一种格式不受影响，文件仍可通过 DSH 自带的 **代码** 和 **纯文本** 查看器打开。

## 使用

### 打开文件并选择查看器

在右侧栏的 **文件** 页打开 `.json`、`.jsonc`、`.yaml` 或 `.yml` 文件。预览默认使用对应格式的可视化器（JSON 或 YAML），默认显示 **树** 视图。也可以点击预览头部的查看器菜单，在可视化器、**代码** 和 **纯文本** 之间切换。

### 图形视图

- 拖动平移、滚轮缩放；
- 底部工具条提供聚焦根节点、适应画布、放大/缩小、四种布局方向、全部折叠/展开和网格开关；
- 悬停节点查看路径、类型、源码位置和原始值；
- 点击节点可定位源码，并可使用“在源码中显示”。

### 树视图

- 按数据类型着色，键与值采用接近 JSON-handle 的配色：对象键、数组键、数组索引和基础值键使用不同颜色；
- 点击方框折叠/展开节点，也可双击键名或值折叠/展开；
- 悬停任意行时显示当前路径（例如 `JSON.manual_overrides[8933]`），底部状态栏同步显示；
- 数组右侧显示元素数量徽标；
- 由两个及以上键一致、值均为基础类型的对象组成的数组，行尾会显示表格图标，可在表格视图和树视图之间切换；
- 点击任意节点会选中它，当前选中行以浅色背景高亮。

### 节点检查面板

预览右上角的 **检查节点** 按钮可打开悬浮检查面板（默认关闭，不挤压树区域）。面板布局参考 JSON-handle 的节点弹窗，但保持只读：

- **路径 / 键**：只读输入框；
- **复制**：复制节点值（字符串不带引号，其余为格式化 JSON）；
- **复制 JSON**：复制当前选中节点及其子节点的 JSON，数字按源码中的原始写法输出，大整数不会丢失精度；
- **单行 / 格式化**：切换 JSON 文本区显示方式；
- **在源码中显示**、**展开全部**、**折叠全部**、**展开节点**、**滚动到节点**；
- **显示值**、**数组索引**、**数组长度**：控制树中对应内容的显示。

### 源码视图

以只读方式展示原始文本。优先使用 DSH 自带的只读代码查看器（语法高亮、文件内查找和复制），不可用时退回纯文本；两种方式都遵循文件预览的换行开关。

### 默认显示类型

在 **插件** 页面打开 **JSON/YAML 可视化**，在 **设置** 中修改 **默认显示类型**（图形 / 树 / 源码）。该偏好保存在当前浏览器中，两个组件共享，不影响其他浏览器或设备。

## 组件与独立启停

DSH 的 Client 插件以包为单位加载，一个包只能提供一个 Client 入口。为了能分别启停 JSON 和 YAML 的预览，本仓库由一个纯 bundle 包和两个组件包组成：

| 格式 | 组件 | 文件扩展名 | 组件行 id | 包名 |
| --- | --- | --- | --- | --- |
| JSON | JSON 可视化 | `.json`、`.jsonc` | `json-visualizer` | `dsh-json-visualizer` |
| YAML | YAML 可视化 | `.yaml`、`.yml` | `yaml-visualizer` | `dsh-yaml-visualizer` |

- 顶层包 `dsh-json-visualizer` 是 bundle，只负责通过 `cordis.patch.yml` 插入两个组件行，并提供插件页的标题、描述和图标。
- 两个组件默认都启用，可在插件详情页的 **包含的组件** 中分别开关。
- 两个组件各自注册同一个设置页（键为 `dsh-json-visualizer`），JSON 组件的 `settingsPriority` 为 `0`，YAML 组件为 `1`。两个注册可以共存，当前生效的设置页由仍启用的组件中优先级最低的一项提供；关闭 JSON 组件后，YAML 组件会自动接管设置页。
- JSON 组件与顶层 bundle 共用包名 `dsh-json-visualizer`；根 `package.json` 的 `exports["."]` 指向 `components/json/index.js`，让 Loader 按包名解析到 JSON 组件的 Host 入口。

## 只读与隐私

- 只显示当前预览已读取的文件，不修改文件，也不写入工作区；
- 不发起模型请求，不把文件内容发送到网络；
- 图形由本地打包的 `jsoncrack-react`、Reaflow 和 ELK worker 渲染；ELK worker 由 Host 半分别通过同源路径提供：
  - JSON 可视化：`/dsh-json-visualizer/elk-worker.js`
  - YAML 可视化：`/dsh-yaml-visualizer/elk-worker.js`
- 默认显示类型保存在当前浏览器的 `localStorage` 中，不写入文件，也不会同步到其他浏览器或其他设备；
- 禁用或移除插件后，对应可视化器消失，文件仍可由 DSH 自带的 **代码** 和 **纯文本** 查看器打开。

## 限制与已知问题

- **只读**：DSH 文件预览本身只读，因此不支持 Orca 的 Monaco 编辑、保存、外部修改冲突处理和 Format 操作。JSONC 注释和尾随逗号会自动识别。
- **图形与树上限**：沿用 Orca 限制：768 KiB UTF-8 源文本、128 层嵌套、500 个节点、2,000 行对象、24,000 个扫描 token、每个字面量 4,096 个字符；YAML 最多展开 100 个别名。超出时源码仍然可用。
- **整文件读取**：文件预览以 `bytes-complete` 模式读取整文件；超过 768 KiB 的文件仍会先读入再显示图形上限，超过 DSH 预览读取上限时由 DSH 报读取失败，可切换到 **代码** 或 **纯文本**。
- **行号导航**：DSH 以 `file.json:42` 形式发起的行号导航不会在可视化器中定位，请在 **代码** 查看器中查看对应行。
- **图形键盘操作**：受 JSONCrack/Reaflow 限制，图形视图以鼠标悬停、点击和工具条操作为主；源码视图支持 DSH 的键盘查找和复制。
- **界面测试**：目前没有浏览器自动化 UI 测试；验证范围包括数据层测试、类型检查、双入口构建、静态渲染测试和实时 Client 插槽注册，实际点击/视觉细节请在浏览器中确认。

## 常见问题

### 插件页已安装，但文件预览的查看器菜单没有可视化器？

1. 确认插件和对应组件在插件详情页处于启用状态；
2. 确认文件扩展名属于 `.json`、`.jsonc`、`.yaml`、`.yml`；
3. 刷新 DSH 页面或重启 DSH 后重新打开文件；
4. 确认插件安装时没有报错；从 GitHub 安装时检查本机能否访问 GitHub。

### 本地目录安装后组件缺失或加载失败？

本地目录采用链接安装，必须先进入插件目录执行：

```sh
npm install
```

然后重启 DSH。若仍然失败，可尝试卸载插件后重新添加本地目录。

### 为什么会有两个组件？

DSH 要求一个包只提供一个 Client 入口，而 JSON 和 YAML 需要能分别启停，因此拆成两个组件。只关闭其中一个时，另一种格式仍然可用。

### 为什么 JSON 组件和顶层插件包同名？

顶层包 `dsh-json-visualizer` 是 bundle，JSON 组件沿用了同一个名字以便插件页保持统一名称；YAML 组件使用独立包名 `dsh-yaml-visualizer`。DSH 通过 bundle 的 `dependencies` 绑定组件行，根 `exports["."]` 指向 JSON 组件入口。详细结构见[开发与维护](#开发与维护)。

### 可以直接输入 `dsh-json-visualizer` 安装吗？

目前不行。本插件尚未发布到 npm，请通过 GitHub 地址、本地目录或 tarball 安装，步骤见[安装](#安装)。

### 从 GitHub 安装需要允许构建脚本吗？

不需要。仓库已经包含 `components/json/client.js`、`components/yaml/client.js` 等构建产物，且 `package.json` 没有 `prepare` 等安装脚本，因此不会触发 pnpm 的构建脚本授权（`allowBuilds`）。只有自行加入安装期构建脚本时才需要按 DSH 官方文档授权。

### 支持编辑和保存吗？

不支持。本插件是只读预览；需要修改文件时，请在外部编辑器或其他工具中保存后，再回到 DSH 查看。

### 文件太大、结构太复杂怎么办？

图形和树视图有上限（见[限制与已知问题](#限制与已知问题)）；超过上限时仍可通过 **源码** 或 **代码** 查看内容。

### 如何只使用 JSON 或只使用 YAML？

在插件详情的 **包含的组件** 中关闭不需要的组件即可。关闭 JSON 后，YAML 组件会接管默认显示类型设置页。

## 开发与维护

### 仓库结构

```text
.
├── components/
│   ├── json/                 # JSON 组件：package.json、Host index.js、client.js、locale、图标
│   └── yaml/                 # YAML 组件：同上
├── src/
│   └── client/
│       ├── entries/          # json.ts / yaml.ts 两个 Client 入口
│       ├── format-plugin.ts  # 创建组件 Client 插件（预览、设置页、样式、locale）
│       ├── Visualizer.tsx    # 图形/树/源码三种视图
│       ├── TreeView.tsx      # 树视图与节点检查面板
│       ├── SettingsPage.tsx  # 默认显示类型设置页
│       ├── subset.ts         # 节点 JSON 序列化
│       ├── preferences.ts    # 跨组件同步的浏览器偏好
│       ├── locales.ts
│       └── visualizer.css
├── build/                    # 构建工具（esbuild、TypeScript、数据层测试）
├── lib/assets/               # 共享 ELK worker
├── locale/                   # bundle 级元数据（标题、描述）
├── cordis.patch.yml          # 插入两个组件行的 bundle patch
└── package.json              # 顶层 bundle 包
```

### 构建与测试

仓库内的 `build/` 是构建工具目录：

```sh
cd build
npm ci
npm run typecheck
npm run build
npm run test:data
npm run licenses
```

- `npm run build`：按两个入口 `src/client/entries/json.ts`、`src/client/entries/yaml.ts` 分别构建到 `components/json/client.js` 和 `components/yaml/client.js`，模块 id 分别为 `dsh-json-visualizer` 和 `dsh-yaml-visualizer`；
- `npm run typecheck`：临时移开根 `node_modules`（组件链接），使用 `build/node_modules` 的类型依赖检查后恢复；
- `npm run test:data`：JSON/JSONC/YAML 数据层样例测试；
- `npm run licenses`：依赖变化后刷新 `THIRD_PARTY_NOTICES.md` 和 `licenses/`；
- 插件运行时不需要这些构建依赖。

插件的打包、安装与 profile 加载规则可参考 DSH 官方文档：[打包与安装插件](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)。

> **关于 npm 发布**：当前仓库结构使用两个 `file:` 组件依赖，且顶层 bundle 与 JSON 组件共用包名 `dsh-json-visualizer`，`package.json` 声明了 `private: true`。因此它适合通过 GitHub、本地目录或 tarball 分发，但不能直接发布到 npm；如需发布到 npm，需要调整为独立发布组件包并改用版本号依赖。

### 新增格式（例如 XML 或 TOML）

1. 新建 `components/xml/`，包含 `package.json`（独立包名、`dsh.client`，`exports` 提供 `.`、`./client`、`./package.json`、`./locale/*.json`、`./icon`）、Host `index.js`（注册 Worker 路由，可复用 `lib/assets/elk-worker.min.js`）、locale、图标和构建出的 `client.js`。
2. 在 `src/client/entries/xml.ts` 中调用 `createFormatPlugin`，提供唯一 `id`、`extensions`、`titleKey`、`localeNamespace` 和 `settingsPriority`。后注册组件的 `settingsPriority` 建议递增，避免设置页键冲突。
3. 在 `build/build-plugin.mjs` 的 `targets` 中追加构建目标。
4. 在根 `package.json` 的 `dependencies` 中加入 `"dsh-xml-visualizer": "file:./components/xml"`。
5. 在 `cordis.patch.yml` 中插入新组件行，并重新执行：

   ```sh
   npm install
   cd build && npm run typecheck && npm run build && npm run test:data
   ```

新组件建议使用独立包名，避免与顶层 bundle 重名带来的解析处理。

### 实时验证记录

本次改动在 DSH `0.4.0-rc.1` 上验证：

- 两个组件行 `include:json-visualizer`、`include:yaml-visualizer` 均为 active；
- `sidebar.right.tab.document` 中存在 `dsh-json-visualizer` 与 `dsh-yaml-visualizer` 两个预览；
- `plugins.bundle.config` 中两个组件以 priority 0 / 1 共存；禁用 JSON 组件后仅 YAML 预览保留，设置页切到 YAML 组件；随后已重新启用 JSON。

## English

A read-only JSON/JSONC/YAML/YML visualizer for the DSH right Sidebar file preview. It provides a graph view, a type-colored tree view, a source view, and a floating read-only node inspector modeled on JSON-handle.

**Install in DSH:** open **Plugins**, click **Add plugin**, enter `https://github.com/zjing123/dsh-json-visualizer`, and install. If DSH asks to restart, restart it. For a local checkout instead, run `npm install` inside the cloned plugin directory first (DSH links the directory), then add its absolute path in **Add plugin**.

From the command line, install it into a profile with `dsh plugin --profile <profile> add github:zjing123/dsh-json-visualizer`. The plugin is not published to npm; use the GitHub address, a local directory, or a tarball. The repository ships built client artifacts and defines no install-time build scripts, so no pnpm `allowBuilds` approval is needed.

The bundle contains two independently toggleable components, `dsh-json-visualizer` (JSON/JSONC) and `dsh-yaml-visualizer` (YAML/YML). On the Plugins page you can disable either format, and set the shared **Default view** (Graph / Tree / Source). Previews never modify files, make model requests, or send file contents anywhere.

## 许可证与致谢

本插件自己的集成代码和图标使用 MIT 许可证。

- 树视图的配色、行高亮、数量徽标、表格切换和节点检查面板的信息组织参考 [JSON-handle](https://jsonhandle.com/) 的展示方式，未复制其源码；
- Orca 适配代码来自 MIT 许可的 [orca-json-visualizer](https://github.com/faisalmuhammad/orca-json-visualizer)；
- 图形组件 `jsoncrack-react` 和 Reaflow 使用 Apache-2.0；
- ELK 使用 EPL-2.0；
- `jsonc-parser` 使用 MIT；
- `yaml` 使用 ISC。

完整清单和许可证文本见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) 与 `licenses/`。
