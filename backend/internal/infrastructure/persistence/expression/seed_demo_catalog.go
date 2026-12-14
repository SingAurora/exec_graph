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
	preferExistingTitle string // 优先保留旧图 UUID（如经典番茄面图）以防书签失效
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
			bio:          "## 先动手，再下结论\n\n日常记录厨房对照实验、个人工作流与晨跑复盘，偏爱用最小成本验证一个直觉是否站得住脚。\n\n- 厨房：盯紧火候、锅具和洗碗摩擦\n- 效率：先跑通最小闭环，再谈优雅\n- 引用：保留边界条件，不照抄结论",
			bioMarkdown:  true,
		},
		{
			key:          "miao",
			matchEmail:   "2414786389@qq.com",
			fallbackMail: "miao@example.com",
			name:         "喵酱不熬夜",
			gender:       "male",
			locationCode: "350206", // 福建厦门湖里
			bio:          "**先有行动，再有表达。**\n\n关注独立产品设计、深度工作环境与长期可持续的日常复盘，喜欢把零散实践沉淀成可被引用的节点。\n\n- 方向：AI 协作边界、极简书桌、城市骑行\n- 原则：每一条判断都留出可复测的前提",
			bioMarkdown:  true,
		},
		{
			key:          "shenyan",
			matchEmail:   "shenyan@example.com",
			fallbackMail: "shenyan@example.com",
			name:         "沈砚",
			gender:       "male",
			locationCode: "310106", // 上海静安
			bio:          "独立全栈工程师，长期实测 AI 编程协作边界、测试护栏与重构节奏，只写自己跑过生产环境的方法。",
			bioMarkdown:  false,
		},
		{
			key:          "linjian",
			matchEmail:   "linjian@example.com",
			fallbackMail: "linjian@example.com",
			name:         "林间",
			gender:       "female",
			locationCode: "330106", // 浙江杭州西湖
			bio:          "工作日轻饮食与居家收纳实践者，专门研究如何用更少锅具和更低食材损耗吃好每一顿饭。",
			bioMarkdown:  false,
		},
		{
			key:          "ache",
			matchEmail:   "ache@example.com",
			fallbackMail: "ache@example.com",
			name:         "阿澈",
			gender:       "male",
			locationCode: "110108", // 北京海淀
			bio:          "全年通勤骑行 4000+ 公里，习惯把每一次传动异响、胎压调整和雨天防滑排查写成对照笔记。",
			bioMarkdown:  false,
		},
		{
			key:          "bailu",
			matchEmail:   "bailu@example.com",
			fallbackMail: "bailu@example.com",
			name:         "白露",
			gender:       "female",
			locationCode: "440305", // 广东深圳南山
			bio:          "## 深度工作与桌面节律\n\n从轮班作息与居家办公里摸索低阻力专注系统，只保留连续 30 天真能坚持下来的小动作。",
			bioMarkdown:  true,
		},
		{
			key:          "zhouhe",
			matchEmail:   "zhouhe@example.com",
			fallbackMail: "zhouhe@example.com",
			name:         "周禾",
			gender:       "male",
			locationCode: "320106", // 江苏南京鼓楼
			bio:          "业余半马跑者与睡眠记录控，热衷用表带心率、配速漂移与晨起静息心率校验各种训练传言。",
			bioMarkdown:  false,
		},
		{
			key:          "luwei",
			matchEmail:   "luwei@example.com",
			fallbackMail: "luwei@example.com",
			name:         "陆微",
			gender:       "female",
			locationCode: "320508", // 江苏苏州姑苏
			bio:          "信息架构师，偏爱寻找主流经验的失效边界与反例，认为有依据的质疑比盲目点赞更有价值。",
			bioMarkdown:  false,
		},
		{
			key:          "chenyu",
			matchEmail:   "chenyu@example.com",
			fallbackMail: "chenyu@example.com",
			name:         "陈屿",
			gender:       "male",
			locationCode: "440106", // 广东广州天河
			bio:          "独立工具开发者，关注个人项目的发布流水线、单测信噪比与单人维护上限。",
			bioMarkdown:  false,
		},
		{
			key:          "zhixia",
			matchEmail:   "zhixia@example.com",
			fallbackMail: "zhixia@example.com",
			name:         "许知夏",
			gender:       "female",
			locationCode: "420106", // 湖北武汉武昌
			bio:          "营养配餐与采购损耗量化实践者，擅长把“好吃、省钱、不浪费”拆成可称重的食材公式。",
			bioMarkdown:  false,
		},
		{
			key:          "gubei",
			matchEmail:   "gubei@example.com",
			fallbackMail: "gubei@example.com",
			name:         "顾北",
			gender:       "male",
			locationCode: "610113", // 陕西西安雁塔
			bio:          "周末百公里骑行与长跑交叉训练记录者，专注装备取舍、补给策略与膝踝疲劳预警。",
			bioMarkdown:  false,
		},
		{
			key:          "xiaoman",
			matchEmail:   "xiaoman@example.com",
			fallbackMail: "xiaoman@example.com",
			name:         "小满",
			gender:       "female",
			locationCode: "510104", // 四川成都锦江
			bio:          "阳台香草种植与慢厨房爱好者，喜欢把新鲜罗勒、迷迭香和小番茄放进日常料理做风味对照。",
			bioMarkdown:  false,
		},
	}
}

func idealSeedGraphs() []seedGraphSpec {
	return []seedGraphSpec{
		{
			key:                 "g_ai",
			ownerKey:            "shenyan",
			title:               "独立开发与 AI 编程实践",
			description:         "## 把 AI 编程落到真实代码库\n\n拒绝空谈“提效十倍”，围绕真实仓库里的 **上下文组织、测试护栏、评审边界与重构返工率** 展开实测与互相引用。\n\n- 先记录具体任务与返工数据，再提炼方法\n- 鼓励指出某套工作流在大型代码库或多人协作下的失效边界",
			descriptionMarkdown: true,
			expressionPrompt:    "围绕真实编码或重构实测展开：1）交代任务规模、语言/框架与验证方式；2）引用他人实践时明确指出适用场景或失效边界；3）结论可落地复现。",
			coverDemoFile:       "demo-gaming.jpg",
			hoursAgo:            240,
		},
		{
			key:                 "g_noodle",
			preferExistingTitle: "一锅番茄面的复盘与引用",
			ownerKey:            "qiao",
			title:               "一锅番茄面的复盘与引用",
			description:         "## 一锅番茄面的复盘\n\n从**加班后怎么好好吃饭**出发，记录一锅番茄面从“能吃”到“浓稠挂面又省事”的连续迭代。\n\n### 这张图重点讨论\n\n- 出沙火候、锅具容错与去皮取舍\n- 面条选型、卧蛋动线与提香细节\n- 引用他人做法时保留哪些关键变量\n\n> 参考不是照搬，先看条件，再谈结论。",
			descriptionMarkdown: true,
			expressionPrompt:    "围绕真实下锅与厨房实测行动展开推演：1）明确关键变量（火候、时长、锅具或配比）；2）若引用他人观点须说明承接或质疑的具体边界；3）结论简洁可复现。",
			avatarDemoFile:      "cooking-graph-avatar.jpg",
			coverDemoFile:       "cooking-graph-background.jpg",
			hoursAgo:            220,
		},
		{
			key:                 "g_meal",
			ownerKey:            "linjian",
			title:               "工作日可持续饮食与备餐",
			description:         "## 不靠意志力的工作日吃饭系统\n\n面向独居与双职工工作日场景，用连续多天的 **耗时、食材损耗率、洗碗摩擦与复热口感** 数据，拆解真正能坚持三个月以上的做饭与带饭方案。",
			descriptionMarkdown: true,
			expressionPrompt:    "聚焦工作日可持续实践：须包含连续记录或量化成本/耗时/损耗数据，说明方案在疲惫工作日下的放弃门槛。",
			hoursAgo:            196,
		},
		{
			key:                 "g_bike",
			ownerKey:            "ache",
			title:               "城市骑行与通勤车养护",
			description:         "## 不换整车，把通勤车调到顺手静音\n\n记录城市日常骑行中的 **异响排查、胎压与补胎、雨天制动与夜间可视度** 实测，帮助车友少走盲目换件的弯路。",
			descriptionMarkdown: true,
			expressionPrompt:    "结合真实骑行里程或拆装排查步骤：写明车型/部件、复现条件与排障顺序，避免无验证的器材玄学。",
			hoursAgo:            180,
		},
		{
			key:                 "g_run",
			ownerKey:            "zhouhe",
			title:               "长期跑步与睡眠恢复实验",
			description:         "## 用心率与恢复数据跑过一整年\n\n面向业余规律跑者，关注 **低温热身、心率漂移、交叉训练与夜间入睡恢复**，用连续训练日志检验常见跑圈经验。",
			descriptionMarkdown: true,
			expressionPrompt:    "基于真实训练或睡眠监测数据：注明配速、心率、气温或连续天数，清晰区分个体适应与普适结论。",
			coverDemoFile:       "demo-street-photo.jpg",
			hoursAgo:            168,
		},
		{
			key:                 "g_desk",
			ownerKey:            "miao",
			title:               "极简书桌与深度工作环境",
			description:         "## 降低启动摩擦的物理空间设计\n\n记录书桌减法、灯光色温、离线时段与 10 分钟桌面重置对 **进入心流速度** 的真实影响，拒绝只适合拍照的桌面摆拍。",
			descriptionMarkdown: true,
			expressionPrompt:    "聚焦物理环境调整与连续执行天数：说明改动前后的启动耗时或分心次数变化，拒绝纯审美堆砌。",
			coverDemoFile:       "demo-board-games.jpg",
			hoursAgo:            150,
		},
	}
}

func idealSeedActions() []seedActionSpec {
	return []seedActionSpec{
		// ── 乔（6 条，含跨图复用行动） ──
		{
			key:       "a_qiao_fire",
			authorKey: "qiao",
			title:     "大火快炒 vs 中小火慢熬番茄对照",
			markdown:  "用同一批熟透红番茄各 2 个（约 340g）做双锅对照：\n- **A 组（大火 3 分钟直接加水）**：汤色偏淡、酸味发尖，番茄块和汤分离。\n- **B 组（少许盐 + 中小火煸炒 6 分钟出红油 + 分两次加开水）**：汤底挂勺浓稠、自然回甜，锅底零糊斑。",
			hoursAgo:  210,
		},
		{
			key:       "a_qiao_pan",
			authorKey: "qiao",
			title:     "熟铁锅与厚底不粘锅起沙与洗锅实测",
			markdown:  "同一灶眼中小火档位对比：\n- 熟铁锅升温快但 4 分钟后锅边开始焦化，必须高频翻炒，饭后刷锅耗时 2 分 10 秒；\n- 厚底不粘锅 6 分钟稳定出沙，容错率高，温水冲洗 25 秒即净。",
			hoursAgo:  192,
		},
		{
			key:       "a_qiao_15min",
			authorKey: "qiao",
			title:     "工作日 15 分钟现煮番茄面动线计时",
			markdown:  "前一晚花 2 分钟把番茄划十字并备好葱花，次日下班实测：\n1. 电水壶烧水同步下番茄中小火出沙（6 分 30 秒）；\n2. 注入开水卧蛋加盖 2 分钟，下细碱面煮 2 分 40 秒；\n3. 关火焖 1 分钟出锅。\n总耗时 **13 分 40 秒**，单锅冲洗 30 秒。",
			hoursAgo:  152,
		},
		{
			key:       "a_qiao_5days",
			authorKey: "qiao",
			title:     "连续 5 个工作日下班做饭摩擦记录",
			markdown:  "记录周一至周五下班后做饭完成度：凡是超过 2 个锅具或需要临场切配 3 种以上配菜的菜谱，周三起就会放弃点外卖；把规则收束到「单锅 + 15 分钟内 + 少油烟」后，连续 5 天零中断完成。",
			hoursAgo:  132,
		},
		{
			key:       "a_qiao_ai_spec",
			authorKey: "qiao",
			title:     "先写 10 行接口契约再让 AI 写模块的返工对比",
			markdown:  "在两个规模接近的表单模块做对照：\n- **直接口头提需求**：AI 一次性吐出 420 行代码，字段名和错误处理漂移，来回修补 5 轮耗时 68 分钟；\n- **先给 10 行输入/输出契约与边界清单**：2 轮通过单测与构建，总耗时 24 分钟。",
			hoursAgo:  118,
		},
		{
			key:       "a_qiao_run_warmup",
			authorKey: "qiao",
			title:     "11℃ 晨跑 8 分钟动态热身前后心率对比",
			markdown:  "同路线 5 公里晨跑（配速 5:40，气温 11℃）：\n- **直接起步**：前 2 公里心率飙升到 162 bpm，胸口发紧；\n- **先做 8 分钟高抬腿与踝髋动态热身**：同配速前 2 公里心率稳定在 146 bpm，全程体感平顺。",
			hoursAgo:  98,
		},

		// ── 喵酱不熬夜（4 条） ──
		{
			key:       "a_miao_ai_split",
			authorKey: "miao",
			title:     "把大改动拆成 3 步小提交让 AI 执行的回归记录",
			markdown:  "改造侧栏筛选组件时对比两种节奏：整包一次性改 8 个文件触发 3 处样式回退；改为「先抽纯函数 + 配单测 → 再接视图 → 最后浏览器实测」三小步后，零回退且每步 diff 均控制在 120 行内。",
			hoursAgo:  188,
		},
		{
			key:       "a_miao_desk_clear",
			authorKey: "miao",
			title:     "连续 14 天睡前 3 分钟桌面清空记录",
			markdown:  "测试“只在睡前把桌面清空到仅剩显示器、键盘与水杯”两周：次日坐下后 2 分钟内开始第一项任务的比例从 35% 提升到 86%，上午刷手机推迟启动的次数明显下降。",
			hoursAgo:  140,
		},
		{
			key:       "a_miao_bike_rain",
			authorKey: "miao",
			title:     "厦门雨季通勤胎压与碟刹制动距离实测",
			markdown:  "湿滑柏油路 22km/h 急停对照：32C 外胎打到 75 PSI 容易侧滑；降到 55 PSI 并更换树脂来令片后，湿地刹停距离缩短约 1.4 米且过弯稳定。",
			hoursAgo:  114,
		},
		{
			key:       "a_miao_lighting",
			authorKey: "miao",
			title:     "屏幕挂灯 4000K 与 5500K 晚间阅读疲劳对照",
			markdown:  "连续 6 个晚上在同亮度下对比两种色温：5500K 冷白光虽然前 40 分钟提神，但 23 点后眼干明显且入睡延迟约 30 分钟；改用 4000K 暖白光配低照度背景灯后，连续写作 90 分钟眼部酸胀减轻。",
			hoursAgo:  76,
		},

		// ── 沈砚（3 条） ──
		{
			key:       "a_shenyan_tdd",
			authorKey: "shenyan",
			title:     "AI 生成代码接入红绿单测护栏的 12 次任务统计",
			markdown:  "统计近两周 12 个后端业务需求：给 AI 同时提供现有测试样例与必填边界断言时，首次通过率从 41% 升至 83%，人工 Code Review 平均耗时从 26 分钟降到 11 分钟。",
			hoursAgo:  226,
		},
		{
			key:       "a_shenyan_context",
			authorKey: "shenyan",
			title:     "一次性塞 20 个文件 vs 按需检索工具的 Token 与准确率对比",
			markdown:  "在 6 万行 Go+TS 仓库中排查状态同步 bug：全量粘贴 18 个关联文件消耗 4.2 万 Token 且模型抓错根因；改为提供目录索引并让 AI 按需读取 4 个目标文件后，Token 下降 72% 且一次定位真实竞态。",
			hoursAgo:  172,
		},
		{
			key:       "a_shenyan_refactor",
			authorKey: "shenyan",
			title:     "350 行红线拆分大组件的维护耗时对照",
			markdown:  "把 520 行的图谱弹窗按「容器/画布/悬浮资料卡」拆为 3 个文件后，后续新增暗色主题配色和键盘复位逻辑时，修改命中率 100%，未触碰布局计算代码。",
			hoursAgo:  88,
		},

		// ── 林间（3 条） ──
		{
			key:       "a_linjian_peel",
			authorKey: "linjian",
			title:     "番茄烫皮去皮 vs 带皮切 3mm 细丁盲测",
			markdown:  "邀请 3 位朋友盲测同锅调味番茄面：开水烫 20 秒去皮入口完全无皮渣、挂汤最顺滑；带皮切 3mm 极细丁在盲测中有 2 人未吃出差别，可省下烧水烫皮的 2 分钟。",
			hoursAgo:  214,
		},
		{
			key:       "a_linjian_greens",
			authorKey: "linjian",
			title:     "便当绿叶菜焯水滴油过凉次日复热实测",
			markdown:  "上海青与菜心沸水加盐和 3 滴食用油焯 40 秒，立刻过冷水沥干装盒；次日公司微波高火 90 秒依然翠绿脆爽，比直接生炒装盒少出 70% 水分。",
			hoursAgo:  164,
		},
		{
			key:       "a_linjian_broth",
			authorKey: "linjian",
			title:     "周末熬 1 锅浓缩番茄底酱分装冷冻实测",
			markdown:  "周日下午一次炒出 6 个番茄的浓红底酱分 4 盒冷冻（总耗时 22 分钟），工作日直接丢进沸水煮面，单顿缩短至 7 分钟，汤底风味保留约九成。",
			hoursAgo:  92,
		},

		// ── 阿澈（3 条，含骑行实测配图） ──
		{
			key:           "a_ache_drivetrain",
			authorKey:     "ache",
			title:         "通勤车踩踏咔哒异响五步排除实录",
			markdown:      "连续三天踩踏右脚下压出现周期性咔哒声，按从易到难排查：\n1. 先紧脚踏螺纹并抹薄脂（未消除）；\n2. 拆洗座管清砂（异响减弱一半）；\n3. 检查链条节距与尾钩垂直度，发现尾钩轻歪 1.5mm，校直后彻底静音。",
			demoImageFile: "demo-cycling.jpg",
			demoImageAlt:  "通勤公路车传动系统与轮组排查现场",
			hoursAgo:      176,
		},
		{
			key:       "a_ache_wax",
			authorKey: "ache",
			title:     "链条湿性油 vs 干性蜡通勤 300 公里泥垢对照",
			markdown:  "北京春秋季柏油路通勤 300 公里：湿性链条油 80 公里即发黑粘灰，蹭脏裤脚 3 次；改用滴蜡并每 150 公里补涂一次后，链条手摸几乎无黑油，传动噪音更低。",
			hoursAgo:  136,
		},
		{
			key:       "a_ache_light",
			authorKey: "ache",
			title:     "夜间骑行截止线车灯与尾灯频闪距离实测",
			markdown:  "无路灯辅路实测 400 流明带德规截止线前灯：路面铺光均匀且对向行人不再抬手遮眼；尾灯切换为呼吸常亮模式比高频爆闪更利于后车判断距离。",
			hoursAgo:  72,
		},

		// ── 白露（2 条） ──
		{
			key:       "a_bailu_reset",
			authorKey: "bailu",
			title:     "夜班后 10 分钟桌面与任务列表复位实验",
			markdown:  "下夜班或加班后不再做复杂大整理，只执行三步：收走水杯杂物、把未完任务写成 3 行便签、手机放到门厅充电。连续 21 天完成率 90%，次日开机不再发呆。",
			hoursAgo:  146,
		},
		{
			key:       "a_bailu_caffeine",
			authorKey: "bailu",
			title:     "咖啡因截止时间提前到 14:00 的两周睡眠记录",
			markdown:  "智能手表监测两周对照：16:00 后喝美式虽然能睡着，但深睡时长平均少 24 分钟、晨起静息心率高 4 bpm；把最后一口咖啡提前到 14:00 后，入睡潜伏期稳定在 15 分钟内。",
			hoursAgo:  84,
		},

		// ── 周禾（2 条） ──
		{
			key:       "a_zhouhe_drift",
			authorKey: "zhouhe",
			title:     "10 公里有氧跑心率漂移与补水对照",
			markdown:  "24℃ 晚间 10 公里 5:45 配速对照：全程不补水在第 7 公里后心率漂移 +11 bpm；第 4 和第 7 公里各小口补 120ml 电解质水，后程心率漂移压在 +4 bpm 以内。",
			hoursAgo:  162,
		},
		{
			key:       "a_zhouhe_cadence",
			authorKey: "zhouhe",
			title:     "步频从 166 提到 178 的 4 周膝盖体感记录",
			markdown:  "用节拍器配合短步幅跑 4 周，配速不变的前提下着地点更靠近重心下方，过去长距离 12 公里后出现的膝外侧酸胀完全消失。",
			hoursAgo:  108,
		},

		// ── 陆微（2 条） ──
		{
			key:       "a_luwei_ai_audit",
			authorKey: "luwei",
			title:     "抽查 30 条 AI 自动生成单测的失效断言统计",
			markdown:  "审计团队近期由 AI 直接补写的 30 条前端与后端单测：其中 11 条只断言 mock 被调用或硬编码脆弱样式字符串，人为注入业务 bug 后依然全绿，属于“假安全网”。",
			hoursAgo:  158,
		},
		{
			key:       "a_luwei_checklist",
			authorKey: "luwei",
			title:     "引用前强制写 1 句适用边界的复盘对照",
			markdown:  "在 10 篇读书与实操笔记中强制给每条外部结论补写“何时失效”，一个月后回看复用时踩坑率从 40% 降到 10%。",
			hoursAgo:  104,
		},

		// ── 陈屿（2 条） ──
		{
			key:       "a_chenyu_ci",
			authorKey: "chenyu",
			title:     "个人项目一键验证脚本拦截低级回归记录",
			markdown:  "把 `tsc + lint + test + build` 绑进单条命令并要求每次 AI 改完必跑，近一个月提前拦下 9 次跨层导入违规与未清理的类型漂移，部署后 0 白屏。",
			hoursAgo:  198,
		},
		{
			key:       "a_chenyu_pomodoro",
			authorKey: "chenyu",
			title:     "50 分钟单任务窗口 vs 25 分钟番茄钟编码打断测试",
			markdown:  "连续 10 个工作日对照：写复杂业务逻辑时 25 分钟铃声恰好打断心流进入点；改为 50 分钟静默窗口 + 10 分钟离座走动后，有效提交数提升约三成。",
			hoursAgo:  66,
		},

		// ── 许知夏（2 条，含备餐配图） ──
		{
			key:           "a_zhixia_meal",
			authorKey:     "zhixia",
			title:         "单人一周采购结构收束与损耗称重盘点",
			markdown:      "把周采购清单固定为「2 种耐放根茎（番茄/土豆）+ 1 种快熟叶菜 + 鸡蛋/鸡胸 + 细碱面」连续称重 3 周：食材损耗率从 28% 降至 6%，单餐平均成本稳定在 9.4 元。",
			demoImageFile: "demo-weight-meal.jpg",
			demoImageAlt:  "工作日均衡备餐与食材分装称重记录",
			hoursAgo:      170,
		},
		{
			key:       "a_zhixia_protein",
			authorKey: "zhixia",
			title:     "跑后 30 分钟内碳水+蛋白补给对次日酸痛影响",
			markdown:  "周跑量 35 公里期间记录 6 次长距离后饮食：晚跑完只喝水次日大腿沉重感明显；30 分钟内补 1 杯无糖豆浆 + 1 根香蕉或 1 颗水煮蛋，次日晨起僵硬感减轻大半。",
			hoursAgo:  62,
		},

		// ── 顾北（2 条） ──
		{
			key:       "a_gubei_tire",
			authorKey: "gubei",
			title:     "通勤 28C vs 35C 防刺胎 600 公里扎胎与均速对照",
			markdown:  "同样西安城区混合路面各骑 600 公里：28C 竞赛胎均速快 1.1 km/h 但扎胎 3 次；换成 35C 防刺胎后零扎胎且过井盖手腕震动明显缓和。",
			hoursAgo:  122,
		},
		{
			key:       "a_gubei_cross",
			authorKey: "gubei",
			title:     "周中 1 次低阻骑行替代恢复跑的膝盖负荷记录",
			markdown:  "把原本周四的 6 公里恢复跑换成 40 分钟 90 踏频低阻骑行，保持同等有氧心率区间（135 bpm）下，周末长距离跑时的跟腱紧绷感显著下降。",
			hoursAgo:  54,
		},

		// ── 小满（2 条） ──
		{
			key:       "a_xiaoman_basil",
			authorKey: "xiaoman",
			title:     "关火前 10 秒撕入鲜罗勒 vs 葱花提香盲测",
			markdown:  "把阳台剪下的 5 片鲜甜罗勒在关火前 10 秒手撕拌入番茄汤底，相比传统葱花，热气带出的草本清香能把番茄酸甜拉得更立体，且不会抢走蛋香。",
			hoursAgo:  126,
		},
		{
			key:       "a_xiaoman_noodle",
			authorKey: "xiaoman",
			title:     "手擀面、细碱面与普通挂面吸汤防坨测试",
			markdown:  "同锅浓红番茄汤分别下三种面条并静置 5 分钟观察：普通挂面 3 分钟即涨坨糊汤；手擀面挂汤最强但需多煮 3 分钟；细碱面最耐泡不断，在汤底足够浓时综合表现最稳。",
			hoursAgo:  148,
		},
	}
}
