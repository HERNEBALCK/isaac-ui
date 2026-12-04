# 组件参数

所有组件通过 `mountIsaac(element, catalog, type, props)` 挂载。更新传入状态时，用同一元素和新参数再次调用。完整可运行 HTML 可在预览对应分类直接复制，以及用以下共用入口替换末行。

```html
<!doctype html>
<meta charset="utf-8">
<link rel="stylesheet" href="/styles/isaac.css">
<div id="preview"></div>
<script type="module">
  import { loadIsaacCatalog, mountIsaac } from "/js/isaac.js";
  const catalog = await loadIsaacCatalog();
  const preview = document.querySelector("#preview");
  mountIsaac(preview, catalog, "collectibles", { id: 1 });
</script>
```

| 类别 | type | props 示例 |
| --- | --- | --- |
| 道具 | collectibles | `{ id: 1 }` |
| 图标按钮 | buttons | `{ id: 'gold-key', onClick: id => console.log(id) }` |
| 人物／堕化人物 | portraits | `{ kind: 'tainted', id: 21 }` |
| 难度 | difficulty | `{ value: 'hard', onChange: value => console.log(value) }` |
| 生命栏 | hearts | `{ hearts: ['RedHeartHalf', 'EmptyHeart', { state: 'RedHeartFull', overlays: ['GoldHeartOverlay'] }] }` |
| 属性列表 | stats | `{ values: { speed: '1.00', damage: '5.25', devil: '0.0%' } }` |
| Boss 血条 | boss | `{ ratio: 0.65, label: 'Boss 血量' }` |
| 地图 | map | `{ rooms: [{ x: 0, y: 0, state: 'current' }, { x: 1, y: 0, state: 'visited', icon: 'IconBoss' }] }` |
| 横幅 | banners | `{ kind: 'level', title: '地下室 I', subtitle: '混乱诅咒！' }` |
| 设置菜单 | options | `{ ids: ['Music', 'Filter'], values: { Music: 6, Filter: 1 } }` |
| 通关标记 | completion | `{ paper: 0, marks: { Heart: 'hard', Cross: 'normal' } }` |
| 背景 | paper | `{ kind: 'note', content: document.createTextNode('这里是你的文字') }` |
| 地图图标 | map-icons | `{ id: 'IconBoss', frame: 0 }` |
| 饰品 | trinkets | `{ id: 1 }` |
| 掉落物 | pickups | `{ kind: 'entities', id: '5.10.1' }` 或 `{ kind: 'pockets', id: 32 }` |

- `scale` 是正整数。横幅和纸张默认 1，其余组件默认 2。地图大于容器时可横向滚动。
- 按钮 ID 为 key、gold-key、coin、bomb、gold-bomb。焦点可用 Tab 移动，Enter 或空格激活。
- 难度 ID 为 normal、hard、greed、greedier。组内可用方向键切换。
- 生命状态键取自 catalog.hearts。属性键取自 catalog.stats。传入字符串可保留末尾的零。可用 `isaacNumber(catalog, '09', 3)` 单独挂载原版数字。
- 地图坐标以房间网格为单位。房型 1–12 对应原版 RoomShape 枚举。当前、已访问、未访问分别用 current、visited、unvisited。
- 设置项可点击或用左右键切换。可通过 onChange 或冒泡的 isaac-change 事件读取新值。预览交互只修改当前页状态。
- 通关状态为 none、normal、hard。标记名称取自 catalog.completion.marks。原版未完成帧带有隐藏标记，所以对应位置留空。
- 口袋卡牌和符文用原版数值 ID，胶囊按颜色与尺寸用 pill:1、pill:2049 等 ID。地面掉落 ID 是 5.变体.子类型。

## 通用组件

| 类别 | type | props 示例 |
| --- | --- | --- |
| 按钮 | button | `{ label: '确认', onClick: event => console.log(event) }` |
| 纸片／卡片 | card | `{ title: '本层记录', content: '已探索 4 个房间。', footer: '地下室 I' }` |
| 纸片／标签页 | tabs | `{ items: [{ id: 'items', label: '道具', content: '悲伤洋葱' }, { id: 'notes', label: '便签', content: '地下室 I' }] }` |
| 弹窗 | dialog | `{ title: '重新开始？', content: '当前进度将丢失。', onClose: result => console.log(result) }` |
| 开关 | switch | `{ label: '显示地图', checked: true, onChange: value => console.log(value) }` |
| 边框 | border | `{ content: '道具栏', scale: 3 }` |
| 字体 | font | `{ text: 'Dark Conception', scale: 3 }` |
| 颜色 | colors | `{}` |

- 按钮默认使用原版纸条。传入 variant: 'plain' 使用菜单文字样式。按钮和开关均支持 disabled。
- 用 `isaacSelect(catalog, select)` 包裹已有的 `<select>`，复用按钮的原版纸条。可以继续用 `select.value` 和 `change` 事件读取所选项。支持 `appearance: base-select` 的浏览器也会为展开列表应用纸色和像素字体。
- 卡片、对话框和标签页的 content 接受纯文字或 DOM 节点。卡片的 footer 同样接受 DOM 节点，可放按钮。字体使用组件库的 Fusion Pixel。
- 对话框自带触发按钮，可用 triggerLabel、cancelLabel、confirmLabel 自定义文字。确认返回 confirm，取消或 Esc 返回 cancel。关闭后焦点返回触发按钮。
- 标签页以 value 指定初始项，支持方向键、Home、End。标签页与开关通过 onChange 或 isaac-change 传递更新后的值。
- 边框适配内容尺寸。content 接受纯文字或 DOM 节点，scale 控制原版四角的整数倍率。
- 字体用自定义挑战菜单的 Team Meat Font 12 绘制单行英文，支持 ASCII 字母、数字、空格和标点，颜色继承 CSS `color`。图集不可用或文字包含其他字符时，整行以普通文本显示。
- catalog.palette 包含原图取样值与来源。isaacPaletteCSS(catalog) 返回可放进样式表的 CSS 变量，颜色页的「基础样式 CSS」也可直接复制。
