# 灯都古镇 · 中山 3D · V1.3

[在线地图](https://blake-deng.github.io/Guzhen-Zhongshan/) · [街坊讨论区](https://github.com/Blake-Deng/Guzhen-Zhongshan/discussions) · [地图纠错](https://github.com/Blake-Deng/Guzhen-Zhongshan/issues/new?template=map-correction.yml) · [贡献指南](CONTRIBUTING.md) · [贡献者名单](CONTRIBUTORS.md)

覆盖古镇、曹步、海洲的分期三维模型，基于公开路网、镇界、17,518 个建筑轮廓和七期卫星影像。可从利和中心沿灯饰商圈飞到星光联盟、灯都生态湿地公园，也可切换到全镇，沿河道查看海洲片区。

![核心区三维模型](data/备用视图/1.jpg)

## 海洲和曹步

点搜索框里的「海洲」或「曹步」看分区列表。选「富都花园」可以切换到路口对面的大信新都汇。也可以在网址后面加 `?place=富都花园`、`?place=海洲片区` 或 `?place=曹步片区`。在「全镇街景」里点「街坊」看住宅，点「厂区」看工业街区。

本次补绘[富都花园南北两片](data/homes-notes.md)、[大信以北三片住宅](data/caobu-notes.md)、[海洲三片村屋](data/haizhou-notes.md)和[五处厂房](data/district-workshops.md)，另有[20 处地名](data/district-places.md)。部分住宅使用方位名称，建筑外观、数量和层数为估绘，未逐栋核实 2026 年的变化。

## 直接查看

用手机或电脑[打开三维地图](https://blake-deng.github.io/Guzhen-Zhongshan/)。发现地图有误，欢迎[提交纠错](https://github.com/Blake-Deng/Guzhen-Zhongshan/issues/new)。

- 保存[最新离线地图](https://blake-deng.github.io/Guzhen-Zhongshan/offline.html)后用 Chrome、Edge 或 Safari 打开。约 7.5 MB，已包含场景、脚本、贴图、七期卫星图和三张备用图，无需服务器、地图密钥或网络请求。没有 WebGL 2 的设备也能看历年卫星图和备用渲染图。
- 本地生成的 Blender 工程已打包材质。推荐 Blender 4.5 或更新版本，在相机视图下切换时间轴第 1 至 8 帧，分别查看核心区、全镇、利和中心、灯都华庭临水别墅、水岸全景、富都花园、大信北侧住宅和海洲沿河民居。
- 运行 `npm run build` 可生成按米建模的通用 GLB，可导入 Blender 等三维软件。主要地标、商业建筑及住宅组团单独命名，普通建筑按街区分组。地表、绿化、道路、铁路和水系可以独立编辑。
- [全镇鸟瞰](data/备用视图/2.jpg) · [利和中心近景](data/备用视图/3.jpg) · [政府标准地图原图，粤TS（2023）第013号](https://www.zs.gov.cn/attachment/0/490/490779/2359940.jpg)

单指拖动旋转，双指缩放或平移。桌面端用左键旋转、右键平移、滚轮缩放。搜索地标或道路、点击标注可跳转到近景。按 H 切换纯净视图，按 Esc 退出自动漫游。

## 核对村巷、厂区和小区路网

在 2026 年三维图点「路网」，选「村巷」「厂区」或「小区」，点「原路」和「补绘」对照。点青绿色线可查看路段编号、长度、估宽和推断依据。欢迎在 Issues 附上版本、编号及街巷实际情况。

V1.2 在 1,786 段基准路网外另存了 2,598 段估绘线，约 64.24 公里。使用米级 AI 地表分类（当地影像以 2018 年为主，南端部分为 2021 年）、2026 年两期 Sentinel-2 及建筑间距推断。大部分路段缺少独立的交通类别证据。实际位置、门禁与通行情况待核实，不能用于导航。详见[估绘说明](data/lane-notes.md)和 [GeoJSON](data/支路估绘.geojson)。

网址末尾加 `?lanes=village`、`?lanes=industry`、`?lanes=estate` 可直达示例，`?lane=762` 直达具体线段。GLB 与 Blender 中的三个图层名称以「支路估绘」开头，可单独隐藏。

## 如何看古镇的变化

网页版默认打开 2026 年。底部可选 2000、2005、2010、2015、2020、2025 和 2026 年。按三角按钮自动播放，在最后一档按播放可从头开始。切换年份时保留当前视角。GLB 和 Blender 工程只含 2026 年场景，Blender 的八个相机帧用于切换机位。

- 点「看变化」选一个地点，再点底部描边的年份。例如选择「利和中心与古镇站」对照 2000 和 2026 年，或选「万科金域国际」对比最近两年。
- 点「卫星图」查看当时的俯视影像，单指拖动可平移。点「三维图」回到模型。2000 至 2015 年的地面分辨率约 30 米，2020 年起约 10 米。切换时受季节和清晰度影响，色调变化不一定意味着土地用途改变。
- 重复点「水塘」依次前往十处水面减少的地块。橙线为原图层中的边界，百分数代表其中被识别为水面的像元比例，不能直接解释成填塘面积。
- 链接支持 `?year=2000`、`?year=2025&focus=万科金域国际`、`?year=2020&pond=2&layer=satellite`。水塘按原图层面积从大到小编号。

历史三维场景按聚落范围、各期植被与水面、早期影像及地点资料估建。保留的普通建筑沿用现有轮廓，已拆旧楼及早期道路不能逐一复原。2026 年以 11 月 29 日 Sentinel-2 为主，结合 10 月 7 日影像复核。最新资料不能判定每座建筑的落成时间。详见[分期与图源](SOURCES.md#分期与图源)。

## 街区与楼盘

- 点「全镇街景」的「华庭」看临水别墅、水岸全景、联排庭院和沿街高层。点「村居」看裕豪、新兴、首龙和海洲的住宅。可用 `?place=灯都华庭&view=estate` 或 `?place=全镇街景&stop=yuhao` 直达。
- 在 2025 和 2026 年的三维地图中点普通房子的外墙或屋顶，可移到该栋楼前，拖动查看侧面和屋顶。也可用 `?house=1584` 等底图序号打开。序号为当前构建的内部索引。类别、朝向、层数、颜色和庭院基于资料和模型估算。
- 网页按视角加载 112 米方格内的门窗、栏杆、绿植等近景结构。GLB 和 Blender 版本含全镇的立面、门头、阳台与屋顶，细小配件采用简化版本。见[住宅建模说明](data/homes-notes.md)。

- 在搜索框里按商场、楼盘、其他地点或道路浏览。商场栏含 17 个商业地标或综合体条目和 2 个市场，2026 年楼盘栏含 24 个住宅区、村屋组团或楼盘条目。存在同一综合体的不同建筑，不能直接视为独立商场数量。部分地点只能定位到附近。缩小地图时相邻标签会自动避让，名称仍可搜索。
- 在 2025 或 2026 年的三维图点「全镇街景」，从中兴、商圈、会展、城南、曹步、海洲、华庭、住宅、村居、楼盘、街坊、厂区十二组中选一个视角，共 48 处。拖动转头，滚轮或双指缩放，点三角按钮轮播，按左右键切换，按 Esc 返回地图。两年共用街区细节。
- 选「城南」中的「万腾灯博」看商场正门，选「利和中心」看北侧塔楼。地图上输入旧名「利和灯博中心」也可找到万腾灯博。这个名称按项目要求显示，未核实正式更名时间。
- 在网址末尾加 `?place=全镇街景&stop=wanteng&light=night` 直达万腾灯博夜景。把 `wanteng` 换成 `lihe` 看利和中心，换成 `shops` 看中兴大道橱窗。省略 `light=night` 时显示日景。全部视角见 [street-view.js](src/street-view.js)。
- 在三维图点视角栏的「漫步」，从当前视角附近的人行道下到街上。WASD 或方向键走动，按住 Shift 奔跑，Q / E 或拖动画面转头，滚轮调视野，V 切换第一人称和第三人称，Esc 或「返回地图」回到地图。手机上用左下角摇杆，推到底即奔跑。楼房、围墙和花坛会挡住去路，路缘和台阶可以直接走上去。顶部显示附近的路名。电脑上左下角的小地图显示所在位置，点小地图可直接移过去。网址加 `?walk=1` 可直接进入，例如 `?place=星光联盟&walk=1`。
- 街上有行人沿人行道和小巷走动，有的停下来看手机或聊天。车流会跟车，遇到站在车道上的人或你的车会停下。
- 走近楼房能看到凹进去的窗、室内、窗帘、防盗网和空调外机，路面有裂缝、修补和井盖。雨天路面积水会映出街景，夜里路灯和车灯照亮周围的人、车和地面。人物、树木和车辆在 Blender 中制作，来源见 [SOURCES.md](SOURCES.md#街头人物树木和车辆)。
- 2025 和 2026 年的路口有红绿灯，横竖两个方向轮流放行（44 秒一个周期），车流遇红灯停在停车线前。位置见 [data/signals.json](data/signals.json)：1 处来自 OpenStreetMap 的 `highway=traffic_signals` 标注，其余 13 处是 OSM 未标注信号灯的主干道路口，按常理补上，数据中标为 `estimated`。
- 按 F 或点「开车」上车：W 油门，S 刹车和倒车，A / D 转向，空格手刹，V 切换车后视角和驾驶座视角，车速低于约 10 km/h 时再按 F 下车。车在路外会限速，撞到墙或其他车会停下。网址加 `?drive=1` 直接开车。
- 按 Y 或点「年份穿越」，人或车留在原地，场景每 7 秒换到下一个年份（2000 到 2026）。穿越期间仍可继续走或开。
- 右上角「黄昏」让天色在约 50 秒内从傍晚转入夜晚，路灯、橱窗和招牌逐渐亮起。街上的「天气」按钮在晴、雨、雾之间切换，「声音」开关街道环境声（车流、人声、商场附近的音乐、雨声、脚步和发动机声，全部在浏览器里实时合成），「画质」在高、中、低之间切换。手机默认用「中」，画面持续卡顿时会自动降一档。链接参数：`light=dusk`、`weather=rain` 或 `weather=fog`、`quality=low`、`quality=mid` 或 `quality=high`。
- 车流、招牌文字、日夜切换、动态玻璃反射和名称搜索仅在网页版提供。GLB 和 Blender 包含静态建筑、道路、路灯和基础立面贴图。
- 网页链接可带位置参数，例如 `?place=时代广场`、`?place=银泉广场`、`?place=华丰汇` 和 `?place=中兴大道街景`。点时代广场卡片上的「看钻石」可查看塔顶，点「看全楼」返回。也可直接用 `?place=时代广场&view=diamond` 查看钻石近景。

## 一起完善地图

想聊旧街巷、分享建模经验或提功能建议，欢迎到[街坊讨论区](https://github.com/Blake-Deng/Guzhen-Zhongshan/discussions)。在[贡献者名单](CONTRIBUTORS.md)查看已参与的朋友和署名方式。

欢迎通过 [Issues](https://github.com/Blake-Deng/Guzhen-Zhongshan/issues) 提供地名、道路、楼栋或年份的纠错线索。想直接改模型，可以 Fork 本仓库，按[贡献指南](CONTRIBUTING.md)修改并提交 Pull Request。

原创代码采用 [MIT 许可](LICENSE)。地图、影像、衍生数据库和第三方依赖分别适用[来源说明](SOURCES.md)及[第三方许可](THIRDPARTY.txt)中的条款。

## 在 GitHub Pages 发布

每个提交到 `main` 的 Pull Request 都会运行 **Map tests and build**。检查覆盖 7 个年份、街景与建筑几何、网页构建和数据包完整性。通过检查并解决评审意见后，由维护者合并。

合并后，[GitHub Actions](https://github.com/Blake-Deng/Guzhen-Zhongshan/actions/workflows/map.yml) 从 `main` 重新构建 `docs/` 并部署。网站地址不变。工作流不会向仓库回写生成文件，仓库里的 `docs/` 和 `dist/` 保留 V1.3 快照。请通过[线上地图](https://blake-deng.github.io/Guzhen-Zhongshan/)和[数据下载](https://blake-deng.github.io/Guzhen-Zhongshan/guzhen-data.zip)获取最新发布版。

维护者可在 **Actions → Map checks and Pages → Run workflow** 选择 `main` 重新构建、刷新贡献者名单并发布。Pages 的发布来源设为 **GitHub Actions**。Fork 默认不部署到本项目。

## 本地及云端构建

需要 Node.js 22 和 Python 3。安装、构建与预览命令如下。

```sh
npm ci
npm run web
npm start
```

- `npm run release` 更新 `docs/`，并在项目上一级目录生成「灯都古镇-V1.3-发布包.zip」。解压外层包，将 `index.html`、`guzhen-data.zip` 和 `media` 目录一起放在静态站点根目录。页面右上角的信息按钮内提供数据、来源说明和许可下载。仅离线浏览可直接用单页版。
- 街区布置使用 [blocks.json](data/blocks.json)。若修改了建筑轮廓或道路，可安装 Shapely 2.1 或更新版本后执行 `python3 src/blocks.py` 重新选址，再按顺序运行 `python3 src/estates.py`、`python3 src/dwellings.py` 和网页构建。
- Python 依赖分两份：`python3 -m pip install -r requirements.txt` 只装校验脚本需要的 Shapely；重做数据预处理再装 `requirements-data.txt`。安装后运行 `python3 src/lane_obstacles.py` 和 `python3 src/check_lanes.py` 可检查估绘支路，CI 也会运行这两步。
- `npm run release` 之后运行 `npm run smoke`，会用本机 Chrome 以软件渲染打开在线版和离线版，检查三维场景、地标搜索和历年卫星图能否加载，截图写到 work 目录。CI 每次也会运行。
- `npm test` 检查每档影像、地标、路网、住宅、商业和几何坐标，并验证年序回到 2026 后的网格规模。
- `src/history.js` 装配分年图层，`data/history` 存放时间索引、影像和波段来源。一般构建可直接使用预处理结果。重做遥感分类需按[数据说明](SOURCES.md#分期与图源)准备工作目录后运行 `python3 src/epochs.py`。
- `npm run web` 只刷新浏览版：dist/index.html 是内嵌全部图片的离线单页；dist/online.html 是在线版，场景数据（scene.bin）、备用图、七期卫星图和街头模型放在 dist/media：网页约 1.7 MB，场景数据约 1.5 MB 可被浏览器缓存，图片用到时才下载，人物、树木和车辆（约 4 MB）在第一次漫步、开车或看街景时下载（离线版约 13 MB）。完整构建还会生成 GLB 并运行 glTF Validator，将报告写到 work/validation.json。
- 如需同步生成 Blender 工程，先运行 `npm run build` 生成 GLB，使用独立 Python 3.11 环境安装 `bpy==4.5.17`，再运行 `python src/blender.py`。Blender 工程和预览图是独立文件，修改网页后需按需重新导出。
- 街上的画面分几个文件：`src/people.js`、`src/plants.js`、`src/cars.js` 画人物、树木和车辆，`src/facade.js`、`src/pavement.js` 画近看的墙面和路面，`src/lamps.js`、`src/shadows.js` 管夜灯和移动的影子，`src/film.js` 做最后的成片效果（环境阴影、雾气、积水倒影、泛光、明暗适应和调色）。人物、树木和车辆的模型由 `src/people/build.py`、`src/plants/build.py`、`src/cars/build.py` 生成，需要 `bpy`、numpy 和 Pillow，用法写在各文件开头。日常构建直接用 `data` 里的成品，无需重做。
- `data/places.json` 存放补充地名、来源与定位范围。`src/centres.js` 定义时代广场、银泉广场和华丰汇。`src/homes.js` 生成新增住宅，`src/traffic.js`、`src/streets.js` 和 `src/glazing.js` 分别控制车流、路面设施和玻璃与招牌。
- `src/places.js` 定义其余地标体块、屋顶和灯带，`src/model.js` 生成普通建筑和分层网格，`src/viewer.js` 控制镜头、日夜、漫游与交互，`src/catalog.js` 汇总可搜索的地标、地点和道路并处理分年显示与旧名，`src/sky.js`、`src/train.js` 分别绘制天空和城际列车，`src/comparisons.js` 存放「看变化」的对比点，`src/template.html` 管理交互布局。
- `data/model.json` 是可直接构建的米制场景数据。经纬度换算为 X = (经度 − 113.185) × 102800，Z = (22.620 − 纬度) × 110750。经纬度版图层及估高另存于 data。
- `src/prepare.py` 记录最初的地图预处理方法。它依赖独立的本地原始切片（work 目录下的 town.osm、south.osm、cmab.geojson、overture.geojson、esa.tif）和 numpy、shapely、rasterio。仓库已含预处理成果，日常构建无需这一步。

## 精度与署名

建筑高度以模型估计为主。地标外观、住宅排布、树木位置、夜间照明、车流和列车为示意，平面地表未还原地形和全部桥梁高差。图层年份不同，可能存在偏移、粘连或缺失。仅供空间浏览与建模研究。

© OpenStreetMap contributors · Overture Maps Foundation（ODbL 1.0）。包含 East Asian Buildings、Zhang 等 CMAB 与 ESA WorldCover 2021 v200 的处理成果（CC BY 4.0）。历年图层包含 USGS Landsat、DLR WSF Evolution 和经处理的 Copernicus Sentinel-2 数据。详见 [数据来源、局限与许可](SOURCES.md) 及 [第三方代码许可](THIRDPARTY.txt)。
