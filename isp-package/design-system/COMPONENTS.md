# 组件清单

表单必填星号紧随字段名右侧，与末词一起换行；可选字段与必填字段的标签左对齐。

下拉菜单和选择器的触发箭头始终向下。表示内容折叠或层级展开的箭头随状态即时切换方向，无旋转过渡。

源码：`packages/react/src/<组件名>/`（`.tsx` 含 Props 类型、`.css`、`.test.tsx`），入口 `packages/react/src/index.ts`；ISP 独有组件在 `packages/isp/src/<组件名>/`。同一行里 `/` 后的导出在第一个名字的目录里，例外已注明。**Props 以源码为准，本表只用来找组件。** 使用前引入 `tokens.css`、`remixicon.css`、`@wiz/react/dist/style.css`。

状态：稳定（有 Wiz 设计稿）｜无 Wiz 稿（规格取自旧包或交付包原型）｜待确认｜提案中。Figma 节点映射在 `figma-map/components-figma.json`（写回 Figma 时才读）。各组件的设计取舍见 `docs/batch-*-review.md`。

## Copilot 对话

| 组件 | 用途 | 状态 |
|---|---|---|
| UserChat | 用户消息气泡，可带文件、标签。Comments 变体在气泡上方 4px 展示只读批注标签 | 稳定 |
| PureText | AI 纯文本回复（Markdown，13px，无内边距） | 稳定 |
| Markdown | 把 Markdown 渲染为 Wiz 样式；元素组件 MarkdownHeading / Link / InlineCode / Callout / Blockquote / Divider / TaskItem / Table / CodeBlock / Image / Citation / Footnote（目录 `markdown/`，规则见 `docs/markdown.md`） | 稳定 |
| ChatStream | 对话区：消息列表、自动滚动、底部固定区（放 PromptInput） | 稳定 |
| AIThinkingStatus | AI 思考中或等待中的状态行 | 稳定 |
| AIToolCall | 工具调用行，可展开看参数与结果 | 稳定 |
| AIErrorAlert | AI 回复里的错误提示 | 稳定 |
| AIRiskSummary | 风险摘要列表（注意 / 参考两档） | 稳定 |
| AIImageRenderCard | 图片生成卡（生成中、完成、失败，版本标记） | 稳定 |
| AIAskUser | AI 向用户提问，单选选项加自定义输入，分步 | 稳定 |
| AIAskOption | AIAskUser 内的单个选项 | 稳定 |
| AIAskUserResult | AIAskUser 回答后的结果（已答或已跳过） | 稳定 |
| AIStatus | AI 置信度标签（High / Medium / Low 或百分比） | 稳定 |
| AITagMini | AI 小标签 | 稳定 |
| CardScope | 范围确认卡：scope（待确认的范围项）、progress（进度项）、summary（摘要） | 稳定 |
| CodeDiff | 代码差异卡 | 稳定 |
| EventStatusBadge | Event 状态徽标 | 稳定 |
| LabelStatus | 带状态图标的行文字（normal / running / queued / blocked / failed / skipped / interrupted / done） | 稳定 |
| LabelScope | 可选中的范围行（图标、标题、说明、blocked / skipped 标签） | 稳定 |

## Prompt 输入与 Add-on

| 组件 | 用途 | 状态 |
|---|---|---|
| PromptInput | Copilot 输入框：发送、停止、附件、引用上下文（`contextItems`）、快捷提示（规则见 `docs/prompt-input.md`） | 稳定 |
| PromptShortcut | 输入框内的快捷提示项 | 稳定 |
| AttachedItemsChips | 输入框里的附件、上下文芯片 | 稳定 |
| AIAttachmentThumbnail | 附件缩略图（上传中、悬停显示序号） | 稳定 |
| AddOn | 输入框上方的可展开外壳；PendingChanges、MetadataChanges、EventProgress 基于它 | 稳定 |
| PendingChanges | 待接受的变更列表（Reject / Accept / 定位） | 稳定 |
| MetadataChanges | Metadata 变更折叠区 | 无 Wiz 稿 |
| EventProgress | Event 进度状态行列表 | 稳定 |

## 表单与反馈

| 组件 | 用途 | 状态 |
|---|---|---|
| Field / FieldBox | 表单控件的外壳（标签、必填、错误、hint）。Input / Textarea 的 `readOnly` 使用只读外观，内容可选中和复制，错误态保留红色边框 | 稳定 |
| Input | 单行输入 | 稳定 |
| Textarea | 多行输入 | 稳定 |
| Select | 单选下拉 | 稳定 |
| MultiSelect | 多选下拉 | 稳定 |
| MemberSelect | 可搜索的单选成员选择器：面板顶部可搜索。ISP 业务入口用 `showAvatar={false}` 隐藏触发器和选项的头像；`variant="inline"` 无边框无箭头，悬停才显底色，并向单元格内边距悬挂使内容与列头左对齐，用于表格单元格（Event Owner 交接）。面板挂到 body，不被表格裁切（移植自 Atlas MemberSingleSelect） | 无 Wiz 稿 |
| Search | 搜索框用 Body 2（13 px）；默认高 40 px，`size="compact"` 高 32 px；框内放大镜仅作提示，不响应点击或获得焦点；`collapsible` 可收成图标按钮，点击展开（新增能力无 Wiz 稿） | 稳定 |
| Checkbox | 复选框 | 稳定 |
| Radio | 单选框 | 稳定 |
| Switch | 开关 | 稳定 |
| Chip | 标签、筛选芯片 | 稳定 |
| Upload / FileChip | 拖放或点击选文件，显示与移除已选文件。`browseActions` 可在上传区内提供选择入口，`onFilesDrop` 可接管拖放并自行校验文件或文件夹。已选状态契约：`multiple={false}` 选中后收起虚线上传框，只显示 FileChip（可移除），移除后恢复上传框；多文件保留 FileChip 列表，`selectedInZone` 时列表替换上传区内容 | 稳定 |
| FileBox | 紧凑的单文件选择框，显示文件名，回传原始 `File` | 无 Wiz 稿 |
| PickList | 多选列表选择器（列头固定，选中行浅蓝底） | 无 Wiz 稿 |
| CheckPill | 整块可点的勾选胶囊（多选） | 无 Wiz 稿 |
| Divider | 分隔线 | 稳定 |
| Message | 内联提示条（warning 等语义） | 稳定 |
| Snackbar | 顶部 Toast 由 SnackbarProvider / useSnackbar 管理，高 48，状态为 Info / Success / Warning / Error，均有关闭按钮。与 Message 共用状态色、描边和图标，浮层阴影使用 `--wiz-shadow-popover`，标题下可显示 `description`。可用 `actionable` 控制操作按钮，操作需提供 `actionLabel` 与 `onAction`。带操作默认常驻，普通提示默认 4 秒。独立 Snackbar 支持详细版 | 稳定 |
| Modal | 弹窗，框架布局取自 Atlas（默认宽 480，圆角 8，头部 / 内容 / 页脚上边线，遮罩轻微模糊），可传 `width` | 稳定 |
| ConfirmDialog | 二次确认 / 拦截弹窗（Atlas 框架，默认宽 440，可用 `width` 调整，破坏性确认带红色警示图标块）。Danger 弹窗左侧为取消或回撤并初始聚焦，右侧为实心 Danger 主 CTA；可用 `children` 添加表单或阻断详情，`showConfirm` 控制确认操作是否显示；文案按 ui_content_writer skill 写 | 提案中 |
| Tooltip | 悬停提示 | 稳定 |
| Popover | 气泡：panel（面板）、confirm（确认气泡），可带箭头（新增能力无 Wiz 稿） | 无 Wiz 稿 |
| EmptyState | 空状态：标题、说明、操作 | 无 Wiz 稿 |

### 上传入口怎么选

| 场景 | 组件与能力边界 | 业务示例 |
|---|---|---|
| 单文件（Asset、替换文件、向 Dataset Package 添加一个数据集） | `Field` + `Upload` 大卡片，`multiple={false}`，整块可点击或拖放。选中后收起上传框，只显示 `FileChip`（可移除），移除后恢复；该文件的属性字段排在 `FileChip` 下方。`onFilesPick` 提供原始 `File`。错误用 `invalid` 和 `Field.error` 就地显示 | [Study 上传弹窗](apps/isp-demo/src/pages/study/StudyModals.tsx) |
| 多来源（文件、文件夹、ZIP） | 同一 `Upload` 大卡片，用 `browseActions` 放小号按钮（每种来源一个），整块不可点击，`onFilesDrop` 接管拖放。应用负责读取、校验和状态 | [Code Package 上传](apps/isp-demo/src/pages/study/StudyModals.tsx) |
| 多来源且每个文件要填属性 | 添加前同上；添加后上传框收起，改为文件表格（`Table`，一个文件一行），继续添加用 Link 按钮加 `PopoverMenu` 列出各来源 | [Dataset 上传](apps/isp-demo/src/pages/study/DatasetUploadModal.tsx) |
| 空间有限的紧凑单文件选择字段 | `Field` + `FileBox`。点击选择单文件，`onChange` 提供文件名和原始 `File`，按需提供 `onRemove` | [FileBox 组件](packages/react/src/FileBox/FileBox.tsx) |

## 按钮

| 组件 | 用途 | 状态 |
|---|---|---|
| Button | 按钮：Primary / Secondary / Danger / Link；Secondary、描边 Danger 和 Link 无阴影。Link 用于蓝色文字动作，默认及 Hover 无下划线，Hover 有浅色底，键盘聚焦有焦点环。Primary 和实心 Danger 可通过 `shadow="none"` 去阴影；`block` 撑满。Primary 禁用（`disabled` 或 `status="disable"`）为浅灰底、灰边、禁用灰字、无阴影；`loading` 保留蓝底 | 稳定 |
| IconButton | 图标按钮：尺寸 32 / 28 / 24 按 AGENTS.md「图标按钮尺寸」规则选；ghost 图标色统一为 text-secondary，悬停加深 | 稳定 |
| CloseButton | 容器级关闭按钮：28 × 28、图标 20、text-secondary 色（Drawer、Modal、Snackbar 头部） | 稳定 |
| OnStatusButton | 用在深色或彩色状态条上的半透明按钮 | 稳定 |
| ButtonGroup | 按钮组 | 稳定 |
| SegmentedControl | 分段切换，高 32 px；text（图标加文字，Body 2，13 px）、boxed（仅图标） | 无 Wiz 稿 |
| ZoomControl | 缩放复合控件：带边框的 [−] [当前比例] [+]，比例点开选档位（PopoverMenu），到两端时对应按钮禁用；默认 small 高 24，用于编辑工具条；medium 高 32，用于面板顶栏，与 CTA 等高（移植自 Atlas ZoomControl） | 无 Wiz 稿 |

## 导航与布局

| 组件 | 用途 | 状态 |
|---|---|---|
| Tabs / TabItem | 页签：style-a、style-b（面板内轻量页签，13 px，Hover 浅灰底，选中灰底加主文字色、字重不变）、underline；CSS 钩子 `--wiz-tabs-padding` 控制容器内边距，默认等于各变体当前值 | 稳定 |
| Steps / StepItem | 数字步进器（横向、纵向） | 稳定 |
| SideBar / SideBarTabs / SideBarToggle | 左导航：默认宽 160，可收起；导航项 Body 2 字号（13 px）、顶栏高 48 px；`selectedTone` 选中态 solid / soft（新增能力无 Wiz 稿） | 稳定 |
| TopNav | 顶栏（Mac / Win 项目选择器） | 稳定 |
| Logo | ISP 标志 | 稳定 |
| Breadcrumb | 面包屑，悬停层级名称展开同级切换（无 ▾） | 无 Wiz 稿 |
| Dropdown | 下拉菜单按钮；菜单本体是 PopoverMenu / MenuItem（目录 `PopoverMenu/`）。`multiple` 为多选筛选：行前带复选框，点选后保持菜单打开，选中状态由 `items[].selected` 提供。设置 `filterName` 后，入口显示「名称: 当前值」，空值显示 All。多选值按菜单顺序用逗号加空格分隔。空间不足时仅截断值，悬停或键盘聚焦显示完整回显。左侧图标可用于表示筛选维度，默认省略。`filterName` 用 Body 2 字号（13 px），工具栏通常用 medium（32 px）。菜单项可用 `disabledReason` 给禁用项提供 Tooltip 和读屏说明。Danger 只定义选项样式；操作是否需要确认由业务流程决定。菜单项规则：破坏性项设 `danger: true`，自动沉底并与前面分隔；超过 6 项用 `group` 分组，组间自动加分隔线（`normalizeMenuItems`） | 无 Wiz 稿 |
| TitleBar | 标题栏（标题、描述、右侧操作） | 稳定 |
| Splitter | 可拖拽分隔条 | 稳定 |
| Card | 卡片容器；`--wiz-card-padding` 钩子 | 无 Wiz 稿 |
| Drawer | 右侧覆盖层抽屉，可拖宽；`actions` 放标题行右侧、关闭按钮前（如 More 菜单）；DrawerRow（键值操作行）、DrawerSectionHead（目录 `drawer/`） | 无 Wiz 稿 |
| StepNav | 步骤导航：单行步骤圆角 8px，内部图标底圆角 4px，图文间距 6px，步骤间 →，当前步骤灰底并带 `aria-current="step"`，已锁定步骤显示小锁，高 36；Review 页头用（规则 4.6） | 无 Wiz 稿 |
| PanelHead | 面板 Head：高 48，左图标（悬停文字）、标题（Body 2，13 px，Medium）、中性状态文字，右操作区，可选第二行工具条 | 无 Wiz 稿 |
| KeyValueRow | 通用键值行：键列宽与最小行高可配，值可单行省略或换行，可带操作；`DrawerRow` 暂保持独立实现 | 无 Wiz 稿 |

## 数据展示

| 组件 | 用途 | 状态 |
|---|---|---|
| Status | 状态标签（style1 / style2 / style3 / dot）；`textCase`（新增能力无 Wiz 稿） | 稳定 |
| List / ListGroup / ListDivider / ListItem | 列表项：图标、计数、展开、缩进、复选、开关 | 稳定 |
| TreeList | 树列表（目录 `List/`） | 无 Wiz 稿 |
| OutlineRow / OutlineGroup / OutlineFilter | Outline 条目行（高 28，类型图标同 Atlas：Table `ri-table-line`、Listing `ri-list-check`、Figure `ri-bar-chart-box-line`，导出 `OUTLINE_KIND_ICON`；单一状态位 `outlineMark` 按优先级取一个；标题被截断时悬停 400ms 在整行右侧 2px 显示全文 Tooltip，同 Atlas 左侧面板规则）、分组行（已完成/总数，全部完成换对勾）、带计数的 Filter（目录 `Outline/`） | 无 Wiz 稿 |
| Table | 数据表：纵向滚动时列头吸顶、分页（含 `jumpToPage` 跳页）、选择、排序、`onRowClick` 整行可点、`rowHeight`、`groupBy`、`activeRow`、`columnLayout`；Column / ColumnHeader / ColumnBody 为单元格样式（新增能力无 Wiz 稿） | 无 Wiz 稿 |
| Avatar / AvatarGroup | 头像（6 色，字号随尺寸缩放）与头像组 | 稳定 |
| CodeEditor | SAS 代码编辑器（行号、当前行、语法高亮） | 无 Wiz 稿 |

## @wiz/isp（ISP 独有，`packages/isp/src/<组件名>/`）

| 组件 | 用途 | 状态 |
|---|---|---|
| PipelinePill | 流水线节点胶囊 | 无 Wiz 稿 |
| PipelineWire | 流水线连线 | 无 Wiz 稿 |
| EdgeButton | 连线上的按钮 | 无 Wiz 稿 |
| PipelineCanvas | 流水线画布（含泳道、备注） | 无 Wiz 稿 |
| PipelineLegend | 状态图例 | 无 Wiz 稿 |
| PipelineStatus | 流水线状态图标 | 无 Wiz 稿 |
| NodeCard | 胶囊展开后的信息卡 | 无 Wiz 稿 |
| InputsCard | Inputs 卡与替换区 | 无 Wiz 稿 |
| WorkflowPopover | Workflow 气泡 | 无 Wiz 稿 |
| AttentionRow | Next steps 待办行 | 无 Wiz 稿 |
| RefLink | 资产或 Dataset 引用链接 | 无 Wiz 稿 |
| VersionRow | 版本行（版本号、Latest / Official、人加日期、Used by） | 无 Wiz 稿 |
| DatasetCard | Dataset 空间卡；DatasetCardMore 为「+N more」占位 | 无 Wiz 稿 |
| ValidityPicker | 有效期选择：开始必填、结束可选（End time 开关），开始和结束同日时再次点击该日期可切换编辑端点，精确到分钟，欧美格式，时区由系统判定；`formatRange` 生成显示文案；`clearable` 有值时浮层底部出现 Clear，清空为 `{ start: '', end: null }`，用作时间范围筛选（Audit trail） | 提案中 |

## 提案中（未实现）

无。规则文档 5.3 里 U-11 至 U-13 暂缓（Demo 临时设计，未定稿），U-18 至 U-20 仍在页面内拼装，均不在上面的表里。
