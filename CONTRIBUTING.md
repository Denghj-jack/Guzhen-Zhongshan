# 一起完善灯都古镇

## 参与讨论和署名

想补哪条街、某栋楼过去叫什么、从哪里开始建模，都可以在[街坊讨论区](https://github.com/Blake-Deng/Guzhen-Zhongshan/discussions)交流。欢迎提供有权公开的资料。想为被采纳的线索署名，请参阅[贡献者名单](CONTRIBUTORS.md)。

## 发现不准确的地方

欢迎用[地图纠错表单](https://github.com/Blake-Deng/Guzhen-Zhongshan/issues/new?template=map-correction.yml) 提交纠错建议，无需写代码。请写明地点、所选年份、地图上看到的情况和建议改法。能提供附近路口、查看链接、资料日期或公开来源，会更方便核对。若页面打不开，请附设备型号、浏览器和复现步骤。

请勿公开住户信息、私人联系方式或可辨认的人脸、车牌。只上传有权公开分享的照片和资料。对于未获转载许可的图片，请提供原网页链接。

## 修改代码或数据

在 GitHub 上 Fork 仓库，在自己的副本点击 **Sync fork → Update branch** 同步最新修改。把副本克隆到本地，从更新后的 `main` 新建分支。建议每次集中修改一个地点或一类问题。

| 要改的内容 | 从哪里开始 |
| --- | --- |
| 估绘支路、几何检查与路段编号 | [识别说明](data/lane-notes.md)、[筛选脚本](src/lanes.py)、[检验脚本](src/check_lanes.py) |
| 地名、分类、位置和旧名搜索 | [地点表](data/places.json) 和 [地点目录](src/catalog.js) 和 [搜索逻辑](src/viewer.js) |
| 首次显示的年份 | [地标分期表](data/landmark-years.json) 和 [分期依据](data/landmark-notes.md) |
| 灯都华庭等小区的楼位和外观 | [布置脚本](src/estates.py) 和 [建筑模型](src/estates.js) |
| 其他楼盘、普通民居和街景视角 | [楼盘](src/homes.js)、[民居](src/dwellings.js)、[视角](src/street-view.js) |

地名或楼位改动请在地点表的 `source` 字段或相应的 `data/*-notes.md` 中注明依据。位置只能确定到附近时，保留 `approx: true` 并说明原因。估计的楼高、层数或年份请标明为估算。改动布局脚本或底图后，按 [构建说明](README.md#本地及云端构建) 更新相关数据。

## 本地验证和提交

准备 Node.js 22 和 Python 3，在仓库根目录运行以下命令。

```sh
npm ci
npm test
npm run release
python3 src/check_release.py
npm run smoke
python3 -m pip install -r requirements.txt
python3 src/lane_obstacles.py
python3 src/check_lanes.py
npm start
```

打开 [本地地图](http://localhost:4173/)，按名称搜索并点选改过的地点。核对地图标注、定位、日夜外观和相邻年份。改建筑时请拉近并旋转视角，检查楼栋有无重叠、入口是否朝向街道。也请在手机竖屏尺寸下检查按钮和文字。

把修改推送到自己的分支，向原仓库的 `main` 提交 [Pull Request](https://github.com/Blake-Deng/Guzhen-Zhongshan/compare)。请说明改动、来源、验证结果和仍不确定的地方，有对应 Issue 时请附编号。请按文件名选择源码、数据和说明文档提交。无需提交本地构建生成的 `docs/`、`dist/`、GLB、Blender 工程、缓存或压缩包。

## 检查和发布

1. 提交 PR 后，查看 **Map tests and build**。第一次参与时，GitHub 可能需要维护者确认后才开始运行。
2. 如果检查失败，打开 **Details** 查看出错步骤，在同一个分支修复并推送。如果主分支有新提交，请先更新 PR 分支再检查。
3. 维护者核对改动、解决评审意见并合并后，网站自动重新构建并发布。可在[发布记录](https://github.com/Blake-Deng/Guzhen-Zhongshan/actions/workflows/map.yml)查看进度。

## 许可与署名

原创代码遵循仓库的代码许可。地图、影像及衍生数据按各自的条件使用，详见 [数据来源与许可](SOURCES.md)。引入新数据时，请提供原始出处、许可链接、署名和处理说明。第三方库的许可见 [THIRDPARTY.txt](THIRDPARTY.txt)。
