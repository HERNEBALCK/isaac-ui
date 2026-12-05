# Isaac UI

A framework-free web UI kit for The Binding of Isaac: Repentance.

《以撒的结合：忏悔》网页组件库。包含道具图鉴、HUD、菜单及可复用的网页组件。预览页提供可复制的 HTML 和 CSS，原版素材从本机游戏读取。

## 在线预览

[打开 GitHub Pages 预览](https://hernebalck.github.io/isaac-ui/)。可直接浏览组件示例和代码。

## 导入预览素材

1. **准备好解包目录。** 已有素材 ZIP 时，先解压到文件夹。使用 Steam 游戏资源时，退出游戏，在《忏悔》安装目录运行 `tools/ResourceExtractor/ResourceExtractor.exe`，等解包完成。
2. **选择包含 `resources` 的那一级。** 打开[在线预览](https://hernebalck.github.io/isaac-ui/)，点击页顶的「加载本机素材」。选择解压出的 `isaac-ui-preview-assets` 文件夹，或选择已经解包的游戏安装根目录。
3. **确认导入结果。** 页顶显示已读取的图像数量后，打开「道具」「人物／堕化人物」或「字体」查看效果。导入的素材保存在当前浏览器，刷新后自动恢复。需要移除时，点击「清除已保存素材」。

**UI 源码包**用于本机运行和开发组件库。**素材包**用于给预览页导入贴图与字形。

## 本机运行

需要 Node.js、Python 3.10+ 和已解包的《忏悔》游戏资源。可使用 Steam 游戏目录下的 ResourceExtractor 解包。

下载并解压 [源码包](https://github.com/HERNEBALCK/isaac-ui/releases/download/v0.1.0/isaac-ui-0.1.0-source.zip)，在解压后的 isaac-ui 目录用 PowerShell 运行。将游戏路径换成你的安装位置。

```powershell
python -m pip install -r scripts/requirements.txt
$env:ISAAC_GAME_DIR = 'D:\Steam\steamapps\common\The Binding of Isaac Rebirth'
npm start
```

在浏览器打开终端显示的本机地址。若 4173 无法启动，可先运行 `$env:PORT = '5173'` 再执行 `npm start`。若系统的 Python 命令是 python3，可将 ISAAC_PYTHON 设为 python3。

## 接入与许可

[组件参数](references/components.md) · [素材索引](references/assets.md) · [AI Skill](SKILL.md)

非官方粉丝项目，用于非商业学习和本机展示。源码采用 [MIT](LICENSE)，Fusion Pixel 字体采用 [SIL OFL 1.1](assets/fonts/FusionPixel-OFL.txt)。游戏图像和商标归各自权利方所有。[素材来源与署名](ATTRIBUTION.md)
