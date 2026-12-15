"use strict";

// 游戏库为手工核对的静态目录。配置、帖子和评论为本地示例。
window.NRData = (() => {
  // Only explicit NVIDIA announcements receive a status. Presets are a separate index.
  const catalogueDate = "2026-12-15";
  const performanceTiers = ["原生", "质量", "平衡", "性能", "超级性能"];
  const gameSources = ["Steam", "XBOX", "Epic", "Manual"];
  // The first alias is also shown under the title on the game page.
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
      genre: "动作冒险", art: "portal", focus: "发光面与间接光", dlss: "remix", edition: "仅限 Portal with RTX",
      desc: "固定在测试室的转角，观察发光面照亮白墙的范围，以及玻璃和地砖上反射的变化。",
    },
    {
      id: "hl2-rtx", cover: "hl2-rtx.jpg", name: "半衰期 2 RTX 试玩版", aliases: ["Half-Life 2 RTX Demo", "半条命 2", "HL2 RTX", "半衰期2"],
      genre: "动作冒险", art: "pines", focus: "雾气与室内阴影", dlss: "remix", edition: "仅限 Half-Life 2 RTX Demo",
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
  ];

  const configs = [
    {
      id: "NR-2077",
      game: "cyberpunk",
      title: "夜景通透",
      tags: ["夜景", "写实", "霓虹"],
      desc: "压低霓虹招牌的刺眼亮斑，保留湿润路面上的倒影。",
      body: "这套调色适合傍晚和雨夜。亮部略微收敛，暗处留一点蓝紫色，让招牌上的文字、车灯和路面反光各自分明。\n\n**建议对比**\n\n站在有灯箱的街口，先看高亮文字的边缘，再看灯箱下方能否分出路面纹理。最后走进室内，确认暗处的物体仍然清楚。",
      code: "NR-DEMO-2077-NEON-NIGHT-02",
      version: "示例版 1.1",
      changes: [
        { version: "示例版 1.1", text: "收敛粉色招牌边缘的泛光，提亮背光小巷。" },
        { version: "示例版 1.0", text: "以雨夜街道为基准，保留路面倒影中的冷暖差异。" },
      ],
    },
    {
      id: "NR-0820",
      game: "wukong",
      title: "山林自然色",
      tags: ["自然", "写实", "山林"],
      desc: "保留石壁和树叶的纹理，让远山薄雾的过渡更柔和。",
      body: "适合林下散射光和清晨山雾。降低受光树叶的黄绿色饱和度，让近处的青苔和远处的山坡有更清楚的距离感。\n\n**建议对比**\n\n找一处能同时看见石阶、树枝和天空的位置。先看石阶是否还能分出凹凸，再慢慢转动视角，观察亮天空前的叶片边缘。",
      code: "NR-DEMO-0820-MISTY-FOREST-02",
      version: "示例版 1.1",
      changes: [
        { version: "示例版 1.1", text: "减轻树荫中的偏绿，保留石阶的灰色层次。" },
        { version: "示例版 1.0", text: "以林下日光为基准，柔化远景雾气。" },
      ],
    },
    {
      id: "NR-0505",
      game: "forza",
      title: "暖调光影",
      tags: ["暖色", "电影", "日落"],
      desc: "为晴天公路增添一层暖光，保留夕阳下的车漆反射。",
      body: "适合晴天下午到日落前的公路风景。高光偏金色，阴影保持中性，蓝天和车身反光仍有清楚的边界。\n\n**建议对比**\n\n选一辆浅色车，固定追尾视角。留意引擎盖或尾翼上的天空倒影，再驶入有树荫的路段，检查白色标线是否明显偏黄。",
      code: "NR-DEMO-0505-GOLDEN-ROAD-01",
      version: "示例版 1.0",
      changes: [
        { version: "示例版 1.0", text: "加入暖色高光，保留路面、标线与车身之间的明暗差。" },
      ],
    },
  ];

  const guides = [
    {
      id: "start",
      category: "新手入门",
      title: "第一次使用 OptiScalerNR",
      desc: "从准备工作到挑选配置，完成第一次同场景对比。",
      sections: [
        {
          title: "确认版本与备份",
          body: "先记下游戏名称、游戏版本、软件版本和常用分辨率。已有一套满意的设置时，先把原风格码保存到本地，并给当前参数截一张图。\n\n建议用「游戏名 + 日期 + 场景」命名备份，例如「夜之城 · 12 月 15 日 · 雨夜」。",
        },
        {
          title: "找到对应游戏",
          body: "在首页输入游戏名或简称。例如搜索 **CP2077** 可以找到《赛博朋克 2077》。进入游戏页后，先看「大神特调」，再看看玩家在同一场景下的分享。\n\n配置编号用来找回详情页。页面中以 **NR-DEMO** 开头的风格码只供体验复制流程，请勿导入游戏。",
        },
        {
          title: "选一个容易复现的场景",
          body: "优先选择能反复读取的存档或固定路线。让画面中同时出现亮处、阴影和细小纹理。\n\n- 亮处看招牌文字或云层。\n- 暗处看台阶、门框或车轮。\n- 移动时看远处电线和树枝。",
        },
        {
          title: "检查效果",
          body: "切换「原图」和「调色后」，先看整体色调，再看同一个细节。拿到真实配置后，按对应版本的说明导入，并在游戏中重复刚才的路线。\n\n如果某处太暗或偏色，记下地点和光照条件，带着这些信息到游戏页发帖提问。",
        },
      ],
    },
    {
      id: "import",
      category: "风格码使用",
      title: "导入、对比与还原",
      desc: "分清配置编号和风格码，保留原设置，方便随时回退。",
      sections: [
        {
          title: "留一份原配置",
          body: "保存当前使用的风格码和软件版本。如果有单独调整过的参数，顺手记下原值。确认备份能从本地重新打开，再开始尝试下一套设置。",
        },
        {
          title: "在电脑上找到同一套配置",
          body: "手机上打开配置详情，记下「电脑上用」里显示的短编号。在电脑端搜索完整编号，例如 **NR-2077**，核对游戏和配置名。\n\n短编号只用于搜索。示例风格码带有 **NR-DEMO** 前缀，仅用于本地展示。",
        },
        {
          title: "导入并对比",
          body: "使用真实风格码时，复制完整内容，避免带入标题、说明文字或代码块标记。按所使用软件版本的说明导入。\n\n固定分辨率、时间、天气和镜头位置。每次只变更一项，拍两张同机位截图，再沿同一路线移动一遍。",
        },
        {
          title: "还原并核对",
          body: "需要回退时，重新载入备份中的原风格码，恢复单独调整的参数。回到最初的位置，把画面与原始截图对照。若仍有差异，检查游戏内的亮度、显示模式和天气是否一致。",
        },
      ],
    },
    {
      id: "faq",
      category: "常见问题",
      title: "遇到画面异常怎么排查？",
      desc: "记录异常场景，逐项对比，整理一份其他玩家能复现的问题描述。",
      sections: [
        {
          title: "画面偏暗或颜色过浓",
          body: "先在同一存档、相同时间和相同显示模式下对照原设置。分别看看室内和室外，确认偏差出现在哪种光照条件下。\n\n如果只有某套配置出现异常，记录配置编号和版本，方便作者找到相同的设置。",
        },
        {
          title: "移动时边缘闪烁",
          body: "选取一段能看到细枝、电线或栏杆的路线。固定镜头停留几秒，再匀速转动视角。依次记录原配置、新配置的表现。\n\n若改动过多项锐化设置，先恢复原值，再逐项对比。单张静态截图不容易表现闪烁，发帖时可以补充移动方向和速度。",
        },
        {
          title: "复制后无法导入",
          body: "确认复制的是完整风格码，检查开头、结尾和换行。短编号用于检索，本站的示例码仅用于展示。对真实风格码，还要核对作者说明中的软件版本。",
        },
        {
          title: "向社区求助",
          body: "进入对应游戏页面，发帖时选择「问题求助」。展开「主机配置与软件版本」，填上显卡、分辨率和相关版本，方便其他玩家对照。\n\n正文可以按这个顺序写。\n\n1. 原配置和新配置的编号或名称。\n2. 出现问题的地点、时间和复现步骤。\n3. 预期效果、实际画面、已经尝试过的调整。",
        },
      ],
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
  const now = Date.now();
  const minutesAgo = (minutes) => now - minutes * 60_000;
  const topics = [
    {
      id: "101",
      title: "夜之城雨夜调色，保留霓虹灯的细节",
      category: "风格码分享", game: "cyberpunk", author: "夜航员", time: minutesAgo(8),
      setup: { gpu: "RX 9070 XT", cpu: "Ryzen 7 7800X3D", memory: "32 GB", resolution: "3840 × 2160",
        softwareVersion: "1.2.0-demo", gameVersion: "2.21", driver: "25.6.1", os: "Windows 11" },
      body: "```optiscalernr\nNR-DEMO-PLAYER-RAIN-101\n```\n\n雨夜最难处理的是招牌和路面的反光。之前一调亮小巷，红色灯箱的字就糊在一起了。这版把高光里的红色稍微收了一点，路上的倒影还是亮的。\n\n**我用来对比的两个位置**\n\n- 站在便利店门口，看看灯箱最小一行字还能不能读清。\n- 往后退到斑马线，把路灯、车尾灯和积水一起放进画面。\n\n如果大家有类似的室内场景，也想听听你们的感受。",
      tags: ["雨夜", "写实", "霓虹"], featured: true,
    },
    {
      id: "102",
      title: "树林里转动视角，树叶边缘闪烁怎么调？",
      category: "问题求助", game: "wukong", author: "青松", time: minutesAgo(26),
      setup: { gpu: "RTX 4070 SUPER", resolution: "2560 × 1440", softwareVersion: "1.2.0-demo" },
      body: "站在山门前看树梢，镜头停着时叶片很清楚，慢慢向右转时，亮天空前的树叶就多了一圈闪动的白边。\n\n我用的是 2560 × 1440 窗口，切回原配置后白边减轻了一些。游戏内和调色配置里都改过锐化，应该先从哪一项开始排查？",
      tags: ["锐化", "闪烁"],
    },
    {
      id: "103",
      title: "大家平时用什么场景对比两套风格码？",
      category: "软件讨论", game: "", author: "南风", time: minutesAgo(60),
      body: "我以前总挑最好看的机位截图，结果真正玩起来，转个弯进暗处就看不见路了。\n\n现在会在每个游戏里留一段大约半分钟的路线，先迎着太阳走，再进室内，最后回头看门外。大家有没有也会反复拿来测试的小场景？",
      tags: ["画面对比", "场景选择"],
    },
    {
      id: "104",
      title: "晴天公路用的暖色胶片风格码",
      category: "风格码分享", game: "forza", author: "小岚", time: minutesAgo(120),
      setup: { gpu: "RX 9070 XT", memory: "24 GB", resolution: "2560 × 1440", softwareVersion: "1.1.0-demo" },
      body: "```optiscalernr\nNR-DEMO-PLAYER-COAST-104\n```\n\n想做出傍晚沿海自驾的感觉，就给高光加了点暖色，把阴影里的橙色往回收。白色车身停在树下时也能看清。\n\n推荐在太阳快落山时找一段海岸公路，用追尾视角跑一圈。阴天的效果我还没试过。",
      tags: ["暖色", "胶片", "日落"],
    },
    {
      id: "105",
      title: "把两张效果截图拍到同一个机位的小办法",
      category: "经验教学", game: "", author: "墨白", time: minutesAgo(210),
      body: "我会找一个有窗框或路牌的地方，用它来对齐画面。\n\n1. 把窗框的左上角对准画面左上角，记住脚下的位置。\n2. 先拍原配置，保留一份完整截图。\n3. 只换风格码，等亮度稳定以后再拍第二张。\n4. 来回切换两张图。如果窗框跳动，说明机位偏了。\n\n拍户外时记得留意太阳方向，短短几分钟阴影位置也会变。",
      tags: ["截图", "画面对比"], featured: true,
    },
    {
      id: "106",
      title: "同一套调色，隧道出口为什么亮成一片？",
      category: "问题求助", game: "forza", author: "岛屿", time: minutesAgo(360),
      body: "在公路上看车身反光很舒服，可一出隧道，远处的山和天空就糊在一起。两次截图的拍摄时间差了几秒。\n\n**后续记录**\n\n改用同一段回放，在同一帧分别截图，远山都能看清。之前我拿刚出隧道的画面和已经驶出一段的画面做了对比。",
      tags: ["曝光", "回放"], solved: true,
    },
    {
      id: "107",
      title: "清晨山门，给薄雾留一点冷色",
      category: "风格码分享", game: "wukong", author: "远山", time: minutesAgo(540),
      body: "```optiscalernr\nNR-DEMO-PLAYER-DAWN-107\n```\n\n喜欢山门前一层一层的雾。试了几轮，发现自己更喜欢把近处石阶的灰色保留下来，只给远处的阴影加一点蓝。\n\n如果屏幕本来就偏冷，可以先看一眼浅色石壁，再决定要不要用这套。",
      tags: ["清晨", "冷色", "山雾"],
    },
    {
      id: "108",
      title: "你会给白天和夜晚单独留两套配置吗？",
      category: "综合交流", game: "cyberpunk", author: "星河", time: minutesAgo(920),
      body: "晚上在街头拍照时喜欢霓虹很浓的画面，白天开车到城外又觉得沙地太红了。我现在把两套配置分别存成「城区夜行」和「城外白天」。大家更喜欢一套通用，还是按场景切换？",
      tags: ["白天", "夜景"],
    },
    {
      id: "109",
      title: "记录调校过程时，我会一起保存这三样东西",
      category: "经验教学", game: "", author: "阿洛", time: minutesAgo(1600),
      body: "同名文件太多，隔几天就记不清当时改了什么。现在每套配置放一个文件夹。\n\n- 一份原始风格码和软件版本。\n- 两张同机位的对比截图。\n- 一句话说明这一版改动了什么，哪些场景还没测试。\n\n想回到旧效果时，先看截图就能找到对应版本。",
      tags: ["备份", "配置管理"],
    },
    {
      id: "110",
      title: "调色时你们更关注阴影还是高光？",
      category: "软件讨论", game: "", author: "林间", time: minutesAgo(2880),
      body: "以前我总是先调天空，等晚上玩游戏才发现暗处的台阶难分辨。最近换了个顺序，先确认阴影里能找到路，再看天空的层次。大家调整画面时会先看哪里？",
      tags: ["高光", "阴影"],
    },
  ];

  const comments = {
    "topic/101": [
      { id: "1001", author: "岛屿", time: minutesAgo(6), body: "路面的高光比上一版柔和，室内会偏暗吗？" },
      { id: "1002", author: "夜航员", time: minutesAgo(2), body: "便利店里还好，地下车库我还在调。你是在哪个位置觉得偏暗？" },
    ],
    "topic/102": [
      { id: "1003", author: "墨白", time: minutesAgo(14), body: "先记下两处锐化的原值，恢复其中一项，再沿同一段路线慢慢转动镜头。这样更容易看出哪个变化影响大。" },
    ],
    "topic/103": [
      { id: "1004", author: "阿洛", time: minutesAgo(45), body: "我习惯用逆光和暗部各一个固定场景，再加一次快速转身，专门看栏杆和细枝。" },
    ],
    "topic/105": [
      { id: "1005", author: "青松", time: minutesAgo(115), body: "窗框这个方法很好用，我之前一直对着会随风摆动的树枝找位置。" },
    ],
    "topic/106": [
      { id: "1006", author: "小岚", time: minutesAgo(320), body: "试试同一段回放暂停在出隧道的那一帧，再切换两套配置。" },
      { id: "1007", author: "岛屿", time: minutesAgo(200), body: "按这个方法试过了，差别确实小很多。已经把结果更新到正文，谢谢！" },
    ],
    "topic/108": [
      { id: "1008", author: "夜航员", time: minutesAgo(660), body: "我也是分开存的，还给两份文件各配了一张参照图。" },
    ],
    "topic/110": [
      { id: "1009", author: "南风", time: minutesAgo(11), body: "我先看路面的细节。只要进暗处还能认清转弯的标线，天空稍微亮一点也能接受。" },
    ],
    "config/NR-2077": [
      { id: "1010", author: "星河", time: minutesAgo(95), body: "想了解白天场景的搭配，特别是城外阳光很强的地方。" },
    ],
    "guide/start": [
      { id: "1011", author: "小岚", time: minutesAgo(225), body: "给原配置留一张带日期的截图很实用，试过几套之后还找得回第一版。" },
    ],
  };

  const links = [
    { group: "实用指南", title: "新手入门", desc: "第一次挑选配置前的准备工作", route: "guide/start" },
    { group: "实用指南", title: "风格码使用手册", desc: "从手机查找到电脑使用，再到恢复原设置", route: "guide/import" },
    { group: "实用指南", title: "画面问题自查", desc: "按场景检查偏色、闪烁和导入问题", route: "guide/faq" },
    { group: "玩家经验", title: "游戏摄影笔记", desc: "墨白分享的同机位截图方法", route: "topic/105" },
    { group: "玩家经验", title: "配置整理清单", desc: "阿洛的调色记录和备份习惯", route: "topic/109" },
    { group: "合作社区", title: "游戏摄影交流", desc: "合作入口暂未开放", route: "" },
  ];

  return { games, configs, guides, topics, comments, categories, links, setupFields,
    catalogueDate, performanceTiers, gameSources };
})();
