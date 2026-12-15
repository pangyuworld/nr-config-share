"use strict";

// 游戏库为手工核对的静态目录。
window.NRData = (() => {
  // Status labels distinguish releases, community mods, media tests, and demos.
  const games = [
    {
      id: "wwm", cover: "wwm.jpg", name: "燕云十六声", aliases: ["Where Winds Meet", "WWM", "燕云", "yysls"],
      genre: "武侠动作", art: "river", focus: "竹林透光与烛火", dlss: "native", presets: ["国风写实"],
      desc: "在竹林朝阳处缓慢转动镜头，看叶片透光与暗面层次。入夜后再用烛光观察人物侧脸和布料。",
    },
    {
      id: "hogwarts", cover: "hogwarts.webp", name: "霍格沃茨之遗", aliases: ["Hogwarts Legacy", "哈利波特", "霍格沃兹", "HL"],
      genre: "角色扮演", art: "castle", focus: "彩窗光影与石墙", dlss: "native",
      desc: "从城堡走廊的彩窗旁走向背光的楼梯，比较墙面反光、校袍褶皱和室内暗部细节。",
    },
    {
      id: "cyberpunk", cover: "cyberpunk.webp",
      genre: "角色扮演", focus: "雨夜霓虹与反射", presets: ["自然写实", "鲜艳霓虹"],
      name: "赛博朋克 2077",
      aliases: ["Cyberpunk 2077", "赛博朋克", "CP2077", "夜之城"],
      desc: "从雨夜街灯到清晨的室内，观察霓虹灯的层次与阴影里的细节。",
      art: 0,
    },
    {
      id: "wukong", cover: "wukong.jpg",
      genre: "动作冒险", focus: "林间薄雾与毛发",
      name: "黑神话：悟空",
      aliases: ["Black Myth: Wukong", "黑神话", "黑猴", "悟空", "Wukong"],
      desc: "穿行于林间和古寺，在树影、青苔和远山薄雾之间寻找自然的明暗过渡。",
      art: 1,
    },
    {
      id: "forza", cover: "forza.jpg",
      genre: "竞速体育", focus: "车漆与隧道明暗",
      name: "极限竞速：地平线 5",
      aliases: ["Forza Horizon 5", "地平线5", "Forza", "FH5"],
      desc: "从开阔的海岸公路驶入隧道，对比车漆反光、天空色彩和暗部表现。",
      art: 2,
    },
    {
      id: "wuwa", cover: "wuwa.jpg", name: "鸣潮", aliases: ["Wuthering Waves", "WuWa", "mc"],
      genre: "角色扮演", art: "ocean", focus: "角色轮廓与远景", presets: ["日常探索", "静态拍照", "剧情 CG"],
      desc: "选择同一处海岸和相近天气，分别看站立特写与跑图时的发丝边缘。拍照和日常游玩可分开记录。",
    },
    {
      id: "nte", cover: "nte.jpg", name: "异环", aliases: ["Neverness to Everness", "NTE", "yihuan"],
      genre: "角色扮演", art: "neon", focus: "城市灯牌与肤色", dlss: "announced", presets: ["写实方案一", "写实方案二", "强烈光影"],
      desc: "选一处霓虹街口，比较招牌高光和人物肤色。转入阴影时再看轮廓有没有被背景吃掉。",
    },
    {
      id: "fh6", cover: "fh6.webp", name: "极限竞速：地平线 6", aliases: ["Forza Horizon 6", "地平线6", "FH6"],
      genre: "竞速体育", art: "fuji", focus: "山路逆光与车身", presets: ["自然写实", "明快鲜艳"],
      desc: "用同一段山路回放对比树荫下的漆面和夕阳倒影，移动镜头时留意护栏边缘是否稳定。",
    },
    {
      id: "nba2k27", cover: "nba2k27.webp", name: "NBA 2K27", aliases: ["美国职业篮球赛", "2K27", "NBA"],
      genre: "竞速体育", art: "arena", focus: "球场灯光与球衣", dlss: "native",
      desc: "先用比赛视角看木地板反射和球员轮廓，再切到近景回放，比较球衣纹理与场馆灯光下的肤色。",
    },
    {
      id: "war-thunder", cover: "war-thunder.jpg", name: "战争雷霆", aliases: ["War Thunder", "WT", "战雷"],
      genre: "模拟竞技", art: "sky", focus: "云层与金属反光", dlss: "native",
      desc: "选同一段飞行回放，在云层和地面交界处观察远处轮廓，再看光线掠过机身时的明暗过渡。",
    },
    {
      id: "portal-rtx", cover: "portal-rtx.jpg", name: "传送门 RTX 版", aliases: ["Portal with RTX", "Portal RTX", "传送门光追版"],
      genre: "动作冒险", art: "portal", focus: "发光面与间接光", dlss: "remix",
      desc: "固定在测试室的转角，观察发光面照亮白墙的范围，以及玻璃和地砖上反射的变化。",
    },
    {
      id: "hl2-rtx", cover: "hl2-rtx.jpg", name: "半衰期 2 RTX 试玩版", aliases: ["Half-Life 2 RTX Demo", "半条命 2", "HL2 RTX", "半衰期2"],
      genre: "动作冒险", art: "pines", focus: "雾气与室内阴影", dlss: "remix",
      desc: "在试玩版里选一处从户外进入室内的门廊，比较雾中的远景和角落细节，保留原始亮度作参照。",
    },
    {
      id: "witcher3", cover: "witcher3.webp", name: "巫师 3：狂猎", aliases: ["The Witcher 3 Wild Hunt", "巫师3", "猎魔人3", "W3"],
      genre: "角色扮演", art: "village", focus: "草地层次与夕阳", presets: ["写实质感"],
      desc: "在村落边缘固定黄昏存档，看近处草叶、屋顶茅草和远处树林能否保持清晰的层次。",
    },
    {
      id: "pbz", cover: "pbz.jpg", name: "影之刃零", aliases: ["Phantom Blade Zero", "影之刃0", "PBZ"],
      genre: "武侠动作", art: "ruins", focus: "暗部布料与雨幕", dlss: "announced", presets: ["写实质感"],
      desc: "重点对照深色服饰、雨幕和背光屋檐。连贯运动时再观察画面明暗是否稳定。",
    },
    {
      id: "silver-palace", cover: "silver-palace.jpg", name: "白银之城", aliases: ["Silver Palace", "白银城"],
      genre: "角色扮演", art: "manor", focus: "街灯与建筑纹理", presets: ["质感方案一", "质感方案二"],
      desc: "适合关注路灯照亮石板的范围，以及立面窗框、人物服饰在不同光源下的材质区别。",
    },
    {
      id: "fallendoll", cover: "fallendoll.png", coverLogo: true, name: "堕落玩偶", aliases: ["Fallen Doll", "Operation Lovecraft"],
      genre: "模拟竞技", art: "space", focus: "室内光源与金属", presets: ["写实质感"],
      desc: "可选固定的室内机位，比较墙面、玻璃与金属饰面的反射，留意局部高光过曝。",
    },
    {
      id: "ac-shadows", cover: "ac-shadows.webp", name: "刺客信条：影", aliases: ["Assassin's Creed Shadows", "Assassin’s Creed Shadows", "AC Shadows", "ACS"],
      genre: "动作冒险", art: "shrine", variant: "autumn", focus: "红叶与竹影", dlss: "announced",
      desc: "固定一天中的时间，沿竹林走向庭院，看叶片阴影和木质建筑的暖色过渡是否自然。",
    },
    {
      id: "requiem", cover: "requiem.webp", name: "生化危机：安魂曲", aliases: ["Resident Evil Requiem", "生化危机9", "生化9", "RE9"],
      genre: "动作冒险", art: "manor", variant: "cold", focus: "昏暗走廊与反光", dlss: "announced",
      desc: "留意弱光走廊里的墙面材质和反光，查看暗处是否还有细节，避免为了提亮而削弱氛围。",
    },
    {
      id: "starfield", cover: "starfield.jpg", name: "星空", aliases: ["Starfield", "星空之地"],
      genre: "角色扮演", art: "space", variant: "gold", focus: "舱内材质与星球地表", dlss: "announced",
      desc: "从驾驶舱切到星球表面，对比金属面板、仪表发光和地平线附近的色彩梯度。",
    },
    {
      id: "oblivion", cover: "oblivion.jpg", name: "上古卷轴 IV：湮灭重制版", aliases: ["The Elder Scrolls IV Oblivion Remastered", "上古卷轴4", "老滚4", "TES4", "遗忘之都"],
      genre: "角色扮演", art: "castle", variant: "gold", focus: "古城石材与林地", dlss: "announced",
      desc: "在城门外的林地观察石墙、树冠和草地，再走入室内检查火光下的色偏。",
    },
    {
      id: "justice", cover: "justice.jpg", name: "逆水寒", aliases: ["Justice", "NSH", "逆水寒端游"],
      genre: "武侠动作", art: "river", variant: "gold", focus: "水面倒影与绸缎", dlss: "announced",
      desc: "选水边灯市和人物近景，比较灯笼的倒影、发饰的高光和衣料细节。交流时注明所用客户端。",
    },
    {
      id: "naraka", cover: "naraka.jpg", name: "永劫无间", aliases: ["NARAKA BLADEPOINT", "NARAKA", "YJWJ"],
      genre: "武侠动作", art: "ruins", variant: "autumn", focus: "树影与动态轮廓", dlss: "announced",
      desc: "用同一段回放观察人物从树荫进入阳光时的轮廓，对比近景材质时也记录移动清晰度。",
    },
    {
      id: "sea-of-remnants", cover: "sea-of-remnants.jpg", name: "遗忘之海", aliases: ["Sea of Remnants", "SOR"],
      genre: "角色扮演", art: "ocean", variant: "gold", focus: "水波与落日反射", dlss: "announced",
      desc: "可重点关注落日照在波浪上的高光，以及迎光与背光两侧船帆的色彩差别。",
    },
    {
      id: "aion2", cover: "aion2.jpg", name: "永恒之塔 2", aliases: ["AION 2", "永恒之塔2"],
      genre: "角色扮演", art: "snow", focus: "天空层次与远景", dlss: "announced",
      desc: "适合在高处俯瞰山谷，比较云层边缘和远处建筑的清晰度，近景则观察衣料与头发。",
    },
    {
      id: "black-state", cover: "black-state.jpg", name: "黑色国度", aliases: ["Black State"],
      genre: "动作冒险", art: "neon", variant: "cold", focus: "冷光与镜面材质", dlss: "announced",
      desc: "可关注多光源室内的金属边缘和玻璃反射，检查暗部的纹理与亮处的细节能否兼顾。",
    },
    {
      id: "cinder-city", cover: "cinder-city.jpg", name: "CINDER CITY", aliases: ["灰烬之城", "Project LLL"],
      genre: "动作冒险", art: "urban", focus: "城市远景与尘雾", dlss: "announced",
      desc: "可以城市街道为参照，比较远处建筑受雾气影响的层次，以及透过玻璃看到的室内细节。",
    },
    {
      id: "delta-force", cover: "delta-force.jpg", name: "三角洲行动", aliases: ["Delta Force", "DF", "三角洲"],
      genre: "模拟竞技", art: "desert", focus: "强光与室内外过渡", dlss: "announced",
      desc: "可用相同的录制片段对比建筑内外的亮度变化、远景细节和移动时画面的稳定性。",
    },
    {
      id: "the-cube", cover: "the-cube.jpg", name: "原子之心：The CUBE", aliases: ["Atomic Heart The CUBE", "The Cube"],
      genre: "动作冒险", art: "portal", variant: "autumn", focus: "几何结构与高光", dlss: "announced",
      desc: "关注大块几何表面的反光、明暗分界与细小纹理。此条目对应 The CUBE，和《原子之心》本篇分开记录。",
    },
    {
      id: "alan-wake-2", cover: "alan-wake-2.jpg", name: "心灵杀手 2", aliases: ["Alan Wake 2", "AW2", "心灵杀手2", "心灵杀手 II"],
      genre: "动作冒险", art: "pines", variant: "cold", focus: "手电光束与林雾",
      desc: "在林间小路用同一束光照向湿润的树皮，比较雾中光束、叶面反射与暗部噪点。",
    },
    {
      id: "expedition-33", cover: "expedition-33.webp", name: "光与影：33 号远征队", aliases: ["Clair Obscur Expedition 33", "33号远征队", "远征队33", "E33"],
      genre: "角色扮演", art: "ruins", variant: "dream", focus: "花海与绘画质感",
      desc: "选择花海或剪影明显的场景，留意色彩变化是否保留了原有绘画质感与人物面部的细节。",
    },
    {
      id: "rdr2", cover: "rdr2.jpg", name: "荒野大镖客：救赎 2", aliases: ["Red Dead Redemption 2", "RDR2", "荒野大镖客2", "大表哥2"],
      genre: "动作冒险", art: "desert", variant: "gold", focus: "晨雾与草甸逆光",
      desc: "清晨沿草甸骑行，比较雾气在逆光下的层次，再靠近马匹观察毛发表面和皮具反光。",
    },
    {
      id: "control", cover: "control.jpg", name: "控制", aliases: ["Control", "Control Ultimate Edition", "控制终极版"],
      genre: "动作冒险", art: "urban", variant: "autumn", focus: "混凝土与玻璃隔断",
      desc: "选红光区域和办公室各一处机位，比较混凝土纹理、玻璃反射与局部饱和度。",
    },
    {
      id: "indy", cover: "indy.jpg", name: "夺宝奇兵：古老之圈", aliases: ["Indiana Jones and the Great Circle", "印第安纳琼斯", "夺宝奇兵"],
      genre: "动作冒险", art: "village", variant: "gold", focus: "日照石壁与遗迹",
      desc: "从阳光充足的石墙转向阴影中的遗迹，比较石块接缝、尘土和衣料是否依旧容易分辨。",
    },
    {
      id: "ghost", cover: "ghost.jpg", name: "对马岛之魂", aliases: ["Ghost of Tsushima Director's Cut", "对马战鬼", "GOT"],
      genre: "动作冒险", art: "shrine", variant: "dream", focus: "落叶与风吹草浪",
      desc: "穿过风中的芒草和飘落的枫叶，分别检查静态截图中的色彩和镜头移动时的边缘闪烁。",
    },
    {
      id: "death-stranding-2", cover: "death-stranding-2.webp", name: "死亡搁浅 2：冥滩之上", aliases: ["Death Stranding 2 On The Beach", "死亡搁浅2", "DS2"],
      genre: "动作冒险", art: "snow", variant: "gold", focus: "岩石与湿润地表",
      desc: "在开阔地带用远景看山脊和云层，近景看湿润地面、衣物和装备的反射层次。",
    },
    {
      id: "minecraft-java", cover: "minecraft-java.jpg", name: "我的世界 Java 版", aliases: ["Minecraft Java Edition", "MC Java", "RTX Remix for Minecraft"],
      genre: "沙盒建造", art: "blocks", focus: "方块材质与光源",
      desc: "固定世界与时间，从窗边走到室外。分享时注明 Java 版、所用光影或 RTX Remix 版本，方便复现。",
    },
    {
      id: "metro-2033-redux", cover: "metro-2033-redux.jpg", name: "地铁 2033 重制版", aliases: ["Metro 2033 Redux", "地铁2033", "地铁2033归来", "战栗深隧2033"],
      genre: "动作冒险", art: "urban", variant: "cold", focus: "站台灯光与人物面部", dlss: "reported",
      desc: "PC 次世代更新上线后，媒体实测发现游戏内有神经渲染选项。可在同一站台对比人物面部与灯光下的暗部细节。",
    },
    {
      id: "metro-last-light-redux", cover: "metro-last-light-redux.jpg", name: "地铁：最后的曙光 重制版", aliases: ["Metro Last Light Redux", "Metro: Last Light", "地铁最后的曙光", "最后的曙光归来", "战栗深隧最后曙光"],
      genre: "动作冒险", art: "ruins", variant: "cold", focus: "隧道暗部与人物光照", dlss: "reported",
      desc: "PC 次世代更新上线后，媒体实测发现游戏内有神经渲染选项。可固定同一段过场，对比人物受光与隧道的阴影层次。",
    },
    {
      id: "ea-sports-fc-26", cover: "ea-sports-fc-26.jpg", name: "EA SPORTS FC 26", aliases: ["EA FC 26", "FC26", "EA足球26", "FIFA26"],
      genre: "竞速体育", art: "arena", focus: "球员面部与球场光照", dlss: "demo",
      desc: "媒体将 NVIDIA GTC 2026 的 EA SPORTS FC 演示片段识别为本作。演示可用于对照球员近景与球场光照。",
    },
    {
      id: "fallout-4", cover: "fallout-4.jpg", name: "辐射 4", aliases: ["Fallout 4", "FO4", "Fallout 4 RTX", "辐射4 RTX"],
      genre: "角色扮演", art: "urban", focus: "动力装甲反光与衣料阴影", dlss: "demo",
      desc: "NVIDIA 展示了 Fallout 4 RTX 社区模组中的神经渲染效果，画面对比可关注头盔反光和衣料细节。模组目前处于早期体验阶段。",
    },
    {
      id: "fallout-new-vegas", cover: "fallout-new-vegas.jpg", name: "辐射：新维加斯", aliases: ["Fallout: New Vegas", "FNV", "New Vegas RTX", "辐射拉斯维加斯"],
      genre: "角色扮演", art: "desert", focus: "沙漠日照与霓虹灯", dlss: "remix",
      desc: "New Vegas RTX 社区模组已提供神经渲染选项，默认关闭。可固定同一机位观察沙漠日照或夜间霓虹灯。分享时注明模组版本。",
    },
    {
      id: "mirrors-edge", cover: "mirrors-edge.jpg", name: "镜之边缘", aliases: ["Mirror's Edge", "Mirror’s Edge", "Mirror's Edge RTX", "镜之边缘2008"],
      genre: "动作冒险", art: "urban", focus: "屋顶反光与接触阴影", dlss: "remix",
      desc: "NVIDIA 展示了基于 2008 年首作的 RTX Remix 社区模组，公开版本也包含神经渲染。可对比滑索附近的光照以及手套和衣物的阴影。",
    },
  ];

  const categories = ["风格码分享", "问题求助", "软件讨论", "经验教学", "综合交流"];
  // Suggestions are optional. All fields also accept a player's own model or build.
  const setupFields = [
    { key: "gpu", label: "显卡", hint: "如 RX 9070 XT", options: ["RX 9070 XT", "RX 7800 XT", "RTX 5070 Ti", "RTX 4070 SUPER", "RTX 4060"] },
    { key: "cpu", label: "处理器", hint: "如 Ryzen 7 7800X3D", options: ["Ryzen 7 9800X3D", "Ryzen 7 7800X3D", "Core i7-14700K", "Core i5-13600K"] },
    { key: "memory", label: "内存", hint: "如 32 GB", options: ["8 GB", "16 GB", "24 GB", "32 GB", "48 GB", "64 GB", "96 GB", "128 GB"] },
    { key: "resolution", label: "分辨率", hint: "如 2560 × 1440", options: ["1920 × 1080", "2560 × 1440", "3440 × 1440", "3840 × 2160"] },
    { key: "softwareVersion", label: "OptiScalerNR 版本", hint: "版本号或构建号" },
    { key: "gameVersion", label: "游戏版本", hint: "版本号或补丁编号" },
    { key: "driver", label: "显卡驱动版本", hint: "驱动程序版本号" },
    { key: "os", label: "操作系统", hint: "如 Windows 11", options: ["Windows 11", "Windows 10", "SteamOS", "Linux"] },
  ];

  return {
    preview: false, games, categories, setupFields,
    configs: [], guides: [], topics: [], comments: {}, links: [],
  };
})();
