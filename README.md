# 雾松关 / Mistpine Defense

在线试玩：[https://liyue-aigc.github.io/mistpine-defense/](https://liyue-aigc.github.io/mistpine-defense/)

原创东方奇幻横版路线塔防网页游戏的首关可玩竖切，使用 Phaser 4.2.1、TypeScript 与 Vite。当前已接入精修手绘地图、六类敌人、四类防御塔，以及英雄、士兵和地面敌人的原生八帧交替步态；声音包含程序化原创背景音乐/战斗音效和 Edge TTS 中文军令。

地图采用 1280×720 固定逻辑分辨率，当前只适配桌面浏览器，并在 16:9、16:10 和超宽窗口中保持 16:9 等比居中。松林、岩层、苔藓与湿土地表使用压缩底图，道路车辙、碎石、河面水纹和桥板细节在加载时一次性绘制；角色直接复用原始图集的完整八帧步行动画，避免拆分身体造成脚底漂移，也避免逐帧创建对象或运行时裁切。

运行时每个角色只保留一个原生图集精灵和一个接地阴影，向右移动通过整层容器镜像；走路帧按移动距离推进，并对每帧脚底做像素级接地注册，旧版分腿透明部件不再进入渲染树。桌面端 150 个敌人压力场景在无后台战斗页竞争时以约 36 FPS 通过复核，正常波次远低于此数量。

## UI 设计方向

- 战场优先：战斗中只保留左上三枚资源牌、右上图标控制、左下四枚技能徽章和右下军令，不放常驻标题卡或底部长托盘。
- 信息分级：守备、军资、波次为一级信息；运行诊断不进入正式 HUD；建造与升级仅在选中对象时出现。
- 统一材质：亮旧纸、雪松木、青玉和黄铜构成主体，朱砂只用于军令和高风险动作；所有面板改用切角、不对称角标和双层描边，不依赖网页式圆角卡片。
- 图像优先：建造菜单直接展示塔的动画图集缩略图；技能以大徽记配短标签呈现，文字只承担状态和数值。
- 字体一致：标题使用本地裁剪的展示字体，数值与正文使用本地裁剪的可变黑体；两份 WOFF2 合计约 205 KB，并在 Phaser 启动前完成加载。
- 世界校验：角色与建筑按脚底 Y 坐标共用同一深度排序；原图默认朝左，向右移动或攻击时镜像完整美术容器，绝不单独翻转裁切块；炮塔/箭塔用素材坐标标定炮口与弩头，建筑底座按每个等级的透明边界落到同一土台接触线；敌群使用道路法线偏移，近战单位增加轻量分离。
- 参考重点：借鉴路线塔防的边角 HUD 与按需菜单组织，但不复制《Kingdom Rush》的图形、角色或界面皮肤。

设计研究参考：[Ironhide 的 Kingdom Rush 官方页面](https://www.ironhidegames.com/Games/kingdom-rush)、[Kingdom Rush Alliance 官方页面](https://www.ironhidegames.com/Games/kingdom-rush-alliance)、[Bloons TD 6 实机截图](https://steamdb.info/app/960090/screenshots/)、[Thronefall 实机截图](https://steamdb.info/app/2239150/screenshots/)、[游戏 UI 信息层级分析](https://www.gamedeveloper.com/design/-ux-design-balancing-information-and-its-expressiveness---analysis-of-ui-information-presentation-of-games)、[Apple 可访问性设计指南](https://developer.apple.com/design/human-interface-guidelines/accessibility)。

## 本地运行

```bash
npm install
npm run dev
```

验证：

```bash
npm test
npm run build
npm run test:e2e
```

`npm run assets:gait` 仍可重新生成旧版透明部件图集（用于素材审计与回归，不参与运行时合成）。端到端测试会自行启动临时 Vite 服务，覆盖桌面战斗、原生八帧步态、向右整层镜像、炮口/弩头发射点、建筑接地、16:10/超宽桌面适配、场景重开、四类塔、英雄/军令和 150 敌人压力场景。

## 操作

- 点击青玉建造台：建造或管理防御塔
- 点击英雄后再点击地图：移动英雄
- 符雷、援军：选择军令后点击地图施放
- 朱砂军令：提前开始下一波并获得额外金币
- 右上音符：开关背景音乐、战斗音效与军令语音
- `Esc`：暂停；`1` / `2`：切换游戏速度
