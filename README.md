# JSON/YAML Visualizer

GitHub 仓库：https://github.com/zjing123/dsh-json-visualizer

在 DeepSeek Harness（DSH）右侧栏的文件预览中，以交互式图形查看 JSON、JSONC、YAML 和 YML 文件。它是 [orca-json-visualizer](https://github.com/faisalmuhammad/orca-json-visualizer) 的 DSH 只读移植：保留 Orca 的 JSON/JSONC/YAML 解析适配、大整数/注释/锚点处理和图形交互，不搬入 Monaco 编辑器。

## 组件架构

DSH 的 Client 插件以包为单位加载，一个包只能提供一个 Client 入口。为了能分别启停 JSON 和 YAML 两种格式的预览，本仓库拆成一个纯 bundle 包和两个组件包：

| 包 | 位置 | 作用 |
| --- | --- | --- |
| `dsh-json-visualizer`（顶层 bundle） | 仓库根目录 | 只声明 `dsh.bundle.patch`，通过 `cordis.patch.yml` 插入下面两个组件行；同时导出根目录的插件元数据 |
| `dsh-json-visualizer`（JSON 组件） | `components/json/` | 处理 `.json`、`.jsonc`，注册预览、Host Worker 路由和设置页项 |
| `dsh-yaml-visualizer`（YAML 组件） | `components/yaml/` | 处理 `.yaml`、`.yml`，注册预览、Host Worker 路由和设置页项 |

- 两个组件行 id 为 `json-visualizer` 和 `yaml-visualizer`，可在“插件”页分别关闭；关闭 JSON 组件后 YAML 预览仍可用，反之亦然。
- 两个组件各自注册同一个 `plugins.bundle.config` 槽位的 `dsh-json-visualizer` 设置页，用不同的 `priority`（JSON 为 0，YAML 为 1）共存；只有生效的那一项会渲染。
- JSON 组件与顶层 bundle 共用包名 `dsh-json-visualizer`：根 `package.json` 的 `exports["."]` 指向 `components/json/index.js`，让 Loader 按包名解析到 JSON 组件的 Host 入口，`components/json/package.json` 提供 `dsh.client` 和 `./client` 导出。
- 顶层 bundle 通过 `file:./components/json` 和 `file:./components/yaml` 声明组件依赖；本地开发或 `link:` 安装后需要在插件根目录执行一次 `npm install`，让组件进入 `node_modules`。

## 使用

1. 在右侧栏的“文件”页打开一个 `.json`、`.jsonc`、`.yaml` 或 `.yml` 文件。
2. 预览默认使用对应格式的 **JSON 可视化** 或 **YAML 可视化**，打开后默认显示 **树** 视图。也可以点预览头部的查看器菜单，在可视化器、**代码** 和 **纯文本** 之间切换。
3. 在侧边栏的 **插件** 页打开本插件，可以分别开关 JSON 和 YAML 组件，并修改 **默认显示类型**（图形 / 树 / 源码）；该偏好保存在当前浏览器中，两个组件共享。
4. 在“图形”页可以：
   - 拖动平移、滚轮缩放；底部工具条提供聚焦根节点、适应画布、放大/缩小、四种布局方向、全部折叠/展开和网格开关。
   - 悬停节点查看路径、类型、源码位置和原始值；点击节点打开右侧检查器，并可“在源码中显示”。
5. 在“树”页可以：
   - 以可折叠的树查看对象、数组和值，展示方式对齐 JSON-handle：对象键为深灰、值为数组的键为粉色粗体、数组索引为浅粉、基础值键为绿色粗体；字符串、数字、布尔和 null 分别使用各自颜色。
   - 悬停任意行时该行加粗并出现蓝色左边线，底部同时显示 `JSON.manual_overrides[8933]` 这类路径；当前选中行以浅蓝色圆角块高亮，初始选中根节点。
   - 竖线只画在当前层级自己的列上；同级最后一个子项用拐角收尾，只有非最后子项的竖线会继续向下穿过子树，与 JSON-handle 的连线一致。
   - 点击方框折叠/展开，双击键名或值也可折叠/展开；数组右侧显示元素数量徽标。
   - 仅当数组由两个及以上键一致、值均为基础类型的对象组成时，行尾会出现表格图标，可切换为表格视图；其他数组不显示该图标。
   - 点击任意节点会选中它。预览右上方有 **检查节点** 按钮（默认关闭）：打开后树区域右上角出现悬浮检查面板（不挤压树），布局对齐 JSON-handle 的弹窗但保持只读：
     - **路径 / 键** 只读输入框，以及右上角关闭按钮；
     - **复制**（字符串不带引号，其余为格式化 JSON）、**复制 JSON**、**单行 / 格式化** 切换；
     - 当前选中节点及其子节点的 JSON 文本区，数字按源码原始写法输出，大整数不丢精度；
     - **在源码中显示**、**展开全部**、**折叠全部**、**展开节点**、**滚动到节点**；
     - **显示值**、**数组索引**、**数组长度** 三个显示选项。
6. 切换到“源码”查看只读原文。源码页优先使用 DSH 自带的只读代码查看器（语法高亮、文件内查找和复制），不可用时退回纯文本；两种方式都遵循文件预览的换行开关。
7. 无效草稿、空文件、超出图形上限和 YAML 别名问题都会在图形区域说明原因；源码仍然可以查看。

## 只读与隐私

- 本插件只显示当前预览已读取的文件，不修改文件，也不写入工作区。
- 不发起模型请求，不把文件内容发送到网络。
- 图形由本地打包的 `jsoncrack-react`、Reaflow 和 ELK worker 渲染；ELK worker 由 Host 半分别通过同源的 `/dsh-json-visualizer/elk-worker.js`（JSON 组件）和 `/dsh-yaml-visualizer/elk-worker.js`（YAML 组件）路径提供。
- 禁用或移除本插件后，对应可视化器消失，文件仍可由 DSH 自带的“代码”和“纯文本”查看器打开；只禁用其中一个组件时，另一个格式的预览仍然有效。
- 默认显示类型的设置保存在当前浏览器的 `localStorage` 中，不写入文件，也不会同步到其他浏览器或其他设备。

## 图形与树视图上限

沿用 Orca 的限制：768 KiB UTF-8 源文本、128 层嵌套、500 个节点、2,000 行对象、24,000 个扫描 token、每个字面量 4,096 个字符；YAML 最多展开 100 个别名。树视图与图形视图共用这组限制；超出时源码仍然可用。

已知差异：DSH 的文件预览本身是只读的，因此没有 Orca 的 Monaco 编辑、保存、外部修改冲突处理和 Format 操作。JSONC 的注释和尾随逗号会自动识别。

已知限制：

- 文件预览采用整文件读取（DSH 的 `bytes-complete` 模式）。超过 768 KiB 的文件仍会先被读入，再显示图形上限；超过预览读取上限时由 DSH 报读取失败，可以切换到“代码”或“纯文本”查看器。
- 图形的键盘操作受 JSONCrack/Reaflow 本身限制，节点检查以鼠标悬停和点击为主；源码页使用 DSH 的只读代码查看器，支持键盘查找和复制。
- DSH 以 `file.json:42` 形式发起的行号导航不会在可视化器中定位；请切换到“代码”查看器查看该行。
- 本次交付没有浏览器自动化 UI 测试；已验证数据层、类型检查、构建、Host worker 路由和实时 Client 插槽注册。

## 安装

在 DSH 的 **插件（Plugins）** 页面选择 **添加插件（Add plugin）**，选择本地目录 `dsh-json-visualizer`（或按所用 DSH 版本的本地插件安装方式安装）。插件行 id 为 `json-yaml-visualizer`，bundle 包名为 `dsh-json-visualizer`，内部包含 `json-visualizer` 和 `yaml-visualizer` 两个组件行。

如果使用本地目录或 `link:` 方式安装，安装后请在插件根目录执行一次：

```sh
npm install
```

这样两个 `file:` 组件依赖会在 `node_modules/` 中建立链接，DSH 才能解析到组件；`package-lock.json` 已提交，便于复现。若通过打包后的 npm/GitHub 包安装，包管理器会按 `dependencies` 自动安装组件。

组件构建产物（`components/json/client.js`、`components/yaml/client.js`）、Host 入口、locale 和图标，以及共享的 `lib/assets/elk-worker.min.js` 均已在仓库内，运行时不需要 Node.js 或构建步骤。

## 维护构建

仓库内的 `build/` 是构建工具目录。首次使用：

```sh
cd build
npm ci
npm run typecheck
npm run build
npm run test:data
npm run licenses
```

- `npm run build` 会按两个入口 `src/client/entries/json.ts`、`src/client/entries/yaml.ts` 分别打包到 `components/json/client.js` 和 `components/yaml/client.js`，并写入 `build/meta.json` 供许可证收集使用；两个模块的 bundler id 分别为 `dsh-json-visualizer` 和 `dsh-yaml-visualizer`。
- `npm run typecheck` 会临时把根 `node_modules`（存放组件链接）挪开，改用 `build/node_modules` 的类型依赖检查，完成后恢复。
- `npm run test:data` 运行 JSON/JSONC/YAML 数据层样例；`npm run licenses` 在依赖变化后刷新 `THIRD_PARTY_NOTICES.md` 和 `licenses/`。插件运行时不需要安装这些构建依赖。

### 新增格式（例如 XML 或 TOML）

1. 新建 `components/xml/`，包含 `package.json`（独立包名、`dsh.client`、`exports` 提供 `.`、`./client`、`./package.json`、`./locale/*.json`、`./icon`）、`index.js`（注册 Worker 路由，可复用共享的 `lib/assets/elk-worker.min.js`）、locale、图标和构建出的 `client.js`。
2. 在 `src/client/entries/xml.ts` 里调用 `createFormatPlugin`，给出唯一 `id`、`extensions`、`titleKey`、`localeNamespace` 和 `settingsPriority`（建议每个组件递增，避免设置页键冲突）。
3. 在 `build/build-plugin.mjs` 的 `targets` 中追加一项；在根 `package.json` 的 `dependencies` 中加 `file:` 依赖；在 `cordis.patch.yml` 中插入新组件行；重新执行 `npm install`、`npm run build`。
4. 如果新组件与顶层 bundle 或其他包重名，需要同时处理 Node 包解析（参见上面的 JSON 组件说明）；建议新组件使用独立包名。

## English summary

A read-only JSON/JSONC/YAML graph, tree and source viewer for the right Sidebar file preview. The plugin is a bundle with two independently toggleable Client components, `dsh-json-visualizer` (JSON/JSONC) and `dsh-yaml-visualizer` (YAML/YML), listed as the `json-visualizer` and `yaml-visualizer` rows on the Plugins page. Open a supported file and pick the matching visualizer in the preview's viewer menu (selected by default; the tree view opens first). The tree colors values by type and has a floating, read-only **Inspect node** panel aligned with JSON-handle: path and key fields, copy / copy JSON, single-line and formatted JSON, expand/collapse/scroll actions, and show-value/index/length options. The Plugins page holds a shared **Default view** setting stored in the current browser. The plugin never modifies files, makes no model requests, and does not send file contents anywhere. The only Host routes it adds serve the packaged ELK worker for each component.

## 许可证与致谢

本插件自己的集成代码和图标使用 MIT 许可证。树视图的配色、行高亮、数量徽标、表格切换和节点检查面板的信息组织参考 [JSON-handle](https://jsonhandle.com/) 的展示方式，未复制其源码；节点检查面板改用了 DSH 的侧栏布局、设计变量和复制交互，并采用悬浮只读布局。Orca 适配代码来自 MIT 许可的 orca-json-visualizer；图形组件 jsoncrack-react 和 Reaflow 使用 Apache-2.0；ELK 使用 EPL-2.0；jsonc-parser 使用 MIT；yaml 使用 ISC。完整清单和许可证文本见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) 与 `licenses/`。
