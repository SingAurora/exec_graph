package expression

type seedAnswerSpec struct {
	exprKey         string
	summary         string
	reasoning       string
	bestGeneration  uint32 // define 型：演进代数（0 表示合规但未超越当前最佳）；discuss 型：按合规顺序记 1..N
	comparedBestKey string // 可选：对比的前一代最佳 exprKey
}

type seedProblemSpec struct {
	key         string
	graphKey    string
	authorKey   string
	kind        string // "define" | "discuss"
	title       string
	ruleText    string
	bestExprKey string
	bestGen     uint32
	answers     []seedAnswerSpec
	hoursAgo    int
}

type seedPrivateTagSpec struct {
	userKey string
	exprKey string
	tags    []string
}

func idealSeedProblems() []seedProblemSpec {
	return []seedProblemSpec{
		// ── 图 1：《超级马里奥：奥德赛》探索与操作（1 定义型 + 1 交流型） ──
		{
			key:         "p_od_define",
			graphKey:    "g_odyssey",
			authorKey:   "qiao",
			kind:        "define",
			title:       "新手玩《奥德赛》，跳帽派生练到什么程度最兼顾主线爽感与后期拿月？",
			ruleText:    "必须基于真实王国实玩或按键成功次数统计，清晰区分主线开荒与月亮背面等高难阶段的操作门槛，禁止直接照搬速通炫技当新手标准。",
			bestExprKey: "e_od5",
			bestGen:     3,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_od1",
					summary:        "以都市国 30 次实测（9/30→27/30）确立「按住 Y + 飞扑踩帽」为基础核心，成为第 1 代最佳。",
					reasoning:      "1. 规则核验：具备明确按键派生与 30 次实测成功率对照，完全合规。\n2. 演进判定：首条合规回答，确立为当前最佳。",
					bestGeneration: 1,
				},
				{
					exprKey:         "e_od2",
					summary:         "补齐沙之国 7 分 52 秒零高级跳帽 12 月高点动线，晋升第 2 代最佳。",
					reasoning:       "1. 规则核验：给出沙之国阿炽尼亚镇起点与 7 分 52 秒实测计时，合规。\n2. 对比前代最佳：证明大箱庭中靠高点路线即可降低操作负担。",
					bestGeneration:  2,
					comparedBestKey: "e_od1",
				},
				{
					exprKey:         "e_od4",
					summary:         "以 1 小时掉崖 24 次对比附身 5 秒过关，划清速通跳帽在主线阶段的失效边界。",
					reasoning:       "1. 规则核验：反例实测扎实，明确指出主线阶段附身优先。\n2. 对比前代最佳：聚焦防踩坑反证，尚未补全月亮背面等后期长跨度平台方案。",
					bestGeneration:  0,
					comparedBestKey: "e_od2",
				},
				{
					exprKey:         "e_od5",
					summary:         "按「主线附身+高点保底 / 月亮背面 Pro 手柄基础飞扑踩帽」两阶段收口，晋升第 3 代最佳。",
					reasoning:       "1. 规则核验：覆盖主线 14 王国与月亮背面全流程复盘及手柄对比，完全合规。\n2. 对比前代最佳：完整吸收反例提醒并清晰划分阶段门槛，兼顾轻度爽感与后期挑战。",
					bestGeneration:  3,
					comparedBestKey: "e_od2",
				},
			},
			hoursAgo: 235,
		},
		{
			key:         "p_od_discuss",
			graphKey:    "g_odyssey",
			authorKey:   "miao",
			kind:        "discuss",
			title:       "奥德赛里哪一处箱庭引导、附身巧思或通关体验最让你觉得任天堂玩透了？",
			ruleText:    "交流型问题，不设唯一答案：结合具体王国、附身生物或关卡经历，聊聊让你眼前一亮的关卡细节或防劝退心得。",
			bestExprKey: "e_od8",
			bestGen:     4,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_od3",
					summary:        "都市国靠一根亮黄电线+音效省掉整屏教学，抬头即路线。",
					reasoning:      "规则核验：结合都市国前 20 分钟实玩细节拆解无文字引导，符合交流要求。",
					bestGeneration: 1,
				},
				{
					exprKey:        "e_od6",
					summary:        "森之国洋葱脚与海之国喷水章鱼的视角反差，让每次附身都像换了一款小游戏。",
					reasoning:      "规则核验：紧扣两座王国具体附身体验与隐藏路线发现过程，符合交流要求。",
					bestGeneration: 2,
				},
				{
					exprKey:        "e_od7",
					summary:        "跨作对比都市国与海拉鲁神庙，点出任天堂“先给零惩罚安全实验田”的共性。",
					reasoning:      "规则核验：结合两作前 30 分钟试错成本对照提炼共性，符合交流要求。",
					bestGeneration: 3,
				},
				{
					exprKey:        "e_od8",
					summary:        "手残党放弃甩手柄执念、改用 Pro 手柄基础飞扑 35 分钟稳过暗月关。",
					reasoning:      "规则核验：附带 9 死 35 分钟通关实录，给轻度玩家提供清晰防劝退边界，符合交流要求。",
					bestGeneration: 4,
				},
			},
			hoursAgo: 202,
		},

		// ── 图 2：《塞尔达传说：旷野与王国》机制复盘（1 定义型 + 1 交流型） ──
		{
			key:         "p_zd_define",
			graphKey:    "g_zelda",
			authorKey:   "miao",
			kind:        "define",
			title:       "海拉鲁开荒如何兼顾探索效率与地图乐趣，避免走弯路或破坏后期补图节奏？",
			ruleText:    "需交代具体游玩阶段（前期开荒/地底开图），提供精力、矿石或耗时对照数据，明确载具与徒步的适用边界。",
			bestExprKey: "e_zd6",
			bestGen:     3,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_zd1",
					summary:        "双档前 6 小时实测先换两格精力（5 塔 19 神庙 vs 3 塔 11 神庙），确立第 1 代最佳。",
					reasoning:      "1. 规则核验：同时间双档数据完整，并交代烤苹果兜底方案，合规。\n2. 演进判定：首条合规回答。",
					bestGeneration: 1,
				},
				{
					exprKey:         "e_zd2",
					summary:         "以 9 矿石极简双风扇马克二号覆盖空岛与地底垂直移动，晋升第 2 代最佳。",
					reasoning:       "1. 规则核验：给出 45 度装配角度与 9 矿石蓝图成本对比，合规。\n2. 对比前代最佳：大幅拉高王国之泪三维地形探索效率。",
					bestGeneration:  2,
					comparedBestKey: "e_zd1",
				},
				{
					exprKey:         "e_zd4",
					summary:         "以地底盲飞导致后期多花 8 小时补图提出关键反证，提醒别跳过地面神庙规律。",
					reasoning:       "1. 规则核验：真实踩坑数据清楚标出前期过度飞车的边界。\n2. 对比前代最佳：指出失效场景但尚未给出地面与地底协同流程。",
					bestGeneration:  0,
					comparedBestKey: "e_zd2",
				},
				{
					exprKey:         "e_zd6",
					summary:         "整合「地面按地标徒步开神庙 + 地底马克二号对照直飞树根」（42 分钟 14 根），晋升第 3 代最佳。",
					reasoning:       "1. 规则核验：16 神庙对照 42 分钟 14 树根实录详实，合规。\n2. 对比前代最佳：完整吸收效率与探索感两面，彻底消除后期补图隐患。",
					bestGeneration:  3,
					comparedBestKey: "e_zd2",
				},
			},
			hoursAgo: 230,
		},
		{
			key:         "p_zd_discuss",
			graphKey:    "g_zelda",
			authorKey:   "zhixia",
			kind:        "discuss",
			title:       "在海拉鲁两作里，哪个打破常规的战斗、余料或神庙玩法最让你直呼过瘾？",
			ruleText:    "交流型问题：分享你在武器余料、弓箭打人马或神庙非常规解谜中亲测顺手的妙招，附带实玩体感或成功率即可。",
			bestExprKey: "e_zd7",
			bestGen:     3,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_zd3",
					summary:        "告别仓鼠病，白银角装长枪平推营地反而素材净增 40%。",
					reasoning:      "规则核验：10 小时消耗与掉落对照清晰，破除囤货误区，符合交流要求。",
					bestGeneration: 1,
				},
				{
					exprKey:        "e_zd5",
					summary:        "跨作搬来 +2.0 陀螺仪微调弓箭爆头人马，10 箭中 8 箭远比硬背闪避帧稳。",
					reasoning:      "规则核验：附带明确灵敏度档位与 10 中 8 命中实测，符合交流要求。",
					bestGeneration: 2,
				},
				{
					exprKey:        "e_zd7",
					summary:        "12 座机械神庙有 9 座可用火箭盾或倒转乾坤丝滑破关，印证统一物理底座设计。",
					reasoning:      "规则核验：以 12 座神庙非常规解法实测呈现任天堂机制自由度，符合交流要求。",
					bestGeneration: 3,
				},
			},
			hoursAgo: 192,
		},

		// ── 图 3：《斯普拉遁 3》对战武器与鲑鱼跑（1 定义型 + 1 交流型） ──
		{
			key:         "p_sp_define",
			graphKey:    "g_splatoon",
			authorKey:   "shenyan",
			kind:        "define",
			title:       "野排鲑鱼跑上传说并稳定保分，最关键的基本功与团队分工是什么？",
			ruleText:    "必须基于真实对局、试射场命中或团灭回放统计，讲清灵敏度校准、近篮引怪与海边远程怪清理之间的取舍边界。",
			bestExprKey: "e_sp5",
			bestGen:     3,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_sp1",
					summary:        "以 +2.0 陀螺仪命中 68%（对比盲抄 +5 的 42%）夯实稳健跟枪底盘，成第 1 代最佳。",
					reasoning:      "1. 规则核验：灵敏度实测数据扎实，方法可复现。\n2. 演进判定：首条合规回答。",
					bestGeneration: 1,
				},
				{
					exprKey:         "e_sp2",
					summary:         "20 局野排实测把铁板/鼹鼠/蛇鱼拉回篮筐秒杀（单波超额 8~12 蛋），晋升第 2 代最佳。",
					reasoning:       "1. 规则核验：明确列出可引 Boss 名单与搬蛋增量，合规。\n2. 对比前代最佳：直接打通鲑鱼跑金蛋产出瓶颈。",
					bestGeneration:  2,
					comparedBestKey: "e_sp1",
				},
				{
					exprKey:         "e_sp4",
					summary:         "18 局团灭回放有 11 局死于放任海边双高塔与飞鱼，划出守篮铁律的危险边界。",
					reasoning:       "1. 规则核验：回放统计与 38%→81% 生还率对照极具说服力。\n2. 对比前代最佳：补齐关键反证，尚未整理出野排武器分工细则。",
					bestGeneration:  0,
					comparedBestKey: "e_sp2",
				},
				{
					exprKey:         "e_sp5",
					summary:         "确立「开局 15 秒先涂墙 + 轻武器清海边、重火力守篮引怪」，均蛋 78→104，晋升第 3 代最佳。",
					reasoning:       "1. 规则核验：12 局野排实测（涂墙 7 局全过）完整闭环。\n2. 对比前代最佳：把守篮引怪与速清海边统一为按武器机动性自动补位的清晰分工。",
					bestGeneration:  3,
					comparedBestKey: "e_sp2",
				},
			},
			hoursAgo: 225,
		},
		{
			key:         "p_sp_discuss",
			graphKey:    "g_splatoon",
			authorKey:   "xiaoman",
			kind:        "discuss",
			title:       "涂地与真格对局里，哪个选枪或观局习惯的调整让你的体验瞬间变顺？",
			ruleText:    "交流型问题：分享你从连跪到连胜的武器转型、站位或观察对手前摇的真实对局心得，写清前后变化即可。",
			bestExprKey: "e_sp6",
			bestGen:     2,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_sp3",
					summary:        "新手放下 4K 狙改拿小绿/52 加仑打补涂与侧翼二打一，20 局胜率飙至 65%。",
					reasoning:      "规则核验：连跪 11 局与 65% 胜率对比鲜明，新手极易上手，符合交流要求。",
					bestGeneration: 1,
				},
				{
					exprKey:        "e_sp6",
					summary:        "跨作把银河城读前摇习惯搬进真格抢塔，盯大招亮光提前下塔，场均死亡 8.2→3.9。",
					reasoning:      "规则核验：15 局死亡数减半实录生动验证跨作观察迁移，符合交流要求。",
					bestGeneration: 2,
				},
			},
			hoursAgo: 180,
		},

		// ── 图 4：《马里奥赛车 8 豪华版》配车与跑法（1 定义型 + 1 交流型） ──
		{
			key:         "p_mk_define",
			graphKey:    "g_mk8",
			authorKey:   "ache",
			kind:        "define",
			title:       "马车 8 豪华版 150cc/200cc 怎么配车与过弯，才能既快又稳不掉崖？",
			ruleText:    "须写明排量、赛道或线上分段，用单圈成绩、掉崖次数或平均名次实测支撑，区分无道具计时赛与 12 人混战差异。",
			bestExprKey: "e_mk4",
			bestGen:     3,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_mk1",
					summary:        "马里奥赛道 5 圈计时证实高迷你涡轮配车比面板极速车快 1.8 秒，成第 1 代最佳。",
					reasoning:      "1. 规则核验：同走线 1:51.6 vs 1:49.8 对照清晰，合规。\n2. 演进判定：首条合规回答。",
					bestGeneration: 1,
				},
				{
					exprKey:         "e_mk2",
					summary:         "200cc 彩虹之路 10 轮实测漂移轻点 B 键刹车零掉崖且快 4 秒，晋升第 2 代最佳。",
					reasoning:       "1. 规则核验：给出 6 次掉崖→0 次与 4 秒圈速差，合规。\n2. 对比前代最佳：直接攻克 200cc 弯道掉崖最大痛点。",
					bestGeneration:  2,
					comparedBestKey: "e_mk1",
				},
				{
					exprKey:         "e_mk3",
					summary:         "20 局线上 8000 分混战房反驳无脑刷榜车，高加速容错车均名 3.2 完胜 6.4。",
					reasoning:       "1. 规则核验：线上多人实测数据扎实，精准指出场景边界。\n2. 对比前代最佳：聚焦多人混战反驳，尚未整合双场景切换建议。",
					bestGeneration:  0,
					comparedBestKey: "e_mk2",
				},
				{
					exprKey:         "e_mk4",
					summary:         "确立「计时冲榜拉迷你涡轮 / 线上 12 人房切高加速配点刹」（前四率 73%），晋升第 3 代最佳。",
					reasoning:       "1. 规则核验：30 局综合实测与 73% 前四率支撑充分。\n2. 对比前代最佳：吸收线上混战反驳并保留点刹核心，完整覆盖单人与多人场景。",
					bestGeneration:  3,
					comparedBestKey: "e_mk2",
				},
			},
			hoursAgo: 220,
		},
		{
			key:         "p_mk_discuss",
			graphKey:    "g_mk8",
			authorKey:   "gubei",
			kind:        "discuss",
			title:       "在线上道具博弈或线下客厅聚会里，你用过最管用的一个取胜或拉满氛围小技巧？",
			ruleText:    "交流型问题：分享你在最后半圈控位躲蓝龟，或带朋友同屏玩嗨的真实设置与对局心得。",
			bestExprKey: "e_mk6",
			bestGen:     2,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_mk5",
					summary:        "线上最后半圈有意控在第 2 名手握红龟等蓝龟炸头车，夺冠率直接翻倍。",
					reasoning:      "规则核验：15 局线上赛 8 局领跑吃蓝龟统计清晰，控位策略实用，符合交流要求。",
					bestGeneration: 1,
				},
				{
					exprKey:        "e_mk6",
					summary:        "客厅带新手别硬教漂移，单持 Joy-Con 开智能驾驶+轻量加速车三场就能进前三。",
					reasoning:      "规则核验：从线下客厅聚会实测出发补齐合家欢维度，符合交流要求。",
					bestGeneration: 2,
				},
			},
			hoursAgo: 150,
		},

		// ── 图 5：《火焰纹章：风花雪月》超难配队与战术（1 定义型 + 1 交流型） ──
		{
			key:         "p_fe_define",
			graphKey:    "g_fe",
			authorKey:   "linjian",
			kind:        "define",
			title:       "无继承超难难度不靠反复 SL 凹点，如何稳稳打通前中期高压力关卡？",
			ruleText:    "须标明无继承超难与具体章节，给出经验分配、特技组合或转职保底面板实测，禁止依赖低概率必杀赌脸。",
			bestExprKey: "e_fe4",
			bestGen:     3,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_fe1",
					summary:        "青狮第 5 章对照确立前五章 70% 经验集中四核心抢 10 级转职，成第 1 代最佳。",
					reasoning:      "1. 规则核验：具体章节对照清楚，解决前期卡关核心痛点。\n2. 演进判定：首条合规回答。",
					bestGeneration: 1,
				},
				{
					exprKey:         "e_fe2",
					summary:         "补齐第 6~10 章「鬼神一击+3 格曲射+计策定身」确定性输出控场三件套，晋升第 2 代最佳。",
					reasoning:       "1. 规则核验：特技与战法零暴击依赖，精准应对中期高防敌人。\n2. 对比前代最佳：把前五章等级优势转化为中期稳定清图能力。",
					bestGeneration:  2,
					comparedBestKey: "e_fe1",
				},
				{
					exprKey:         "e_fe4",
					summary:         "用 10 级盗贼最低面板保底拆穿 SL 凹点低效，与鬼神曲射合流成免 SL 框架，晋升第 3 代最佳。",
					reasoning:       "1. 规则核验：以 2 小时 SL 被职业保底拉平实测直击痛点，合规。\n2. 对比前代最佳：彻底剔除看脸凹点环节，以确定性机制贯通前中期养成。",
					bestGeneration:  3,
					comparedBestKey: "e_fe2",
				},
			},
			hoursAgo: 214,
		},
		{
			key:         "p_fe_discuss",
			graphKey:    "g_fe",
			authorKey:   "bailu",
			kind:        "discuss",
			title:       "打超难难度时，哪个心态或资源习惯的转变让你通关轻松了一大截？",
			ruleText:    "交流型问题：聊聊你在骑士团计策使用、命中率堆叠或禁悔棋挑战中的真实前后体感对比。",
			bestExprKey: "e_fe5",
			bestGen:     2,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_fe3",
					summary:        "改掉舍不得用计策的仓鼠病，遇扎堆即交定身，单关耗时 50 分钟降到 22 分钟。",
					reasoning:      "规则核验：对比前后单关耗时与天刻消耗，心理转变真实可感，符合交流要求。",
					bestGeneration: 1,
				},
				{
					exprKey:        "e_fe5",
					summary:        "终盘全员堆到 95%+ 命中配飞兵再移动降方差，青狮最后三章禁天刻一遍过。",
					reasoning:      "规则核验：以禁悔棋一遍过实录并跨图呼应控位理念收尾，符合交流要求。",
					bestGeneration: 2,
				},
			},
			hoursAgo: 158,
		},

		// ── 图 6：《密特罗德：生存恐惧》与银河城节奏（1 定义型 + 1 交流型） ──
		{
			key:         "p_mt_define",
			graphKey:    "g_metroid",
			authorKey:   "zhouhe",
			kind:        "define",
			title:       "初见《密特罗德：生存恐惧》总觉得地图绕或 Boss 太痛，最有效的上手破局法是什么？",
			ruleText:    "须结合具体区域或 Boss 名称，描述你通过地形视觉线索或前摇观察把卡关变成稳定通关的具体步骤。",
			bestExprKey: "e_mt2",
			bestGen:     2,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_mt1",
					summary:        "关图标实测阿尔塔利亚到卡塔里斯，证实顺着单向通道与新能力锁死动线即可零迷路，成第 1 代最佳。",
					reasoning:      "1. 规则核验：结合蜘蛛磁铁/幻影斗篷具体节点说明无文字引导，合规。\n2. 演进判定：首条合规回答。",
					bestGeneration: 1,
				},
				{
					exprKey:         "e_mt2",
					summary:         "乌鸦喙 5 连败后改为两轮不开枪纯读「白光闪点与落点」，第 8 把近无伤通关，晋升第 2 代最佳。",
					reasoning:       "1. 规则核验：具体 Boss 轮次复盘清晰，可直接照搬到全流程 Boss 战。\n2. 对比前代最佳：在地图顺畅探索之上，直接攻克新人劝退率最高的高伤 Boss 墙。",
					bestGeneration:  2,
					comparedBestKey: "e_mt1",
				},
			},
			hoursAgo: 208,
		},
		{
			key:         "p_mt_discuss",
			graphKey:    "g_metroid",
			authorKey:   "chenyu",
			kind:        "discuss",
			title:       "E.M.M.I. 压迫感追逐与二周目跳关彩蛋里，哪次经历最让你拍案叫绝？",
			ruleText:    "交流型问题：分享你在 E.M.M.I. 巡逻区稳定脱身或尝试早期拿物序列破坏时的惊艳瞬间。",
			bestExprKey: "e_mt4",
			bestGen:     2,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_mt3",
					summary:        "实测 20 次放弃赌极限弹反（3/20），改用高台绕圈+贴墙隐身 18/20 稳脱身。",
					reasoning:      "规则核验：20 次对照数据说服力强，逃生路线清晰实用，符合交流要求。",
					bestGeneration: 1,
				},
				{
					exprKey:        "e_mt4",
					summary:        "二周目早期拿炸弹触发克雷德钻肚皮隐藏击杀动画，盛赞官方埋下的序列破坏彩蛋。",
					reasoning:      "规则核验：实玩还原隐藏演出细节，展现银河城二周目深度魅力，符合交流要求。",
					bestGeneration: 2,
				},
			},
			hoursAgo: 146,
		},
	}
}

func idealSeedPrivateTags() []seedPrivateTagSpec {
	return []seedPrivateTagSpec{
		// 乔的私有标签（跨 6 张 Switch 游戏图，适合立即体验 #标签 搜索引用）
		{userKey: "qiao", exprKey: "e_od1", tags: []string{"跳帽手感", "新手必看"}},
		{userKey: "qiao", exprKey: "e_od2", tags: []string{"拿月路线"}},
		{userKey: "qiao", exprKey: "e_od3", tags: []string{"箱庭设计", "任天堂引导"}},
		{userKey: "qiao", exprKey: "e_od4", tags: []string{"反例警醒", "新手必看"}},
		{userKey: "qiao", exprKey: "e_od5", tags: []string{"跳帽手感", "拿月路线"}},
		{userKey: "qiao", exprKey: "e_od7", tags: []string{"箱庭设计", "跨作对比"}},
		{userKey: "qiao", exprKey: "e_zd1", tags: []string{"新手必看", "任天堂引导"}},
		{userKey: "qiao", exprKey: "e_zd6", tags: []string{"拿月路线", "开图节奏"}},
		{userKey: "qiao", exprKey: "e_sp1", tags: []string{"手感调校"}},
		{userKey: "qiao", exprKey: "e_sp4", tags: []string{"反例警醒", "鲑鱼跑"}},
		{userKey: "qiao", exprKey: "e_sp5", tags: []string{"鲑鱼跑"}},
		{userKey: "qiao", exprKey: "e_mk3", tags: []string{"反例警醒", "配车实测"}},
		{userKey: "qiao", exprKey: "e_mk4", tags: []string{"配车实测"}},
		{userKey: "qiao", exprKey: "e_mt1", tags: []string{"任天堂引导", "跨作对比"}},
		{userKey: "qiao", exprKey: "e_mt4", tags: []string{"跨作对比", "待二周目测"}},

		// 喵酱不熬夜的私有标签（独立隔离，仅本人可见）
		{userKey: "miao", exprKey: "e_od3", tags: []string{"视觉引导", "关卡拆解"}},
		{userKey: "miao", exprKey: "e_od7", tags: []string{"关卡拆解"}},
		{userKey: "miao", exprKey: "e_zd1", tags: []string{"海拉鲁开荒", "视觉引导"}},
		{userKey: "miao", exprKey: "e_zd2", tags: []string{"左纳乌逃课"}},
		{userKey: "miao", exprKey: "e_zd4", tags: []string{"海拉鲁开荒", "避坑提醒"}},
		{userKey: "miao", exprKey: "e_zd6", tags: []string{"海拉鲁开荒", "左纳乌逃课"}},
		{userKey: "miao", exprKey: "e_fe4", tags: []string{"避坑提醒"}},
		{userKey: "miao", exprKey: "e_mt1", tags: []string{"视觉引导", "关卡拆解"}},
	}
}

func idealSeedHighlights() map[string][]string {
	return map[string][]string{
		"qiao":    {"e_od5", "e_od1", "e_sp5", "e_mk6"},
		"miao":    {"e_zd6", "e_od3", "e_zd1"},
		"shenyan": {"e_sp1", "e_od7", "e_zd5"},
		"linjian": {"e_fe1", "e_fe5", "e_zd7"},
		"ache":    {"e_mk4", "e_mk1", "e_sp2"},
		"bailu":   {"e_od8", "e_mk5", "e_fe3"},
		"zhouhe":  {"e_mt1", "e_zd2", "e_sp6"},
		"luwei":   {"e_od4", "e_mk3", "e_fe4"},
		"chenyu":  {"e_od2", "e_mt2", "e_sp4"},
		"zhixia":  {"e_zd3", "e_fe2"},
		"gubei":   {"e_mk2", "e_zd4", "e_mt3"},
		"xiaoman": {"e_od6", "e_sp3", "e_mt4"},
	}
}
