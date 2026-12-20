package expression

type seedUserSpec struct {
	key          string
	matchEmail   string // 优先匹配现有账号以保留本地登录会话与原密码
	fallbackMail string
	name         string
	gender       string
	locationCode string
	bio          string
	bioMarkdown  bool
}

type seedGraphSpec struct {
	key                 string
	preferExistingTitle string // 若需保留历史图 UUID 可填旧标题，留空则按 key 生成稳定 UUID
	ownerKey            string
	title               string
	description         string
	descriptionMarkdown bool
	expressionPrompt    string
	avatarDemoFile      string
	coverDemoFile       string
	hoursAgo            int
}

type seedActionSpec struct {
	key           string
	authorKey     string
	title         string
	markdown      string
	demoImageFile string
	demoImageAlt  string
	hoursAgo      int
}

func idealSeedUsers() []seedUserSpec {
	return []seedUserSpec{
		{
			key:          "qiao",
			matchEmail:   "qiao@example.com",
			fallbackMail: "qiao@example.com",
			name:         "乔",
			gender:       "male",
			locationCode: "310104", // 上海徐汇
			bio:          "## 先上手实测，再聊机制\n\nSwitch 掌机与 TV 双修玩家，《奥德赛》999 月全收集党，平时爱拆解动作手感、拿月路线和多人聚会体验。\n\n- 主坑：马里奥奥德赛、斯普拉遁 3、马车 8\n- 习惯：记录实测按键顺序、耗时与失误次数\n- 引用：保留操作门槛与适用前提，不盲吹速通",
			bioMarkdown:  true,
		},
		{
			key:          "miao",
			matchEmail:   "2414786389@qq.com",
			fallbackMail: "miao@example.com",
			name:         "喵酱不熬夜",
			gender:       "male",
			locationCode: "350206", // 福建厦门湖里
			bio:          "**先有实玩，再有观点。**\n\n海拉鲁两作 450+ 小时深度玩家，着迷任天堂的箱庭与开放世界视觉引导，喜欢把零散游玩复盘整理成可被引用的节点。\n\n- 方向：塞尔达探索动线、奥德赛箱庭设计\n- 原则：每条结论尽量交代游玩阶段与操作边界",
			bioMarkdown:  true,
		},
		{
			key:          "shenyan",
			matchEmail:   "shenyan@example.com",
			fallbackMail: "shenyan@example.com",
			name:         "沈砚",
			gender:       "male",
			locationCode: "310106", // 上海静安
			bio:          "《斯普拉遁 3》X 段与鲑鱼跑传说常客，习惯用实测帧数、陀螺仪灵敏度档位和录屏复盘拆解对战节奏。",
			bioMarkdown:  false,
		},
		{
			key:          "linjian",
			matchEmail:   "linjian@example.com",
			fallbackMail: "linjian@example.com",
			name:         "林间",
			gender:       "female",
			locationCode: "330106", // 浙江杭州西湖
			bio:          "《火焰纹章：风花雪月》四线超难通关玩家，沉迷战棋配队、职业转职保底算法与无凹点稳定打法。",
			bioMarkdown:  false,
		},
		{
			key:          "ache",
			matchEmail:   "ache@example.com",
			fallbackMail: "ache@example.com",
			name:         "阿澈",
			gender:       "male",
			locationCode: "110108", // 北京海淀
			bio:          "《马里奥赛车 8 豪华版》200cc 全三星与计时赛爱好者，常做配车属性对比、刹车漂移点位与鲑鱼跑打工复盘。",
			bioMarkdown:  false,
		},
		{
			key:          "bailu",
			matchEmail:   "bailu@example.com",
			fallbackMail: "bailu@example.com",
			name:         "白露",
			gender:       "female",
			locationCode: "440305", // 广东深圳南山
			bio:          "## 轻度手残党的通关笔记\n\n不追世界纪录，专注记录普通玩家在动作游戏、超难战棋与线上马车里最稳、最不劝退的过关方案。",
			bioMarkdown:  true,
		},
		{
			key:          "zhouhe",
			matchEmail:   "zhouhe@example.com",
			fallbackMail: "zhouhe@example.com",
			name:         "周禾",
			gender:       "male",
			locationCode: "320106", // 江苏南京鼓楼
			bio:          "银河城与动作关卡拆解控，《密特罗德：生存恐惧》恐惧难度通关，擅长分析 Boss 前摇与地图动线设计。",
			bioMarkdown:  false,
		},
		{
			key:          "luwei",
			matchEmail:   "luwei@example.com",
			fallbackMail: "luwei@example.com",
			name:         "陆微",
			gender:       "female",
			locationCode: "320508", // 江苏苏州姑苏
			bio:          "专找“版本答案”失效边界的理性玩家，喜欢用新手号和普通房间实测验证那些只适合高端局的流行攻略。",
			bioMarkdown:  false,
		},
		{
			key:          "chenyu",
			matchEmail:   "chenyu@example.com",
			fallbackMail: "chenyu@example.com",
			name:         "陈屿",
			gender:       "male",
			locationCode: "440106", // 广东广州天河
			bio:          "箱庭探索与 Boss 无伤挑战记录者，活跃于《奥德赛》《生存恐惧》与《斯普拉遁 3》打工车队。",
			bioMarkdown:  false,
		},
		{
			key:          "zhixia",
			matchEmail:   "zhixia@example.com",
			fallbackMail: "zhixia@example.com",
			name:         "许知夏",
			gender:       "female",
			locationCode: "420106", // 湖北武汉武昌
			bio:          "资源管理与 RPG 配装爱好者，专门治好各种“好装备舍不得用留到通关”的仓鼠病。",
			bioMarkdown:  false,
		},
		{
			key:          "gubei",
			matchEmail:   "gubei@example.com",
			fallbackMail: "gubei@example.com",
			name:         "顾北",
			gender:       "male",
			locationCode: "610113", // 陕西西安雁塔
			bio:          "地图全探索党与 200cc 赛道狂魔，在海拉鲁地底、ZDR 星球和彩虹之路上留下了大量踩坑与逃生记录。",
			bioMarkdown:  false,
		},
		{
			key:          "xiaoman",
			matchEmail:   "xiaoman@example.com",
			fallbackMail: "xiaoman@example.com",
			name:         "小满",
			gender:       "female",
			locationCode: "510104", // 四川成都锦江
			bio:          "任天堂第一方氛围与巧思收集者，喜欢观察附身玩法、涂地协作和跳关彩蛋背后的设计幽默感。",
			bioMarkdown:  false,
		},
	}
}

func idealSeedGraphs() []seedGraphSpec {
	return []seedGraphSpec{
		{
			key:                 "g_odyssey",
			ownerKey:            "qiao",
			title:               "《超级马里奥：奥德赛》探索与操作",
			description:         "## 把奥德赛的操作手感与箱庭巧思聊透\n\n围绕 **跳帽派生练习、各王国拿月动线、无文字箱庭引导与附身机制** 展开实玩复盘与互相引用。\n\n### 这张图重点讨论\n\n- 哪些跳帽连招主线必学，哪些只属于速通炫技\n- 沙之国、都市国、森之国的探索节奏与视觉引导\n- 普通玩家与全收集党各自的防劝退边界",
			descriptionMarkdown: true,
			expressionPrompt:    "围绕真实游玩与实测录像展开：1）写清王国/关卡名称、按键派生或耗时对比；2）引用他人经验时明确区分主线开荒、999 月全收集还是速通边界；3）结论简洁可照着练。",
			coverDemoFile:       "demo-gaming.jpg",
			hoursAgo:            240,
		},
		{
			key:                 "g_zelda",
			ownerKey:            "miao",
			title:               "《塞尔达传说：旷野与王国》机制复盘",
			description:         "## 从海拉鲁探索动线到左纳乌物理化学\n\n汇总《旷野之息》与《王国之泪》中的 **精力心心规划、极简载具取舍、弓箭陀螺仪与神庙解法**，用实玩记录检验各类“必学逃课”的真实体验边界。",
			descriptionMarkdown: true,
			expressionPrompt:    "基于真实海拉鲁游玩阶段（开荒/中期/全神庙）：写明具体道具、精力或矿石成本，避免把后期满装体验硬套给前期开荒玩家。",
			hoursAgo:            234,
		},
		{
			key:                 "g_splatoon",
			ownerKey:            "shenyan",
			title:               "《斯普拉遁 3》对战武器与鲑鱼跑",
			description:         "## 告别纯靠体感玄学，用对局复盘练枪与打工\n\n聚焦 **陀螺仪灵敏度校准、涂地与真格站位、鲑鱼跑传说段位引怪与清海边分工**，把每把翻车或连胜拆解成可复用的配合动作。",
			descriptionMarkdown: true,
			expressionPrompt:    "写清模式（涂地/真格/鲑鱼跑）、武器与段位背景，提供真实胜率、通关波次或录屏复盘细节，指出单排与组排的适用差异。",
			hoursAgo:            228,
		},
		{
			key:                 "g_mk8",
			ownerKey:            "ache",
			title:               "《马里奥赛车 8 豪华版》配车与跑法",
			description:         "## 从 200cc 不掉崖到多人聚会玩得尽兴\n\n记录 **迷你涡轮与极速配车实测、200cc 刹车漂移点位、道具控位策略与同屏聚会设置**，拒绝盲抄计时赛配车表。",
			descriptionMarkdown: true,
			expressionPrompt:    "注明排量（150cc/200cc）、场景（计时赛/线上混战/线下聚会）与具体车手零件搭配，附带单圈成绩或掉崖次数对比。",
			coverDemoFile:       "demo-board-games.jpg",
			hoursAgo:            222,
		},
		{
			key:                 "g_fe",
			ownerKey:            "linjian",
			title:               "《火焰纹章：风花雪月》超难配队与战术",
			description:         "## 不靠SL凹点，稳健打通超难每一章\n\n面向《风花雪月》无继承超难难度，拆解 **前五章经验分配、中级职特技路线、骑士团计策控场与保底面板机制**。",
			descriptionMarkdown: true,
			expressionPrompt:    "须标明是否无继承超难与对应章节，给出具体职业、特技或骑士团配置，避免依赖极低概率必杀或反复凹点的打法。",
			hoursAgo:            216,
		},
		{
			key:                 "g_metroid",
			ownerKey:            "zhouhe",
			title:               "《密特罗德：生存恐惧》与银河城节奏",
			description:         "## 拆解近十年手感最凌厉的 2D 任天堂动作关卡\n\n聚焦 **无文字单向地图引导、E.M.M.I. 巡逻区逃生、Boss 闪光反击节奏与二周目序列破坏**，聊聊高难度为什么依然让人停不下来。",
			descriptionMarkdown: true,
			expressionPrompt:    "结合具体区域、Boss 名称或能力节点，描述观察到的视觉线索、失败轮次与稳定破局动作。",
			hoursAgo:            210,
		},
	}
}

func idealSeedActions() []seedActionSpec {
	return []seedActionSpec{
		// ── 乔（5 条，含跨图复用的 Pro 手柄手感实测） ──
		{
			key:       "a_qiao_cap_dive",
			authorKey: "qiao",
			title:     "奥德赛都市国广场 30 次跳帽飞扑成功率实测",
			markdown:  "在都市国屋顶空地用同一组起跳距离实测两种派生：\n- **直接学速通「甩帽→空停→飞扑→踩帽→二次飞扑」**：30 次仅成功 9 次，经常按早把帽子收回来；\n- **拆成先练「跳起掷帽按住 Y→ZL+Y 飞扑踩帽」两段核心**：练 15 分钟后 30 次成功 27 次，已能覆盖 95% 的跨平台拿月需求。",
			hoursAgo:  232,
		},
		{
			key:       "a_qiao_pro_pad",
			authorKey: "qiao",
			title:     "Joy-Con 掌机 vs Pro 手柄连招与聚会实测",
			markdown:  "连续两晚用两种手柄分别实测奥德赛高台连跳与马车 8 双人同屏：\n- Pro 手柄大摇杆微调落点更稳，奥德赛飞扑踩帽失误率降了一半；\n- 线下客厅带新手玩马车 8 时，给朋友单持 Joy-Con 打开「智能驾驶 + 轻量高加速车」，三场就能跑进前三，没人垫底掉崖。",
			hoursAgo:  170,
		},
		{
			key:       "a_qiao_darkside",
			authorKey: "qiao",
			title:     "奥德赛主线 14 王国与月亮背面路线复盘",
			markdown:  "开新档从头跑到通关再打月亮背面：\n- 主线阶段 90% 的力量之月靠观察高点 + 合理附身即可稳拿，强行炫技跳帽反而摔死 6 次浪费时间；\n- 真正大幅拉低难度的跳帽飞扑主要集中在沙之国无帽挑战与月亮背面长跨度平台。",
			hoursAgo:  166,
		},
		{
			key:       "a_qiao_salmon_role",
			authorKey: "qiao",
			title:     "鲑鱼跑传说 200 分 12 局分工与涂墙记录",
			markdown:  "记录周末野排 12 局传说段位胜负：\n- 开局 15 秒先给篮筐四周高墙刷墨的 7 局全部过关，被小鲑鱼包围时能秒游上墙脱身；\n- 拿到轻武器（如新叶/短手枪）主动去清海边高塔、让重火力队友在中场接铁板，3 波总蛋数平均从 78 枚涨到 104 枚。",
			hoursAgo:  134,
		},

		// ── 喵酱不熬夜（4 条，含跨图复用的地标引导笔记） ──
		{
			key:       "a_miao_landmark",
			authorKey: "miao",
			title:     "海拉鲁与都市国「无文字视线引导」对照笔记",
			markdown:  "对比《旷野之息》初始台地与《奥德赛》都市国前 20 分钟：\n- 两款游戏都没弹整屏教学，而是用「高耸三角地标 / 亮黄色电线 + 跳跃音效」把视线自然牵引到下一处互动点；\n- 只要跟着最高点或发光路径走，不用打开攻略也能在 10 分钟内自然掌握核心移动能力。",
			hoursAgo:  228,
		},
		{
			key:       "a_miao_stamina",
			authorKey: "miao",
			title:     "旷野之息新档先换 2 格精力 vs 先换 2 颗心对照",
			markdown:  "开两个档各玩前 6 小时实测：\n- **先换心之容器**：前期遇到高坡和河岸频频体力见底摔落，被迫绕远路，6 小时开出 3 座塔与 11 座神庙；\n- **先换 2 格精力（配烤苹果保血）**：滑翔与攀爬容错暴涨，同时间开出 5 座塔与 19 座神庙。",
			hoursAgo:  227,
		},
		{
			key:       "a_miao_depths_sync",
			authorKey: "miao",
			title:     "王国之泪地面神庙与地底树根对照开图实录",
			markdown:  "测试「地面徒步开神庙 + 地底用马克二号直飞对应坐标」的混合流程：\n- 先在地面按三角地标开了 16 座神庙，再下地底按地图上下对称位置标点直飞树根；\n- 仅用 42 分钟点亮 14 棵破魔之根，既没漏掉地面解谜乐趣，也没在地底漆黑地形里迷路撞墙。",
			hoursAgo:  122,
		},

		// ── 沈砚（4 条，含跨图复用的陀螺仪校准实测） ──
		{
			key:       "a_shenyan_gyro",
			authorKey: "shenyan",
			title:     "陀螺仪 +1.5 / +2.5 / +5 档位实测对照",
			markdown:  "分别在《斯普拉遁 3》试射场和《王国之泪》打白银人马实测三档灵敏度：\n- 照抄职业选手 +5 档位时，手腕轻微抖动就会拉偏准星，斯普拉遁中距击杀率反而掉到 42%；\n- 调回 +2.0 档位、右摇杆负责大转向 + 手腕陀螺仪只做最后 15 度微调，斯普拉遁跟枪命中升至 68%，塞尔达弓箭爆头人马 10 箭中 8 箭。",
			hoursAgo:  222,
		},
		{
			key:       "a_shenyan_safe_room",
			authorKey: "shenyan",
			title:     "奥德赛与塞尔达新手关卡「安全实验田」拆解",
			markdown:  "复盘两款游戏前 30 分钟的失败成本：\n- 奥德赛帽之国与都市国广场每次新附身对象旁边，都摆着零惩罚的练习台阶；\n- 塞尔达每座神庙第一间房只放单一机制，第二间房才叠加组合，让玩家先建立直觉再迎战。",
			hoursAgo:  126,
		},

		// ── 陈屿（3 条） ──
		{
			key:       "a_chenyu_sand_route",
			authorKey: "chenyu",
			title:     "沙之国倒金字塔周边 8 分钟 12 月开荒计时",
			markdown:  "从阿炽尼亚镇传送点出发，顺着「屋顶音符 → 望远镜看飞鸟 → 塔楼附身莫埃 → 倒金字塔外圈传送管」顺时针绕一圈：\n- 全程零高级跳帽、零回头路，实测 **7 分 52 秒** 稳收 12 颗力量之月，顺手激活 3 个关键传送旗。",
			hoursAgo:  215,
		},
		{
			key:       "a_chenyu_shore_wipe",
			authorKey: "chenyu",
			title:     "鲑鱼跑 18 局团灭回放统计：海边双塔失控实录",
			markdown:  "回放近两周 18 局传说段位失败录像：\n- 其中 11 局输在“全队死守篮筐、没人管海边同时刷出的两座高塔和垫肩飞鱼”，不到 25 秒全员被激光+导弹逼到无处落脚；\n- 改用开局留一发大招专拆海边双塔后，同波次生还率从 38% 升到 81%。",
			hoursAgo:  160,
		},
		{
			key:       "a_chenyu_kraid_parry",
			authorKey: "chenyu",
			title:     "生存恐惧克雷德与乌鸦喙「纯观察两轮」通关记录",
			markdown:  "打乌鸦喙前 5 把一直急着边跳边射，不到一阶段就残血；第 6、7 把强制自己一枪不开，只盯白光闪点和冲击波落点跑位。\n- 摸清反击窗口后，第 8 把全程几乎没挨打直接推入终结演出。",
			hoursAgo:  178,
		},

		// ── 陆微（3 条，含跨图复用的热门攻略失效边界抽样） ──
		{
			key:       "a_luwei_anti_meta",
			authorKey: "luwei",
			title:     "热门高阶攻略在普通玩家手里的踩坑抽样",
			markdown:  "分别拿《奥德赛》速通远距跳帽教程与《风花雪月》刷成长率凹点攻略做实测：\n- 奥德赛普通玩家练 1 小时甩帽二段跳掉崖 24 次，其实旁边附身怪物 5 秒就过去了；\n- 风花雪月前 10 关花 2 小时 SL 凹速度点，结果 10 级转盗贼直接按职业最低面板补正到 11 速，前面白凹一半。",
			hoursAgo:  186,
		},
		{
			key:       "a_luwei_mk8_lobby",
			authorKey: "luwei",
			title:     "马车 8 线上 8000 分混战房 20 局配车胜率对比",
			markdown:  "在 150cc 线上多人房连续测试两套配车各 10 局：\n- 计时赛纯高极速车一旦在中段吃红龟壳，起步慢导致连续挨撞，平均名次 6.4；\n- 换成高加速、高操控车身后，吃道具后 1.2 秒就能回速，平均名次稳在 3.2。",
			hoursAgo:  164,
		},

		// ── 周禾（3 条，含跨图复用的 Boss 读招节奏记录） ──
		{
			key:       "a_zhouhe_mk2",
			authorKey: "zhouhe",
			title:     "王国之泪「双风扇+操纵杆」马克二号 5 轮装配实测",
			markdown:  "对比四轮战车、热气球与极简双风扇飞车：\n- 双风扇以 45 度角前后粘在操纵杆两端，蓝图复原仅耗 **9 块左纳乌矿石**，电量续航长出近一倍；\n- 组装只要对准中轴微调一次，空岛跨越与地底爬坡基本通吃。",
			hoursAgo:  212,
		},
		{
			key:       "a_zhouhe_dread_map",
			authorKey: "zhouhe",
			title:     "生存恐惧阿尔塔利亚到卡塔里斯零文字动线记录",
			markdown:  "全程关闭小地图图标提示重玩前两小时：\n- 每次拿到新能力（蜘蛛磁铁/幻影斗篷），出口总会被单向门或塌陷通道自然锁向唯一能用新能力破开的墙壁；\n- 根本不需要任务箭头，迷路感极低却保留了“靠自己发现路”的爽感。",
			hoursAgo:  208,
		},
		{
			key:       "a_zhouhe_telegraph",
			authorKey: "zhouhe",
			title:     "高难 Boss 读招节奏迁移到斯普拉遁抢塔复盘",
			markdown:  "在《生存恐惧》练熟“先看敌方抬手发光再交位移”后，把这套观察习惯搬进《斯普拉遁 3》真格抢塔 15 局：\n- 塔上不再盲目硬刚，而是盯紧对面大招充能亮光提前下塔拉开，单局死亡数从 8.2 次降到 3.9 次。",
			hoursAgo:  86,
		},

		// ── 阿澈（3 条） ──
		{
			key:       "a_ache_mk8_mt",
			authorKey: "ache",
			title:     "马车 8 马里奥赛道 150cc 极速车 vs 迷你涡轮车计时对照",
			markdown:  "同一套走线各跑 5 圈计时赛：\n- 堆满面板最高速的酷霸王重车单圈最佳 **1:51.6**，多个发卡弯出紫火偏慢；\n- 换成高迷你涡轮配车（耀西+熊车+滚轮）后，紫火充能快了一拍，单圈直接跑到 **1:49.8**，快出整整 1.8 秒。",
			hoursAgo:  218,
		},
		{
			key:       "a_ache_salmon_lure",
			authorKey: "ache",
			title:     "鲑鱼跑引怪回篮 vs 海边追杀 10 局搬蛋数据",
			markdown:  "对比野排两种打法各 10 局：\n- 见怪就冲海边击杀时，半数金蛋散落在水边运不回去，第 2 波经常差 3 颗蛋超时；\n- 刻意放铁板、鼹鼠、蛇鱼游到篮筐 3 秒距离内再秒杀，单波轻松超额 8~12 枚金蛋。",
			hoursAgo:  196,
		},
		{
			key:       "a_ache_mk8_dual",
			authorKey: "ache",
			title:     "马车 8 计时冲分与线上混战双套配车切换测试",
			markdown:  "结合计时赛与 200cc 线上房 30 局实测：\n- 单人刷榜坚持迷你涡轮顶配；\n- 进入道具密集的 12 人混战房后换用稍高加速配比并配合入弯点刹，前四率稳定在 73%。",
			hoursAgo:  138,
		},

		// ── 林间（3 条） ──
		{
			key:       "a_linjian_fe_ch5",
			authorKey: "linjian",
			title:     "风花雪月青狮无继承超难前五章经验分配复盘",
			markdown:  "对比两种开荒习惯打第 5 章「戈迪耶家督之乱」：\n- 10 名学员平均分经验时，全员卡在 7~8 级，被增援盗贼两刀秒杀；\n- 把 70% 经验集中给主角、帝弥托利、菲力克斯和希尔凡升到 10 级转中级职后，正面稳稳扛住两轮增援零阵亡。",
			hoursAgo:  212,
		},
		{
			key:       "a_linjian_shrine_creative",
			authorKey: "linjian",
			title:     "王国之泪 12 座神庙「标准解 vs 火箭盾/倒转乾坤解」对照",
			markdown:  "故意不用标准解重打 12 座机械神庙：\n- 有 9 座可以用火箭盾起飞或倒转乾坤做电梯完成，而且触发终点动画毫无卡死；\n- 任天堂并不是忘了堵漏洞，而是把统一物理规则当成了真正的解谜底座。",
			hoursAgo:  92,
		},
		{
			key:       "a_linjian_fe_hit",
			authorKey: "linjian",
			title:     "风花雪月超难终盘「高命中+再移动」无 SL 通关实录",
			markdown:  "青狮超难最后三章全程禁止天刻悔棋赌暴击：\n- 全队优先挂「命中+20」、骑士团辅助与曲射补刀，保证每次出手命中率 95%+，配合飞兵再移动退回危险区外，零凹点一遍过关。",
			hoursAgo:  95,
		},

		// ── 白露（3 条） ──
		{
			key:       "a_bailu_odyssey_chill",
			authorKey: "bailu",
			title:     "手残党通关奥德赛暗月：关体感+基础飞扑实测",
			markdown:  "作为平时不玩硬核动作的玩家，一开始照网上视频甩 Joy-Con 体感反而老误触发旋转。\n- 改回 Pro 手柄老老实实练熟基础三段跳 + 一次飞扑踩帽，暗月关虽然死了 9 次但全程节奏清晰，35 分钟稳稳通关。",
			hoursAgo:  116,
		},
		{
			key:       "a_bailu_mk8_p2",
			authorKey: "bailu",
			title:     "马车 8 线上 15 局「领跑吃蓝龟 vs 第 2 名控位」对比",
			markdown:  "统计 15 局 150cc 线上赛最后半圈走势：\n- 整圈领跑第 1 名有 8 局在终点前吃蓝龟跌出前三；\n- 有意控在第 2 名手留红龟或蘑菇、等蓝龟炸完头车再终弯反超，拿第 1 名的局数直接翻倍。",
			hoursAgo:  106,
		},
		{
			key:       "a_bailu_fe_gambit",
			authorKey: "bailu",
			title:     "风花雪月超难「大方交计策」前后通关耗时对比",
			markdown:  "一周目舍不得用骑士团计策，每关反复悔棋打 50 分钟；二周目强迫自己遇到三人扎堆或魔兽就立刻交大范围定身计策：\n- 骑士团战后免费补给，单关耗时降到 22 分钟，天刻次数省下一半以上。",
			hoursAgo:  155,
		},

		// ── 许知夏（2 条） ──
		{
			key:       "a_zhixia_fuse_use",
			authorKey: "zhixia",
			title:     "王国之泪告别仓鼠病：白银角余料即刷即用实录",
			markdown:  "统计 10 小时内两种武器习惯：\n- 舍不得用高攻素材、一直拿低攻武器磨怪，结果消耗 3 倍盾牌和料理；\n- 直接把白银波克布林角装在长枪上速杀营地，掉落的素材反而比消耗多出 40%，包里越打越富。",
			hoursAgo:  190,
		},
		{
			key:       "a_zhixia_fe_kit",
			authorKey: "zhixia",
			title:     "风花雪月超难中级职「鬼神+曲射+计策」开荒实测",
			markdown:  "在第 6~10 章记录我方主力输出与安全削血来源：\n- 物理手全员补强盗拿「鬼神一击（主动攻击+6力）」，弓手靠 3 格曲射无伤磨血，配一次范围计策定身，零必杀武器也能稳清高防重甲。",
			hoursAgo:  184,
		},

		// ── 顾北（3 条） ──
		{
			key:       "a_gubei_depths_miss",
			authorKey: "gubei",
			title:     "王国之泪前期全靠飞车开地底后的补图踩坑复盘",
			markdown:  "前期沉迷开马克二号直冲地底开树根，地面神庙只开了不到 30 座：\n- 结果地面探索感被严重稀释，后期为了找漏掉的洞窟和神庙反复切图核对，反而多花了近 8 小时补课。",
			hoursAgo:  174,
		},
		{
			key:       "a_gubei_200cc_brake",
			authorKey: "gubei",
			title:     "马车 8 200cc 彩虹之路与新酷霸王城点刹练车记录",
			markdown:  "用同一台车各跑 10 轮 200cc 彩虹之路：\n- 靠入弯前松油门降速，出弯没火且仍掉崖 6 次；\n- 改为按住加速漂移的同时轻点 B 键刹车收紧内线，连续 10 轮零掉崖且单圈快 4 秒。",
			hoursAgo:  190,
		},
		{
			key:       "a_gubei_emmi_loop",
			authorKey: "gubei",
			title:     "生存恐惧紫/蓝 E.M.M.I. 巡逻区 20 次脱身实测",
			markdown:  "被抓后弹反窗口极短且每轮随机，实测 20 次硬赌反击只成功 3 次；\n- 改为提前记好高台绕圈路径 + 拐角立刻开幻影斗篷贴墙静音，20 次逃生成功 18 次。",
			hoursAgo:  144,
		},

		// ── 小满（3 条） ──
		{
			key:       "a_xiaoman_capture",
			authorKey: "xiaoman",
			title:     "奥德赛森之国与海之国附身玩法手感记录",
			markdown:  "不赶进度、专门把森之国和海之国所有可附身生物都玩了一遍：\n- 附身拉伸洋葱脚的垂直探索、附身喷水章鱼在海面俯瞰全岛，每换一个生物就等于换了一套全新物理规则，是最上头的箱庭浪漫。",
			hoursAgo:  150,
		},
		{
			key:       "a_xiaoman_splat_newbie",
			authorKey: "xiaoman",
			title:     "斯普拉遁 3 新手前 30 局从狙转小绿/52 加仑复盘",
			markdown:  "刚入坑硬练 4K 狙连跪 11 局，涂地垫底还老被切；\n- 改拿中短手小绿和 52 加仑，专注「补满脚下墨水 → 帮正面对枪队友侧翼补两枪」，接下来 20 局胜率直接拉到 65%。",
			hoursAgo:  179,
		},
		{
			key:       "a_xiaoman_dread_seq",
			authorKey: "xiaoman",
			title:     "生存恐惧二周目早期拿炸弹触发克雷德隐藏击杀实录",
			markdown:  "二周目借滑铲跳提前拿到形态球炸弹再打克雷德：\n- 二阶段竟然直接触发了钻进肚皮连环爆破的专属隐藏演出，说明制作组专门给跳关玩家埋了官方彩蛋。",
			hoursAgo:  90,
		},
	}
}
