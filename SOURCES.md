# 灯都古镇 · 数据来源与建模说明

模型覆盖广东省中山市古镇镇的古镇、曹步、海洲片区，供浏览城镇布局、比较街区尺度和继续建模。依据 OpenStreetMap 镇界，在本地平面上计算的范围约 **51.85 平方千米**。[古镇镇政府简介](https://www.zs.gov.cn/gzz/gzgk/gzjj/)公布的辖区总面积为 **52.2 平方千米**。两者的边界来源和面积计算方法可能有差异。模型不能用于确权、工程测量或导航。

## V1.3 海洲与曹步

- [富都花园和大信新都汇](data/homes-notes.md)依据中山市地名公告、镇政府村情介绍和分期影像核对。另补[大信北侧三片住宅](data/caobu-notes.md)。模型中的 33 个高层体块取代原先的 36 处零散轮廓。
- [海洲村屋](data/haizhou-notes.md)补入 157 个低层住宅体块。[两片区厂房](data/district-workshops.md)共补入 42 个体块，含 12 个光伏示意屋面。以上数据与新增的 [20 个地名点](data/district-places.md)同样使用下文的坐标、版权和署名约定。
- 土地与屋顶参照不同时间的公开影像。10 米级的 2026 年 Sentinel-2 只支持片区核查，不能据此确认单栋外观、业主、交付和通行情况。

## 2026 年支路估绘

V1.2 在原路网之外增加 [2,598 段辅助估绘线](data/支路估绘.geojson)，其中 117 段的采样点邻近交通类像元，其余主要是建筑间隙和硬化地面推断。使用 Li 等（2023）[SinoLC-1 华南](https://doi.org/10.5281/zenodo.7709281)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）分类图，经裁切、重采样、空隙分析和线网筛选。分类源影像以 2018 年为主、南端少量 2021 年，两期 2026 年 Sentinel-2 影像供区域复核。详见[提取方法、模型检验、日期与限制](data/lane-notes.md)。图层仅在 2026 年显示，不表示这一年开通。

## 地图与地理数据

| 来源及许可 | 在模型中的使用方式 |
| --- | --- |
| [中山市自然资源局发布的 2023 版标准地图](https://www.zs.gov.cn/zrzyj/tpxw/content/post_2359940.html)，附件 [24 古镇镇](https://www.zs.gov.cn/attachment/0/490/490779/2359940.jpg) | 原图见左侧链接，用来对照镇域、交通、水系和地名。按发布页要求，使用原图须标注审图号 **粤TS（2023）第013号**。该号仅对应政府原图，不能作为本三维模型的审图号。 |
| © OpenStreetMap contributors，详见[版权说明](https://www.openstreetmap.org/copyright)与 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | [主区下载](https://api.openstreetmap.org/api/0.6/map?bbox=113.140,22.580,113.240,22.708)及[南部补取](https://api.openstreetmap.org/api/0.6/map?bbox=113.146,22.555,113.225,22.581)按要素编号合并，再用[关系 5668294](https://www.openstreetmap.org/relation/5668294)拼合镇界并裁切。采用道路、水系、绿地、运动场、用地、城际铁路和 487 个建筑轮廓。链接会返回更新后的数据。 |
| © OpenStreetMap contributors, Overture Maps Foundation。[Buildings 2026-11-18.0](https://stac.overturemaps.org/2026-11-18.0/buildings/building/collection.json)，[署名及许可](https://docs.overturemaps.org/attribution/)为 ODbL 1.0 | 局部读取分片 00377。跳过其中来自 OSM 的重复记录，扣除既有建筑、道路与铁路缓冲区、水面及幸福华庭预留区，剔除狭小碎片并简化轮廓，保留 16,357 个面。所取区域的记录没有高度或层数。 |
| Qian Shi 等，[East Asian Buildings](https://doi.org/10.5281/zenodo.8174931)，2023，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 经 Overture 引入的东亚建筑轮廓。相邻屋顶可能连成一片，大型建筑也可能被识别为多个面。 |
| Yecheng Zhang、Huimin Zhao、Ying Long，[CMAB 第 7 版](https://doi.org/10.6084/m9.figshare.27992417.v7)，2025，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，另见[数据论文](https://doi.org/10.1038/s41597-025-04730-5) | 主要用于匹配楼高。在 OSM 与 Overture 留空处，另取距已有建筑超过 2 米、面积至少 120 平方米且避开道路等保留区的 674 个面。数据年份、轮廓错位和楼群合并都会影响高度匹配。 |
| Daniele Zanaga 等，[ESA WorldCover 10 m 2021 v200](https://doi.org/10.5281/zenodo.7254221)，2022，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 从 [N21E111 图幅](https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N21E111_Map.tif)裁取古镇周边。对林木、草地、农田、湿地与水体分类做平滑和矢量化，补入与已有水面不相交的小型水塘。10 米像元不能定位单棵树或精确岸线。 |

© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. [产品使用说明](https://esa-worldcover.org/en/data-access)

## 分期与图源

各期使用同一镇界和本地米制坐标。浏览器使用的 WebP 已裁切、重投影和压缩。原始下载地址和波段见[图源清单](data/history/sources.json)，分期算法见 [epochs.py](src/epochs.py)。

| 观察档 | 影像 | 用途与限制 |
| --- | --- | --- |
| 2000、2005 | Landsat 7（2000-10-16）、Landsat 5（2005-11-23） | 地面分辨率 30 米。颜色分景拉伸，以观察成片变化。 |
| 2010 | Landsat 5（2010-09-18、08-01、03-26） | 按此顺序，优先保留 QA_PIXEL 低六位为零的像元。全部无效时保留首景。这张合成图跨越多个季节。 |
| 2015 | Landsat 8（2015-10-18） | 与前几期均为轨道 122、行 044，Collection 2 Level-2 地表反射率。 |
| 2020、2025 | Sentinel-2 L2A（2020-12-05、2025-11-29） | 图幅 49QGF。可见光与近红外分辨率 10 米，短波红外 20 米。 |
| 2026 | [Sentinel-2B 11 月 29 日](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_49QGF_20261129_0_L2A)，另用 10 月 7 日复核 | 在查到的 12 月 4、6、9 日各景中，整景云量均超过 90%。选用整景云量约 0.23% 的 11 月 29 日影像，与 2025 年同月同日对照。 |

Landsat imagery courtesy of the U.S. Geological Survey，访问途径为 [Microsoft Planetary Computer](https://planetarycomputer.microsoft.com/dataset/landsat-c2-l2)。Contains modified Copernicus Sentinel data (2020, 2025, 2026)，访问途径为 [Earth Search](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a)。历史聚落参考 DLR，Marconcini 等（2021），[World Settlement Footprint Evolution](https://geoservice.dlr.de/catalogue/srv/metadata/42a7aba1-bb5f-4eb6-9244-5b64ee6a5f81)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。按当地范围裁切、重投影、平滑并按年份筛选，30 米像元表示聚落首次被识别的时间。

- **建筑与道路。** 在 2000 至 2015 年，用聚落范围与当时的卫星信号筛选现有建筑轮廓，普通体块高度分别限为 12、17、24、36 米。道路根据已知通道年代及周围聚落推演，可能有断头路或较晚的线形。2020 年后结合地表分类。[地标](data/landmark-notes.md)、[住宅](data/homes-notes.md)、[商业](data/retail-notes.md)和[道路](data/road-notes.md)有单独的依据说明。首次显示不等同开业或交付。
- **大屋面估计。** 筛选 2026 年两期均明亮、植被信号弱且不在既有建筑、道路、铁路、水面、公园和运动场上的较大连续斑块。按 8 米高简化表示，2020、2025 和 2026 年档分别首次显示 76、56 和 36 处。其间可能有硬化场地或工地，不据此统计新建楼栋。
- **水面与绿化。** 用绿光和短波红外计算改进归一化水体指数，结合近红外、红光识别植被。保留原河道及部分窄水面。十处旧水面在 2020 或 2025 年检测到的水体像元占比超过 27%，在 2026 年 10 月和 11 月均低于 15%，最新模型不再沿用旧水面。只有两处在 2025 年仍超过 27%。其余变化可能更早。小水塘、阴影、水生植被、临时排水和季节差异均会造成误判。

若需重建，在 `work/history` 中将 WSF 文件命名为 `wsf22.tif`，Landsat 按年份命名为 `gzlandsatYYYY.tif`，按清单保留原始波段顺序并先合成 2010 年。Sentinel-2 各波段用 GDAL 的 `-projwin_srs EPSG:4326 -projwin 113.141 22.692 113.23 22.558` 裁切，命名为 `YYYYMMDD-波段键.tif`，10 月复核不需 visual。安装 numpy、scipy、rasterio、shapely 2 和 Pillow 后，在项目根目录运行 `python3 src/epochs.py`。年份掩码中的低位对应 2000 年，最高有效位对应 2026 年。

## 怎样理解模型数字

[建筑轮廓](data/建筑轮廓.geojson)共有 **17,518 个面**，其中 17,502 个为普通建筑底稿，16 个地标单独建模。部分普通轮廓已在商业模型中替换，并按年筛选。轮廓裁切会拆分原始要素，因此不能把面数当作实有楼栋数。另建的幸福华庭 17 栋、V1.2 八个组团的 96 个示意住宅体块（含 2 处在建）、本次补绘的住宅与厂房及影像估算屋面不计入该数。[楼高估计](data/楼高估计.json)的每一行与轮廓文件中的同序要素配对，原始编号可能重复。

| 高度标记 | 轮廓数 | 含义 |
| --- | ---: | --- |
| `sample` | 16,079 | 从面内代表点查找最近的 CMAB 建筑面，距离不超过 7 米时取其高度。邻近楼栋可能共用一个估计值。 |
| `typical` | 1,423 | 匹配距离过远或公寓、办公楼估值偏低时，根据面积、类型及固定随机种子选取示意高度。 |
| `design` | 15 | 为地标设定的造型参数。裙楼、塔楼、天窗等部件可有独立高度。 |
| `reported` | 1 | 利和中心主塔使用公开资料的 305 米。 |

普通建筑主体高度限在 3.4 至 130 米。[模型数据](data/model.json)还包含 1,785 段道路线、134 个水面、约 4.96 千米城际铁路及 40,661 个基础植树点。2026 年档补丁应用后有 1,786 段道路线，移除 10 个旧水面、补入 22 个影像斑块。道路按等级估宽，树木按绿地和道路分布生成，另有地标装饰树。高架桥墩、门窗、屋顶、材质和夜景灯带都经过艺术化处理。

地理文件采用 WGS84 经纬度。网页和 GLB 以东经 113.185°、北纬 22.620° 为原点，单位为米，X 轴正向朝东，Y 轴朝上，Z 轴朝南。经纬度每度分别近似换算为 102,800 米和 110,750 米。地面按平面处理。详见[数据处理脚本](src/prepare.py)和[几何生成脚本](src/model.js)。

## 地标参照

- **利和中心**。依据[中山市市场监督管理局的项目介绍](https://www.zs.gov.cn/zszjj/gkmlpt/content/2/2526/post_2526248.html)确定主塔高度。塔冠、玻璃幕墙、裙房轮廓和相邻楼体采用简化设计。
- **利和幸福华庭**。[项目资料的建筑高度条目](https://www.sohu.com/a/326972051_100021790)列出 1 至 7 幢高 168 米，8 至 17 幢高 71.65 或 87.4 米。参考 [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9)观察楼群布局，按两排近似布置，北排分为 4＋3 栋，南排分为 3＋2＋2＋3 栋。南排两档高度的逐栋分配为示意。影像署名为 Esri、Vantor、Earthstar Geographics、GIS User Community。模型未嵌入 Esri 影像。
- **华艺广场**。参考[中山市文广旅局介绍](https://www.zs.gov.cn/zjzs/lygg/zssj/content/post_2118179.html)及[买购网项目介绍](https://www.maigoo.com/citiao/1280050.html)。模型采用约 52 米的裙楼和 198 米的塔楼，二者均以地面为基准。轮廓表中的 53 米仅为造型参数。
- **会展中心及灯饰卖场**。[第 26 届古镇灯博会展后报告第 37 页](https://limg.jiagle.com/gilf/postshowreport/26cn.pdf#page=37)用于核对主会场及利和、华艺、星光、时代等分会场。外观与灯光见[地标脚本](src/places.js)。资料页面与照片仅供参照，未作为建筑贴图。

## 街区补充资料

- **三座商业高楼**。时代广场沿用 OSM way 127530815，银泉广场依据 way 635151303、银泉酒店节点 5995196725 及用户提供的名称，华丰汇依据 way 635151275。主体模型顶高分别采用 86、106、108 米，均为造型估算，不能视作实际楼高。时代广场街角外观参考上述灯博会报告第 37 页。按用户描述，入口中轴上方的塔冠仅设一颗刻面钻石。标志自屋面起约 8.4 米，含标志的模型顶高约 94.4 米。尺寸、朝向和配色为示意。历史场景随整栋楼沿用这一外观，未查证标志安装时间。屋顶和街区参考 [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9)（Esri、Vantor、Earthstar Geographics、GIS User Community）。华丰汇中心附近的 [Esri 元数据](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/identify?geometry=113.18208%2C22.60826&geometryType=esriGeometryPoint&sr=4326&layers=all&tolerance=1&mapExtent=113.18108%2C22.60726%2C113.18308%2C22.60926&imageDisplay=800%2C800%2C96&returnGeometry=false&f=pjson) 对应 2025 年 3 月 19 日 Vantor Vivid Advanced，分辨率 0.34 米，标示精度 8.47 米。此记录仅代表查询位置和当时的影像版本。没有打包或分发 Esri 影像。
- **小区**。万科城、龙光天禧、万科中央公园、万科金域国际、央园华府、中山古镇雅居乐花园、保利和光尘樾，以及湿地公园北侧住宅的[分期和估算依据](data/homes-notes.md)。2026 年万科金域国际北侧的两个施工框架和保利东侧三处住宅的外墙进度为估计。
- **名称**。[补充名录](data/places.json) 记录出处及示意点位。OSM 编号中 n 是节点，w 是路径。ring 是投影后的平面边界。approx 表示估计点位，部分只参照同名公交站或商户地址。资料覆盖所取镇内 OSM 已具名的住宅、商场、市场范围，无法保证所有现实地点、楼栋名称或最新开业状态。另有部分酒店和地址取自 [Overture Maps Places 2026-11-18.0 分区 00015](https://stac.overturemaps.org/2026-11-18.0/places/place/00015/00015.json) 中由 Meta 提供的记录，适用 [CDLA-Permissive-2.0](https://cdla.dev/permissive-2-0/)，许可正文见 [THIRDPARTY.txt](THIRDPARTY.txt) 及网页信息页。
- **街道**。网页车辆沿模型道路中心线偏移行驶，根据道路宽度推断车道数和方向。路口、标线、路灯和车辆为示意，无实时交通、信号控制或逐车避让。玻璃使用视角相关的模拟天空和天际线反射。商场招牌为自行排版的名称。

- **中兴大道中**。2025 和 2026 年采用相同的街景细节。星光联盟与华艺广场的外立面参考上文的灯博会展后报告。世贸新天地沿商业建筑边界设橱窗，内街麦当劳参考 [OSM 节点 13433103262](https://www.openstreetmap.org/node/13433103262) 中兴大道 17 号世贸商业广场 1 区首层的地址。67 个开间包括多个相连的入口和橱窗。实际店数、门头、在营情况和广告内容未逐一核实。灯饰类招牌使用品类名称，灯箱为自行设计。车道数、车型、车牌、绿化、停车位和夜景灯光均为模拟。

## 全镇街景 V1.3

2025 和 2026 年共用十二组、48 处街景视角。沿街店面按建筑轮廓、道路走向和可用净空布置。2026 年模型包含 1,348 段普通店面和 122 个重点商场开间，后者包含上文的中兴大道部分。相邻开间可能共用一个入口，不能据此推算真实店铺数量。252 块路牌按道路名称生成。沿街路灯、球场划线、桥栏、瓦顶、厂房屋顶和光伏板均为示意，取位见[街区数据](data/blocks.json)。

利和中心南侧的商场在本模型中显示为**万腾灯博**。旧名「利和灯博中心」仍可搜索，历史资料保留原文。此名称为项目指定用名，未核实正式更名日期。北侧利和中心主塔、住宅和酒店沿用各自名称。商场入口、格栅、雨棚和灯饰展窗为模型设计。

## 街头人物、树木和车辆

漫步、开车和全镇街景里的人物、树木和车辆由脚本在 Blender 中生成，成品放在 `data/people`、`data/plants` 和 `data/cars`。

- **人物**。十个人的身体、衣服、头发和皮肤贴图取自 [MakeHuman / MPFB2](https://github.com/makehumancommunity/mpfb2) 的 CC0 素材，经 [HumanGenWeb](https://github.com/NastyFFM/HumanGenWeb) 整理的数据读取，再拼合衣服、减面，每人烘焙一张贴图。走路、奔跑、站立、聊天和看手机的动作剪自[卡内基梅隆大学动作捕捉库](http://mocap.cs.cmu.edu/)，BVH 文件取自 [cmu-mocap](https://github.com/una-dinosauria/cmu-mocap)。人物均为虚构，衣服颜色随机搭配。做法见 [src/people/build.py](src/people/build.py)。
- **树木**。榕树、紫荆、杧果、大王椰、灌木和绿篱按华南常见行道树的样子生成，位置沿用已有的植树点和绿化带。树种为示意，未逐棵核实。做法见 [src/plants/build.py](src/plants/build.py)。
- **车辆**。轿车、SUV、面包车和小货车为通用外形，不对应任何品牌。做法见 [src/cars/build.py](src/cars/build.py)。
- **近看的墙面和路面**。窗内房间、窗帘、防盗网、空调外机、瓷砖、雨水痕、沥青裂缝、井盖和铺砖由程序按规则画出，均为示意，不代表具体楼栋或路段的现状。

## V1.3 建筑覆盖范围

2026 档的 17,518 个底图建筑轮廓中，17,214 个普通轮廓逐栋生成建筑近景，229 个轮廓由原先五个专门布置的小区替代，另有 36 个轮廓由富都花园和大信北面住宅替代，23 个轮廓沿用商业建筑专门模型，16 个地标独立建模。现有轮廓可能合并或拆分现实中的楼栋。覆盖数字按底图轮廓计，不代表现实建筑全部收录或实测。另补的住宅组团和影像估计大屋面不计入以上数字。

网页对普通建筑按距离显示屋檐、阳台、卷帘、栏杆、空调和植物等。模型分类、层数、门窗、临水景观和外墙均有估绘。2025 和 2026 档新增的街区外观不用于推断具体翻新年份。见[住宅建模记录](data/homes-notes.md)及[逐栋布置参数](data/dwellings.json)。

## 署名、复用与技术参考

本项目随附的 OSM、Overture 衍生地理数据库按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。公开使用时请保留来源、许可和改动说明，并按许可提供相应的衍生数据库或变更文件。上表列出的 CC BY 4.0 原始资料保留各自署名与许可。标准地图和参考影像遵循各自发布方的使用说明。

[GlobalBuildingAtlas](https://github.com/zhu-xlab/GlobalBuildingAtlas) 仅参与覆盖度、轮廓合并情况及位置偏差测试。最终模型未使用该数据集的轮廓或高度。[PKU-3D](https://github.com/sldyns/PKU-3D) 与 [OSM2World](https://osm2world.org/) 为校园交互和地图转三维方法的参考项目。

动作捕捉数据的来源声明与人物素材许可也收在 [THIRDPARTY.txt](THIRDPARTY.txt)。

网页使用 Three.js、earcut 和 fflate。构建过程使用 pngjs、esbuild 及 glTF Validator。依赖版本与原始许可文本见 [THIRDPARTY.txt](THIRDPARTY.txt)。
