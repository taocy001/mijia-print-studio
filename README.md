# 留影工坊 · Mijia Print Studio

给米家桌面照片打印机 2 做一个随手可用的工作台。在 Android 或电脑浏览器里排好照片、月历和扑克牌，通过蓝牙印出来。非小米官方应用。

[下载 Android 测试版](https://github.com/taocy001/mijia-print-studio/releases) · Android 12 及以上 · 支持 3 寸方形背胶、6 寸及两张 4 寸拼接相纸

## 把照片做成纪念卡

![电脑编辑器中，宇航员肖像放进「银河任意门」模板](docs/screenshots/portrait-template.jpg)

选照片、套模板，拖动或缩放到合适的位置。还可以拼照片条、给证件照换底色，或把一句悄悄话藏进覆膜。图中使用 NASA 公共领域肖像。[照片来源](tests/fixtures/faces/SOURCES.txt)

## 一张相纸的三种用法

| 印一张月历 | 挑两张喜欢的牌 | 拼在同一张纸上 |
| --- | --- | --- |
| ![二月月历，显示农历与春节假期](docs/screenshots/calendar.jpg) | ![选牌器中正在给下幅挑选世界风景牌](docs/screenshots/card-picker.jpg) | ![打印前检查上幅宫廷牌、下幅威尼斯风景牌](docs/screenshots/mixed-print.jpg) |
| 选月份，印出节气、农历和假期。 | 十副插画牌组可跨组混搭，也可选四种花色的同一点数或整副牌。 | 两张 4 寸共用一张 6 寸纸。只选一张牌时，下幅留白。 |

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
