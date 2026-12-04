# 原版素材索引

启动时，scripts/index_assets.py 读取 ISAAC_GAME_DIR 下已解包资源的 XML、ANM2、BMFont 和 PNG 信息。检索顺序为 resources-dlc3.zh、resources-dlc3、resources。道具、角色、实体和口袋物品表固定取忏悔版本。中文标签取 resources-dlc3.zh。

- /catalog.json 包含以类别和原版 ID 为入口的对象。文件路径相对于游戏根目录。
- frame.file 对应 files 里的数字 ID，rect 是原图里的 [x, y, 宽, 高]，offset 是相对动画原点的像素位置。source 记录源 ANM2 的动画、层及关键帧序号。
- 服务按索引允许访问 /game/数字.png，并从原路径读取原始 PNG 字节。只输出元数据与图片响应，不向游戏目录写入。
- 合成部件在浏览器按帧位置层叠，图标边缘用原图 alpha 留白定位。原 ANM2 超出 PNG 的透明范围按文件边界截断，catalog.clipped 保留原坐标和来源。
- catalog.missing 会报告不能定位的目录条目。整个必需资源表缺失时，预览会显示该表或图集的位置和 Install 入口。
- 卡牌和符文图标使用 ui_cardspills.anm2 的 CardFronts 动画按 ID 取原帧。空白槽位按 pocketitems.xml 的 pickup 字段复用对应的原版掉落图，条目标记为 shared。胶囊效果与颜色在游戏中分开，预览按颜色子类型展示，口袋项复用对应实体指向的原版资源。
- 粗体中文原版难度和选项标签来自本地贴图。照片、截图和原版 PNG 不随源码包发布。
- `catalog.challengeFont` 记录自定义挑战菜单的 Team Meat Font 12。索引读取本机的 `font/teammeatfont12.fnt`，字形从该文件引用的 `TeamMeatFont12_0.png` 取帧。在线预览在目录选择后直接解析本机的这两个文件。
- 通用按钮复用 ui_streak.anm2 的纸条和 difficultywidget.anm2 的箭头。卡片和标签页共享 pausescreen.anm2 的空白种子纸片，弹窗使用 genericpopup.anm2 的 Confirmation 层原帧。开关复用 optionsmenu.anm2 的 Filter 两个状态帧。
- 边框使用 ui_inventory.anm2 的 Front 帧，把原图四角定位到内容边缘。配色取各对应帧中最常见的非纯黑不透明像素，保留原始 RGB 和来源路径。

GitHub Pages 使用 preview/catalog.json 作为静态索引。它只记录名称、编号、原图路径、尺寸和帧坐标等元数据。访客选择游戏目录后，匹配的原图由浏览器通过临时文件 URL 读取。更新预览索引时，可用 `python -B scripts/index_assets.py | Set-Content -Encoding ascii preview/catalog.json` 重新生成。

随站发布的图像在 `files` 对应条目里填写 `url`。例如索引中的 `./art/item.png` 会从 `preview/art/item.png` 加载。按原有文件 ID、尺寸和帧坐标渲染。发布挑战字体时，索引还需要 `challengeFont` 的字形和间距数据，以及字体图集条目的 `url`。可以组合使用公开图像与访客选择的本机素材。
