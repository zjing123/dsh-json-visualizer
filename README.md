# JSON/YAML Visualizer

GitHub 仓库：https://github.com/zjing123/dsh-json-visualizer

在 DeepSeek Harness（DSH）右侧栏的文件预览中，以交互式图形查看 JSON、JSONC、YAML 和 YML 文件。它是 [orca-json-visualizer](https://github.com/faisalmuhammad/orca-json-visualizer) 的 DSH 只读移植：保留 Orca 的 JSON/JSONC/YAML 解析适配、大整数/注释/锚点处理和图形交互，不搬入 Monaco 编辑器。

## 使用

1. 在右侧栏的“文件”页打开一个 `.json`、`.jsonc`、`.yaml` 或 `.yml` 文件。
2. 预览默认使用 **JSON/YAML 可视化**，打开后默认显示 **树** 视图。也可以点预览头部的查看器菜单，在 **JSON/YAML 可视化**、**代码** 和 **纯文本** 之间切换。
3. 在侧边栏的 **插件** 页打开本插件，可以修改 **默认显示类型**（图形 / 树 / 源码）；该偏好保存在当前浏览器中，新建或切换文件时按它初始化视图。
4. 在“图形”页可以：
   - 拖动平移、滚轮缩放；底部工具条提供聚焦根节点、适应画布、放大/缩小、四种布局方向、全部折叠/展开和网格开关。
   - 悬停节点查看路径、类型、源码位置和原始值；点击节点打开右侧检查器，并可“在源码中显示”。
5. 在“树”页可以：
   - 以可折叠的树查看对象、数组和值，展示方式对齐 JSON-handle：对象键为深灰、值为数组的键为粉色粗体、数组索引为浅粉、基础值键为绿色粗体；字符串、数字、布尔和 null 分别使用各自颜色。
   - 悬停任意行时该行加粗并出现蓝色左边线，底部同时显示 `JSON.manual_overrides[8933]` 这类路径；当前选中行以浅蓝色圆角块高亮，初始选中根节点。
   - 竖线只画在当前层级自己的列上；同级最后一个子项用拐角收尾，只有非最后子项的竖线会继续向下穿过子树，与 JSON-handle 的连线一致。
   - 点击方框折叠/展开，双击键名或值也可折叠/展开；数组右侧显示元素数量徽标。
   - 仅当数组由两个及以上键一致、值均为基础类型的对象组成时，行尾会出现表格图标，可切换为表格视图；其他数组不显示该图标。
   - 点击任意节点会选中它。预览右上方有 **检查节点** 按钮（默认关闭）：打开后右侧出现节点检查面板，只显示当前选中节点及其子节点的 JSON。面板中的 **复制 JSON** 可直接复制这个新 JSON（原 JSON 的子集）；数字按源码中的原始写法输出，大整数不会丢失精度。
6. 切换到“源码”查看只读原文。源码页优先使用 DSH 自带的只读代码查看器（语法高亮、文件内查找和复制），不可用时退回纯文本；两种方式都遵循文件预览的换行开关。
7. 无效草稿、空文件、超出图形上限和 YAML 别名问题都会在图形区域说明原因；源码仍然可以查看。

## 只读与隐私

- 本插件只显示当前预览已读取的文件，不修改文件，也不写入工作区。
- 不发起模型请求，不把文件内容发送到网络。
- 图形由本地打包的 `jsoncrack-react`、Reaflow 和 ELK worker 渲染；ELK worker 由本插件的 Host 半通过同源的 `/dsh-json-visualizer/elk-worker.js` 路径提供。
- 禁用或移除本插件后，“JSON/YAML 可视化”渲染器消失，文件仍可由 DSH 自带的“代码”和“纯文本”查看器打开。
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

在 DSH 的 **插件（Plugins）** 页面选择 **添加插件（Add plugin）**，选择本地目录 `dsh-json-visualizer`（或按所用 DSH 版本的本地插件安装方式安装）。插件行 id 为 `json-yaml-visualizer`，包名为 `dsh-json-visualizer`。

`lib/client.js` 和 `lib/assets/elk-worker.min.js` 已包含在包内，安装时不需要 Node.js、依赖安装或构建步骤。源码位于 `src/`，供审阅和后续维护。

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

`npm run build` 会把 `src/client/index.ts` 打包到 `lib/client.js`；`npm run test:data` 运行 JSON/JSONC/YAML 数据层样例；`npm run licenses` 在依赖变化后刷新 `THIRD_PARTY_NOTICES.md` 和 `licenses/`。插件运行时不需要安装这些构建依赖。

## English summary

A read-only JSON/JSONC/YAML graph, tree and source viewer for the right Sidebar file preview. Open a supported file and pick **JSON/YAML Visualizer** in the preview's viewer menu (selected by default; the tree view opens first). The tree colors values by type and has a collapsible **Inspect node** panel that shows the selected subtree as JSON with a **Copy JSON** action; the Plugins page has a **Default view** setting stored in the current browser. The plugin never modifies files, makes no model requests, and does not send file contents anywhere. The only Host route it adds serves the packaged ELK worker.

## 许可证与致谢

本插件自己的集成代码和图标使用 MIT 许可证。树视图的配色、行高亮、数量徽标、表格切换和节点检查面板的信息组织参考 [JSON-handle](https://jsonhandle.com/) 的展示方式，未复制其源码；节点检查面板改用了 DSH 的侧栏布局、设计变量和复制交互。Orca 适配代码来自 MIT 许可的 orca-json-visualizer；图形组件 jsoncrack-react 和 Reaflow 使用 Apache-2.0；ELK 使用 EPL-2.0；jsonc-parser 使用 MIT；yaml 使用 ISC。完整清单和许可证文本见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) 与 `licenses/`。
