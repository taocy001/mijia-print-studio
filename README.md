# 留影工坊 · Mijia Print Studio

用米家桌面照片打印机 2，把照片放进插画模板，或从十副主题扑克里挑两张喜欢的牌，拼在一张相纸上。支持 Android 和电脑浏览器，非小米官方应用。

[Android 测试版发布页](https://github.com/taocy001/mijia-print-studio/releases) · Android 12 及以上 · 3 寸方形背胶、6 寸及 4 寸拼接相纸

## 照片模板 · 把人像装进太空舱

| 用自己的照片挑模板 | 「银河任意门」成品预览 |
| --- | --- |
| <img src="docs/screenshots/template-browser.jpg" alt="手机模板图库，宇宙奇想分类中的模板带有照片预览" width="230"> | <img src="docs/screenshots/portrait-template.jpg" alt="电脑编辑器中，宇航员肖像装进太空舱舷窗" width="640"> |

一张人像可以放进舷窗，两张合照可以排成双人便当。按美食茶歇、宇宙奇想、自然旅行等主题挑模板，再拖动或缩放每张照片。图中肖像来自 NASA。[照片来源](tests/fixtures/faces/SOURCES.txt)

## 插画扑克牌 · 两张牌，一张相纸

| ① 选牌组 | ② 上下幅自由混搭 | ③ 看排版，再打印 |
| --- | --- | --- |
| ![十副插画牌组的封面](docs/screenshots/card-collections.jpg) | ![上幅选宫廷黑桃 K，下幅从世界风景中选威尼斯](docs/screenshots/card-picker.jpg) | ![宫廷与威尼斯两张牌在同一张六寸纸上的打印预览](docs/screenshots/mixed-print.jpg) |

十副牌涵盖宫廷、世界风景、中国历史人物、社会讽刺、中国与希腊神话、中外历史事件、诗词和计算机史。六寸拼接纸上可以只印一张，下幅留空；也可以印同点数的四种花色，或一次印完含大小王的 54 张牌（27 张相纸）。

也可以用留影工坊制作[农历月历](docs/screenshots/calendar.jpg)、姓名贴和证件照。

## 开始打印

- **Android**　在系统蓝牙中配对打印机，打开 App 并允许「附近设备」。选好作品后点「预览打印」，检查纸型与张数，再确认打印。
- **Windows**　安装 64 位 Python 3.12 或更新版本，与打印机配对，双击 [Start-Windows.cmd](Start-Windows.cmd)。在向导中选择打印机并打开编辑器。
- **Mac**　安装 Python 3.12 或更新版本及 Xcode 命令行工具，与打印机配对后，在仓库目录运行下方命令。
- **同一 Wi-Fi 共享**　在 Android 的「更多 → 共享打印」开启 Web，其他手机可用浏览器打开显示的地址。开启 AirPrint 后，iPhone、iPad 和 Mac 也能从系统打印菜单发送照片。共享使用局域网 HTTP，请在可信网络开启。

<details>
<summary>Mac 启动命令</summary>

```sh
python3 -m venv build/venv
build/venv/bin/pip install -r web/requirements.txt
python3 web/build_bluetooth.py
build/venv/bin/python airprint/build_renderer.py
export MIJIA_BLUETOOTH_ADDRESS='填入已配对打印机的蓝牙地址'
build/venv/bin/python desktop/serve.py
```

本机浏览器打开 `http://127.0.0.1:8635`。需要局域网访问时，启动参数见 `desktop/serve.py --help`。

</details>

项目采用 [MIT 许可](LICENSE)。字体、表情、模型及其他组件见[第三方来源](THIRD_PARTY.md)。
