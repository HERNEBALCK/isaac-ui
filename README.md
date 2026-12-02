# Isaac UI

A framework-free web UI kit for The Binding of Isaac: Repentance.

《以撒的结合：忏悔》网页组件库。包含道具图鉴、HUD、菜单及可复用的网页组件。预览页提供可复制的 HTML 和 CSS，原版素材从本机游戏读取。

## 在线预览

[打开 GitHub Pages 预览](https://hernebalck.github.io/isaac-ui/)。可直接浏览组件示例和代码。要看原版贴图，点「加载本机素材」并选择已解包的游戏安装目录，文件由浏览器在本机读取。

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
