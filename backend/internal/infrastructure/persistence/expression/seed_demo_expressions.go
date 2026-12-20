package expression

import "github.com/singaurora/exec-graph/backend/internal/shared/constants"

type seedChatTurn struct {
	user string
	ai   string
}

type seedCiteSpec struct {
	sourceKey string
	stance    string
	opinion   string
}

type seedExprSpec struct {
	key                 string
	graphKey            string
	authorKey           string
	title               string
	markdown            string
	actionKeys          []string
	cites               []seedCiteSpec
	problemKey          string
	problemRuleFeedback string
	turns               []seedChatTurn
	hoursAgo            int
}

func idealSeedExpressions() []seedExprSpec {
	const selfOpinion = constants.SelfCitationFixedOpinion
	return []seedExprSpec{
		// ══════════════════════════════════════════════════════════════
		// 图 1：《超级马里奥：奥德赛》探索与操作（g_odyssey · 8 篇）
		// ══════════════════════════════════════════════════════════════
		{
			key:                 "e_od1",
			graphKey:            "g_odyssey",
			authorKey:           "qiao",
			title:               "奥德赛练跳帽别直接抄速通连招，先练熟「按住 Y + ZL+Y 飞扑踩帽」",
			markdown:            "在都市国广场做了 30 次对照实测可以确认：**决定奥德赛动作上限的分水岭不是花哨的远距甩帽，而是能不能稳定接出第一下飞扑踩帽。**\n\n- 新手一上来直接练「甩帽→空停→飞扑→踩帽→二次飞扑」，30 次仅成功 9 次，多数死在松开 Y 键过早导致帽子飞回；\n- 先把目标缩窄到「跳起掷帽按住 Y 不放 → ZL+Y 飞扑踩帽」，15 分钟后成功率涨到 **27/30**，已经能轻松搞定 95% 的跨平台月亮。",
			actionKeys:          []string{"a_qiao_cap_dive"},
			problemKey:          "p_od_define",
			problemRuleFeedback: "已附带都市国广场 30 次按键派生成功率实测（9/30 对比 27/30），清楚区分练招阶段，符合问题规则。",
			turns: []seedChatTurn{
				{"整理我在都市国广场做的 30 次跳帽实测，别吹速通，重点写新手先把「按住 Y + 飞扑踩帽」练稳就行。", "已根据你的 30 次实测记录提炼核心结论：突出按住 Y 不放的关键肌肉记忆，以及 9/30 提升到 27/30 的对照数据。"},
				{"顺手核对下问题规则，确认拿去回答定义型问题够清晰。", "已核对：包含明确地点、按键派生与实测成功率，满足问题规则。"},
			},
			hoursAgo: 230,
		},
		{
			key:        "e_od2",
			graphKey:   "g_odyssey",
			authorKey:  "chenyu",
			title:      "沙之国开荒 8 分钟稳收 12 月：顺着高点视线绕一圈，零回头路",
			markdown:   "认可先练稳基础飞扑踩帽的节奏，但在沙之国这类大地图里，**比单次操作更影响开荒爽感的是观察高点与顺时针拿月动线**。\n\n从阿炽尼亚镇出发，按「屋顶音符 → 望远镜看飞鸟 → 塔楼附身莫埃 → 倒金字塔外圈传送管」顺时针绕圈，全程零高级跳帽、实测 **7 分 52 秒** 稳拿 12 颗月亮并顺手开出 3 面传送旗。",
			actionKeys: []string{"a_chenyu_sand_route"},
			cites: []seedCiteSpec{
				{sourceKey: "e_od1", stance: "adopt", opinion: "认可基础跳帽飞扑足够实用，但在沙之国大箱庭里补上顺时针高点动线能大幅减少瞎逛"},
			},
			problemKey:          "p_od_define",
			problemRuleFeedback: "给出沙之国阿炽尼亚镇起点的具体路线、7 分 52 秒计时与 12 月产出，全程零高级连招，符合规则。",
			turns: []seedChatTurn{
				{"承接乔那篇跳帽实测，补上我沙之国 7 分 52 秒 12 月的顺时针开荒动线。", "已衔接前提引用，重点呈现零高级跳帽、零回头路的高点观察顺序与计时结果。"},
			},
			hoursAgo: 212,
		},
		{
			key:        "e_od3",
			graphKey:   "g_odyssey",
			authorKey:  "miao",
			title:      "都市国屋顶与电线滑行：任天堂靠「一根亮黄电线+音效」省掉整屏教程",
			markdown:   "把乔的基础派生与陈屿的高点动线放进都市国前 20 分钟会发现，**奥德赛最迷人的地方在于它几乎不弹教学弹窗，全靠场景视觉与音效牵着你走**。\n\n抬头是显眼的高楼屋顶，脚边是亮黄色电线，扔帽附身瞬间响起清脆电流声，玩家不用翻攻略就会自然沿着楼顶一路探索完半座纽敦市。",
			actionKeys: []string{"a_miao_landmark"},
			cites: []seedCiteSpec{
				{sourceKey: "e_od1", stance: "adopt", opinion: "基础跳帽与屋顶电线组合起来，不需要复杂连招就能把都市国纵深感玩出来"},
				{sourceKey: "e_od2", stance: "adopt", opinion: "顺着高点绕圈之所以自然，背后正是任天堂把视觉地标埋进了建筑轮廓里"},
			},
			problemKey:          "p_od_discuss",
			problemRuleFeedback: "结合都市国前 20 分钟实玩观察，具体拆解亮黄电线与音效如何替代文字教程，符合交流型要求。",
			turns: []seedChatTurn{
				{"引用乔和陈屿两篇观点，聊聊都市国电线和高楼轮廓怎么让我完全不看攻略也能玩得很顺。", "已整理两处前提引用，突出视觉地标与声音反馈协同的无文字箱庭引导。"},
			},
			hoursAgo: 198,
		},
		{
			key:        "e_od4",
			graphKey:   "g_odyssey",
			authorKey:  "luwei",
			title:      "速通视频里的远距甩帽二段跳对普通玩家反而是负优化，主线根本用不上",
			markdown:   "针对不少攻略把跳帽派生态度和拿月效率直接划等号，实测普通玩家跟着视频死磕远距甩帽二段跳：**练了 1 小时掉崖 24 次，而旁边用任天堂预留的附身怪物 5 秒就稳稳过去了。**\n\n跳帽派生是锦上添花的自由度，不是主线门槛；把速通逃课当成新手必学清单，只会徒增挫败感。",
			actionKeys: []string{"a_luwei_anti_meta"},
			cites: []seedCiteSpec{
				{sourceKey: "e_od1", stance: "doubt", opinion: "质疑新手阶段就需要专程停下来练跳帽派生：实测主线绝大多数平台靠附身更稳更快"},
				{sourceKey: "e_od2", stance: "doubt", opinion: "开荒期过早照抄计时拿月路线容易变成打卡清单，反而错过随手探索箱庭的乐趣"},
			},
			problemKey:          "p_od_define",
			problemRuleFeedback: "以 1 小时掉崖 24 次对比附身 5 秒过关的实测反证，精准划出速通技巧对普通玩家的失效边界，符合规则。",
			turns: []seedChatTurn{
				{"我要质疑乔和陈屿的做法：普通玩家根本没必要一上来就练跳帽或者照表拿月，用我掉崖 24 次的抽样写清楚边界。", "已将两条引用设为质疑并聚焦「主线开荒 vs 进阶技巧」分界线，语气克制、以实测结果说话。"},
			},
			hoursAgo: 182,
		},
		{
			key:        "e_od5",
			graphKey:   "g_odyssey",
			authorKey:  "qiao",
			title:      "奥德赛分阶段上手方案：主线靠高点与附身保底，月亮背面再上飞扑踩帽",
			markdown:   "吸收陆微关于普通玩家别死磕跳帽的提醒，重开新档完整复盘主线 14 王国与月亮背面后，更清晰的结论是**按游玩阶段切换策略**：\n\n1. **主线与轻度探索**：优先顺着高点地标与周边附身生物拿月，几乎零操作挫败；\n2. **沙之国无帽关与月亮背面**：换成 Pro 手柄并用基础「按住 Y + 飞扑踩帽」处理长跨度平台，失误率比掌机 Joy-Con 降一半。",
			actionKeys: []string{"a_qiao_darkside", "a_qiao_pro_pad"},
			cites: []seedCiteSpec{
				{sourceKey: "e_od1", stance: "adopt", opinion: selfOpinion},
				{sourceKey: "e_od2", stance: "adopt", opinion: "保留高点观察与传送旗串联思路，作为主线大地图不迷路的参考"},
				{sourceKey: "e_od4", stance: "adopt", opinion: "认可主线阶段附身优先的边界提醒，把跳帽练习延后到无帽挑战与月亮背面更合理"},
			},
			problemKey:          "p_od_define",
			problemRuleFeedback: "基于主线 14 王国与月亮背面全流程复盘及 Pro 手柄对比，清晰划分两阶段操作门槛，形成完整方案。",
			turns: []seedChatTurn{
				{"陆微的反例很有道理，我要延续自己第一篇并吸收她和陈屿的观点，把主线和月亮背面拆成两个阶段来推荐。", "已整合三条引用，明确划分「主线附身保底」与「月亮背面基础飞扑踩帽+Pro 手柄」两阶段方案。"},
			},
			hoursAgo: 164,
		},
		{
			key:        "e_od6",
			graphKey:   "g_odyssey",
			authorKey:  "xiaoman",
			title:      "森之国与海之国最上头的不是拿月速度，是附身不同生物后的视角反差",
			markdown:   "放慢节奏把森之国和海之国的可附身生物全试了一遍，最让人会心一笑的是**每次附身都像瞬间换了一款小游戏**。\n\n附身拉伸洋葱脚把镜头一路顶上树冠，附身喷水章鱼浮在海面俯瞰整座玻璃球广场，这种靠机制本身制造的新鲜感，比刷满 999 颗月亮更让人记住。",
			actionKeys: []string{"a_xiaoman_capture"},
			cites: []seedCiteSpec{
				{sourceKey: "e_od3", stance: "adopt", opinion: "呼应都市国电线引导的观察，森之国与海之国同样靠附身后的视角变化自然暴露隐藏路线"},
			},
			problemKey:          "p_od_discuss",
			problemRuleFeedback: "结合森之国拉伸洋葱脚与海之国喷水章鱼的实玩细节，生动呈现箱庭设计魅力，符合交流型问题。",
			turns: []seedChatTurn{
				{"承接喵酱聊都市国那篇，写写我在森之国和海之国反复附身洋葱脚和喷水章鱼的惊喜体验。", "已紧扣附身后的视角反差与隐藏路线发现过程生成观点，保留轻松克制的实玩口吻。"},
			},
			hoursAgo: 146,
		},
		{
			key:        "e_od7",
			graphKey:   "g_odyssey",
			authorKey:  "shenyan",
			title:      "从都市国到海拉鲁：任天堂关卡的共同秘密是「先给安全实验田，再拉难度」",
			markdown:   "把《奥德赛》和《旷野之息》前 30 分钟放一起拆解会发现，两作看似一箱庭一开放世界，底层教学结构却高度一致：\n\n- 奥德赛每个新附身旁边都摆着零惩罚的练习台阶；\n- 塞尔达每座神庙第一间房只教单一物理规则，第二间才叠加变体。\n\n**玩家觉得“一上手就懂”，本质是任天堂把试错成本压到了零。**",
			actionKeys: []string{"a_shenyan_safe_room"},
			cites: []seedCiteSpec{
				{sourceKey: "e_od3", stance: "adopt", opinion: "都市国电线不仅是视觉引导，更是在零掉落惩罚的屋顶上给足了安全练习空间"},
				{sourceKey: "e_od6", stance: "adopt", opinion: "森之国和海之国新附身生物周边同样布置了无压力试玩区，让视角切换变成享受而非负担"},
				{sourceKey: "e_zd1", stance: "adopt", opinion: "跨作对比可见，旷野之息初始台地先靠精力与安全坡道建立直觉，与奥德赛思路一脉相承"},
			},
			problemKey:          "p_od_discuss",
			problemRuleFeedback: "跨图对比奥德赛附身试玩区与塞尔达神庙双房间结构，提炼出零惩罚安全实验田共性，符合交流型规则。",
			turns: []seedChatTurn{
				{"把喵酱的都市国、小满的附身，再跨图引用喵酱在塞尔达那边的初始台地观点，总结一下任天堂的安全实验田设计。", "已串联三条含跨图引文的前提，对比箱庭与神庙的前置零惩罚试错结构。"},
			},
			hoursAgo: 122,
		},
		{
			key:        "e_od8",
			graphKey:   "g_odyssey",
			authorKey:  "bailu",
			title:      "手残党过奥德赛暗月的防劝退心法：关掉甩手柄执念，稳打基础三段跳",
			markdown:   "平时几乎不碰高难动作游戏，之前跟着视频甩 Joy-Con 体感老误触旋转，反倒屡屡踩空。\n\n换回 Pro 手柄老老实实只用「三段跳 + 一次基础飞扑踩帽」，配合像《生存恐惧》那样先观察机关节奏再起跳的习惯，暗月关虽死了 9 次但 **35 分钟稳稳通关**。",
			actionKeys: []string{"a_bailu_odyssey_chill"},
			cites: []seedCiteSpec{
				{sourceKey: "e_od4", stance: "adopt", opinion: "非常认同普通玩家别碰高难速通花活，放弃体感甩帽后操作稳定性立刻上来"},
				{sourceKey: "e_od5", stance: "adopt", opinion: "实测分阶段方案确实管用：暗月关换 Pro 手柄只练熟基础飞扑就够用"},
				{sourceKey: "e_mt1", stance: "adopt", opinion: "跨作借鉴生存恐惧“先看清地形节拍再出手”的节奏感，在暗月长流程里特别稳心态"},
			},
			problemKey:          "p_od_discuss",
			problemRuleFeedback: "记录轻度手残玩家放弃体感改用 Pro 手柄 35 分钟通关暗月（9 死）的真实过程，符合交流型规则。",
			turns: []seedChatTurn{
				{"结合陆微和乔的建议，再跨图引一下周禾聊生存恐惧地形节奏那篇，写给同样手残想过暗月的朋友。", "已保留你的 9 死 35 分钟通关实录，突出放下体感执念与观察节拍的防劝退心法。"},
			},
			hoursAgo: 112,
		},

		// ══════════════════════════════════════════════════════════════
		// 图 2：《塞尔达传说：旷野与王国》机制复盘（g_zelda · 7 篇）
		// ══════════════════════════════════════════════════════════════
		{
			key:                 "e_zd1",
			graphKey:            "g_zelda",
			authorKey:           "miao",
			title:               "旷野之息前 6 小时先换两格精力再补心心，探索半径直接翻倍",
			markdown:            "开双档各跑前 6 小时对照测试后，前期升级优先级非常明确：**先用前 8 颗试炼通过证换两格精力，血量靠烤苹果和榴莲料理兜底。**\n\n- 先换心之容器的存档，爬塔滑翔屡屡差一口气摔落，6 小时仅开出 3 座塔、11 座神庙；\n- 先换两格精力后，借助高耸三角地标直线滑翔推进，同时间开出 **5 座塔、19 座神庙**，探索流畅度完全不同。",
			actionKeys:          []string{"a_miao_stamina", "a_miao_landmark"},
			problemKey:          "p_zd_define",
			problemRuleFeedback: "包含双档前 6 小时对照（3 塔 11 神庙 vs 5 塔 19 神庙）及补血替代方案，边界明确，符合规则。",
			turns: []seedChatTurn{
				{"整理我旷野之息双档前 6 小时先换精力还是先换心的实测，带上烤苹果兜底和三角地标滑翔体验。", "已用双档开塔与开神庙数据突出「前期精力优先、料理补血」的核心结论。"},
			},
			hoursAgo: 226,
		},
		{
			key:        "e_zd2",
			graphKey:   "g_zelda",
			authorKey:  "zhouhe",
			title:      "王国之泪「双风扇+操纵杆」马克二号：9 矿石覆盖 85% 空岛与地底地形",
			markdown:   "在《旷野之息》前期精力探索思路之上，《王国之泪》把垂直与跨海移动的性价比压缩到了极致：\n\n用 2 个风扇呈 45 度角前后粘在操纵杆两端保存蓝图，每次召唤仅耗 **9 块左纳乌矿石**，耗电远低于四轮车和热气球，只要首次粘合对准中轴，空岛跳岛和地底跨坡基本一机通吃。",
			actionKeys: []string{"a_zhouhe_mk2"},
			cites: []seedCiteSpec{
				{sourceKey: "e_zd1", stance: "adopt", opinion: "延续前期优先拉大探索半径的思路，在王国之泪中极简双风扇飞车是成本最低的移动解"},
			},
			problemKey:          "p_zd_define",
			problemRuleFeedback: "给出马克二号装配角度、9 矿石蓝图成本与耗电对比，实测可复现，符合问题规则。",
			turns: []seedChatTurn{
				{"承接喵酱的精力开荒观点，写写我在王国之泪实测 5 轮的 9 矿石马克二号极简飞车。", "已衔接前作探索半径思路，突出 9 矿石低成本、中轴对齐细节与续航优势。"},
			},
			hoursAgo: 208,
		},
		{
			key:        "e_zd3",
			graphKey:   "g_zelda",
			authorKey:  "zhixia",
			title:      "治好海拉鲁仓鼠病：把白银角立刻装长枪平推，素材反而越打越富",
			markdown:   "很多玩家怕武器碎掉，一直把高攻余料囤在包里舍不得用。连续 10 小时对照记录显示：**省高攻素材其实是最亏的玩法。**\n\n用低攻武器磨怪反而多消耗 3 倍盾牌和料理；直接把白银波克布林角装在长枪上快速清空怪物营地，单场掉落的高阶素材比消耗多出 **40%**，越敢用越不缺武器。",
			actionKeys: []string{"a_zhixia_fuse_use"},
			cites: []seedCiteSpec{
				{sourceKey: "e_zd1", stance: "adopt", opinion: "前期省心心靠料理兜底、武器大胆余料建造速战速决，本质都是降低探索摩擦"},
			},
			problemKey:          "p_zd_discuss",
			problemRuleFeedback: "提供 10 小时武器消耗与营地素材净增 40% 的实玩对照，直接破除仓鼠病误区，符合交流型规则。",
			turns: []seedChatTurn{
				{"接喵酱那篇降低探索摩擦的思路，写我 10 小时把白银角即刷即用反而素材净增 40% 的记录。", "已用对比数据呈现「省武器反亏盾和料理，大胆余料越打越富」的清晰结论。"},
			},
			hoursAgo: 188,
		},
		{
			key:        "e_zd4",
			graphKey:   "g_zelda",
			authorKey:  "gubei",
			title:      "质疑前期无脑开马克二号刷地底：跳过地面神庙对应规律，后期补图累三倍",
			markdown:   "马克二号确实省事，但我亲身踩过一个大坑：**前期全靠飞车在地底盲飞开树根、地面神庙只开了不到 30 座，结果后期找漏掉的洞窟与神庙反复切图核对，白白多花近 8 小时。**\n\n极简飞车适合拿来解决已知坐标的最后一段路，不适合在前期直接替代地面徒步探索。",
			actionKeys: []string{"a_gubei_depths_miss"},
			cites: []seedCiteSpec{
				{sourceKey: "e_zd1", stance: "adopt", opinion: "赞同前期靠精力徒步与滑翔建立对海拉鲁地形的真实空间记忆"},
				{sourceKey: "e_zd2", stance: "doubt", opinion: "质疑前期过度依赖马克二号直冲地底：会破坏地面神庙与地底树根的互查节奏，后期补图耗时翻倍"},
			},
			problemKey:          "p_zd_define",
			problemRuleFeedback: "以地底盲飞导致后期多花 8 小时补图的真实踩坑，准确界定了马克二号的阶段边界，符合规则。",
			turns: []seedChatTurn{
				{"我要质疑周禾那篇马克二号推荐，前期光顾着飞地底真会把地面节奏搞乱，我后期补图多花了 8 小时。", "已将周禾的观点设为质疑，保留马克二号的省矿优点，同时清晰标出前期盲飞地底的失效边界。"},
			},
			hoursAgo: 170,
		},
		{
			key:        "e_zd5",
			graphKey:   "g_zelda",
			authorKey:  "shenyan",
			title:      "打人马别死背林克时间帧数，用「+2.0 陀螺仪微调弓箭爆头」容错高得多",
			markdown:   "很多人打白银人马总卡在林克时间闪避时机，但把《斯普拉遁 3》里校准好的**右摇杆大转向 + 陀螺仪最后 15 度微调**搬来拉弓，门槛立刻下降一大截。\n\n中距离起跳林克时间用陀螺仪点射下巴硬直、骑背输出不掉武器耐久，实测 10 箭稳中 8 箭，手残党也能稳定无伤刷人马。",
			actionKeys: []string{"a_shenyan_gyro"},
			cites: []seedCiteSpec{
				{sourceKey: "e_zd2", stance: "adopt", opinion: "开马克二号快速抵达地底竞技场后，用陀螺仪弓箭爆头能把刷人马效率拉到最高"},
				{sourceKey: "e_sp1", stance: "adopt", opinion: selfOpinion},
			},
			problemKey:          "p_zd_discuss",
			problemRuleFeedback: "跨作复用陀螺仪校准实测（10 箭中 8 箭）对比纯背闪避帧数，操作可复制，符合交流型规则。",
			turns: []seedChatTurn{
				{"延续我自己斯普拉遁那篇陀螺仪校准，顺带引用周禾的马克二号，聊聊打人马用陀螺仪点爆头比硬背闪避稳得多。", "已按自引延续规范衔接斯普拉遁校准数据，突出骑背省耐久与 10 中 8 的高容错打法。"},
			},
			hoursAgo: 148,
		},
		{
			key:        "e_zd6",
			graphKey:   "g_zelda",
			authorKey:  "miao",
			title:      "海拉鲁平衡开荒公式：地面按地标徒步开神庙，地底用马克二号对照直飞树根",
			markdown:   "吸收周禾的 9 矿石飞车效率与顾北的补图踩坑教训，实测出一套兼顾探索感与效率的**地面—地底联动节奏**：\n\n1. 地面阶段坚持先换精力、靠三角地标徒步开出 16 座神庙，完整体验沿途洞窟与神庙；\n2. 下地底后直接把地面神庙切到小地图参照，开马克二号逐一点亮对应坐标，**42 分钟稳开 14 棵破魔之根**且零迷路。",
			actionKeys: []string{"a_miao_depths_sync"},
			cites: []seedCiteSpec{
				{sourceKey: "e_zd1", stance: "adopt", opinion: selfOpinion},
				{sourceKey: "e_zd2", stance: "adopt", opinion: "把 9 矿石马克二号精准用在漆黑地底的定点连线，扬长避短"},
				{sourceKey: "e_zd4", stance: "adopt", opinion: "采纳避免前期盲飞地底的提醒，先完成地面神庙标注再下地底直飞树根"},
			},
			problemKey:          "p_zd_define",
			problemRuleFeedback: "整合双作探索经验，用 42 分钟点亮 14 棵树根的联动实录完整化解效率与探索感的冲突，符合规则。",
			turns: []seedChatTurn{
				{"把我自己第一篇、周禾的飞车和顾北的踩坑收束成一套标准流程：先地面徒步标点，再地底飞车点根。", "已整合三条引用并用你的 16 神庙→42 分钟 14 树根实测形成闭环定义型回答。"},
			},
			hoursAgo: 118,
		},
		{
			key:        "e_zd7",
			graphKey:   "g_zelda",
			authorKey:  "linjian",
			title:      "神庙逃课其实也是被设计出来的：火箭盾与倒转乾坤通关同样顺滑",
			markdown:   "专门挑了 12 座机械神庙不用标准解重打，结果有 **9 座** 靠火箭盾起飞或倒转乾坤做电梯稳稳过关，终点触发零卡死。\n\n就像《奥德赛》都市国允许玩家用自己喜欢的路径爬楼一样，任天堂给的不是唯一标准答案，而是一套经得起折腾的物理规则底座。",
			actionKeys: []string{"a_linjian_shrine_creative"},
			cites: []seedCiteSpec{
				{sourceKey: "e_zd3", stance: "adopt", opinion: "敢把火箭和盾牌随手组合消耗，才能体会神庙多解法的真正乐趣"},
				{sourceKey: "e_zd5", stance: "adopt", opinion: "无论是弓箭陀螺仪还是火箭盾，都在鼓励玩家寻找最顺手的解法而不是死背套路"},
				{sourceKey: "e_od3", stance: "adopt", opinion: "跨作对比可见，从奥德赛都市国到王国神庙，任天堂始终把“允许创意破关”当核心体验"},
			},
			problemKey:          "p_zd_discuss",
			problemRuleFeedback: "以 12 座神庙 9 座火箭盾/倒转乾坤破关实测支撑设计观察，跨图衔接奥德赛，符合交流型规则。",
			turns: []seedChatTurn{
				{"引用许知夏的别囤素材、沈砚的找顺手解法，再跨图引喵酱的奥德赛都市国，写写我 12 座神庙故意逃课的体验。", "已串联三处引用，把 9/12 逃课零卡死的实测上升为对统一物理底座的观察。"},
			},
			hoursAgo: 88,
		},

		// ══════════════════════════════════════════════════════════════
		// 图 3：《斯普拉遁 3》对战武器与鲑鱼跑（g_splatoon · 6 篇）
		// ══════════════════════════════════════════════════════════════
		{
			key:                 "e_sp1",
			graphKey:            "g_splatoon",
			authorKey:           "shenyan",
			title:               "斯普拉遁 3 陀螺仪别抄职业哥 +5：新手从 +1.5 到 +2.5 渐进跟枪稳得多",
			markdown:            "试射场与实战录屏对照可以确认：**盲目拉满 +5 灵敏度是新手跟枪飘、手腕酸的头号原因。**\n\n- 照抄高玩 +5 档位时，微小抖动就会让准星越过目标，中距对枪命中掉到 42%；\n- 调回 **+2.0 档位**，确立「右摇杆管大视角转身 + 手腕陀螺仪只管最后 15 度微调」，跟枪命中直接回到 **68%**。",
			actionKeys:          []string{"a_shenyan_gyro"},
			problemKey:          "p_sp_define",
			problemRuleFeedback: "提供 +5 与 +2.0 档位实测命中率对比（42% vs 68%）及摇杆/手腕分工方法，符合问题规则。",
			turns: []seedChatTurn{
				{"把我在试射场测的 +5 和 +2.0 灵敏度命中率对比写清楚，提醒新人别照抄职业选手配置。", "已突出右摇杆大转 + 陀螺仪微调分工，并用 42% 到 68% 实测数据支撑结论。"},
			},
			hoursAgo: 220,
		},
		{
			key:        "e_sp2",
			graphKey:   "g_splatoon",
			authorKey:  "ache",
			title:      "鲑鱼跑传说保分第一条铁律：把铁板、鼹鼠和蛇鱼放回篮筐 3 秒内再杀",
			markdown:   "跟枪稳下来之后，野排鲑鱼跑上传说最常见的翻车点是**见怪就冲去水边打，把金蛋全丢在离篮筐半张图外**。\n\n对比 20 局野排搬蛋数据：放任铁板、鼹鼠和蛇鱼游到篮筐 3 秒距离内再集火秒杀，单波轻松超额 **8~12 枚金蛋**，不用拿命往海边搬。",
			actionKeys: []string{"a_ache_salmon_lure"},
			cites: []seedCiteSpec{
				{sourceKey: "e_sp1", stance: "adopt", opinion: "校准好稳健陀螺仪后，在篮筐附近近距快速点杀鼹鼠与铁板的效率会明显提升"},
			},
			problemKey:          "p_sp_define",
			problemRuleFeedback: "以 20 局野排对照与单波超额 8~12 枚金蛋实录说明引怪价值，明确指出可引 Boss 名单，符合规则。",
			turns: []seedChatTurn{
				{"引用沈砚的陀螺仪基础，结合我 20 局野排搬蛋记录，强调传说局一定要先把可引 Boss 拉回篮筐。", "已承接稳健跟枪前提，具体列出铁板/鼹鼠/蛇鱼与 8~12 枚超额金蛋对比。"},
			},
			hoursAgo: 194,
		},
		{
			key:        "e_sp3",
			graphKey:   "g_splatoon",
			authorKey:  "xiaoman",
			title:      "涂地模式新手别死磕 4K 狙：拿小绿或 52 加仑打「补涂+二打一」胜率飙升",
			markdown:   "刚入坑硬练 4K 狙连跪 11 局，不仅涂地垫底还老被绕后切掉。\n\n听劝把灵敏度调稳后改拿小绿和 52 加仑，每局只盯三件事：**补满脚下退路墨水 → 看小地图找正在对枪的队友 → 从侧面补两枪二打一**，接下来 20 局胜率直接拉到 **65%**，玩起来解压多了。",
			actionKeys: []string{"a_xiaoman_splat_newbie"},
			cites: []seedCiteSpec{
				{sourceKey: "e_sp1", stance: "adopt", opinion: "把陀螺仪降到 +2.0 后，小绿和 52 加仑的中近距补枪手感一下就顺了"},
			},
			problemKey:          "p_sp_discuss",
			problemRuleFeedback: "结合 4K 狙连跪 11 局与转小绿/52 加仑 20 局 65% 胜率对比，给出新手可立刻照做的协作动作。",
			turns: []seedChatTurn{
				{"承接沈砚降灵敏度的建议，分享我从 4K 狙连跪 11 局改打小绿二打一胜率到 65% 的真实经历。", "已提炼三步易执行的新手涂地动作，保留真实胜率反差。"},
			},
			hoursAgo: 176,
		},
		{
			key:        "e_sp4",
			graphKey:   "g_splatoon",
			authorKey:  "chenyu",
			title:      "质疑鲑鱼跑一味守篮：海边同刷双高塔加垫肩飞鱼时，不交大招强拆必团灭",
			markdown:   "回放近两周 18 局传说段位团灭录像发现：**其中 11 局并不是死在蛋不够，而是全队教条式守篮筐，放任海边同时刷出两座高塔和垫肩飞鱼。**\n\n25 秒内全图就会被激光和追踪导弹锁死；改成一看到海边双塔立刻交大招强拆后，同波次生还率从 **38% 升到 81%**。",
			actionKeys: []string{"a_chenyu_shore_wipe"},
			cites: []seedCiteSpec{
				{sourceKey: "e_sp1", stance: "adopt", opinion: "稳健的瞄准基本功同样适合中远距离快速点掉高塔锅层"},
				{sourceKey: "e_sp2", stance: "doubt", opinion: "质疑无差别守篮引怪：高塔与垫肩飞鱼不会靠近篮筐，放任双刷会直接引发全图激光导弹团灭"},
			},
			problemKey:          "p_sp_define",
			problemRuleFeedback: "用 18 局失败回放中 11 局海边失控与生还率 38%→81% 数据，准确补齐引怪铁律的失效边界。",
			turns: []seedChatTurn{
				{"我对阿澈那篇守篮引怪要提质疑：光守篮不管海边双高塔和飞鱼会团灭，我 18 局回放里有 11 局死在这。", "已将阿澈的引怪观点设为质疑并明确区分「可引近战怪」与「必清海边远程怪」边界。"},
			},
			hoursAgo: 156,
		},
		{
			key:        "e_sp5",
			graphKey:   "g_splatoon",
			authorKey:  "qiao",
			title:      "鲑鱼跑野排稳过分工清单：开局 15 秒先涂墙，轻武器清海边、重火力守中场",
			markdown:   "把阿澈的「近篮引怪」和陈屿的「速清海边塔鱼」合起来看，野排 12 局传说实测最稳的是**按武器机动性自动补位**：\n\n1. **倒计时 15 秒**：全员先把篮筐周边关键高墙刷满墨，被小鲑鱼包围能瞬间游墙脱身；\n2. **按武器分工**：新叶/短枪主动奔袭清海边高塔飞鱼，重火力留守中场接铁板与鼹鼠；\n3. 实测 12 局中做到这两点的 7 局全过，3 波总蛋数均值从 **78 枚涨到 104 枚**。",
			actionKeys: []string{"a_qiao_salmon_role"},
			cites: []seedCiteSpec{
				{sourceKey: "e_sp2", stance: "adopt", opinion: "保留铁板、鼹鼠拉回篮筐的核心省力原则，交由重火力队友稳定收割"},
				{sourceKey: "e_sp4", stance: "adopt", opinion: "采纳高塔与飞鱼必须第一时间清理的警戒线，明确由高机动轻武器优先出击或交特武"},
			},
			problemKey:          "p_sp_define",
			problemRuleFeedback: "基于 12 局传说野排复盘（涂墙 7 局全过、均蛋 78→104）统一了守篮与清海边的武器分工，形成完整闭环。",
			turns: []seedChatTurn{
				{"把阿澈守篮和陈屿清海边整合起来，加上我 12 局野排开局先涂墙和轻重武器分工的实测数据。", "已整合两条前提观点，输出开局涂墙 + 轻重分工的可执行野排清单。"},
			},
			hoursAgo: 130,
		},
		{
			key:        "e_sp6",
			graphKey:   "g_splatoon",
			authorKey:  "zhouhe",
			title:      "把银河城读 Boss 节奏搬进真格抢塔：看清对手大招亮光再决定前压还是拉扯",
			markdown:   "在《密特罗德：生存恐惧》练熟“先盯敌方发光前摇再交动作”后，把这个习惯带进《斯普拉遁 3》真格抢塔 15 局效果出奇地好。\n\n以前坐上塔就闷头硬刚，场均死 8.2 次；现在盯紧对面头顶发光大招与副武器落点，提前下塔拉扯再反打，**单局死亡降到 3.9 次**，推塔节奏稳得多。",
			actionKeys: []string{"a_zhouhe_telegraph"},
			cites: []seedCiteSpec{
				{sourceKey: "e_sp3", stance: "adopt", opinion: "先保命站稳并帮队友侧翼二打一，比孤身上塔换命收益高得多"},
				{sourceKey: "e_sp5", stance: "adopt", opinion: "无论打工涂墙留退路还是抢塔看前摇下塔，本质都是先保留撤离窗口"},
				{sourceKey: "e_mt2", stance: "adopt", opinion: "跨作迁移生存恐惧“纯观察闪光前摇再行动”的肌肉记忆，在快节奏 PVP 里同样管用"},
			},
			problemKey:          "p_sp_discuss",
			problemRuleFeedback: "用 15 局真格抢塔死亡数 8.2→3.9 的实录验证跨作读招习惯迁移，符合交流型规则。",
			turns: []seedChatTurn{
				{"引用小满的二打一、乔的留退路，再跨图引陈屿在生存恐惧那篇读 Boss 前摇，聊聊真格抢塔降死亡率的体验。", "已串联三处跨/同图引用，用 8.2→3.9 场均死亡数据展示读招节奏的迁移价值。"},
			},
			hoursAgo: 82,
		},

		// ══════════════════════════════════════════════════════════════
		// 图 4：《马里奥赛车 8 豪华版》配车与跑法（g_mk8 · 6 篇）
		// ══════════════════════════════════════════════════════════════
		{
			key:                 "e_mk1",
			graphKey:            "g_mk8",
			authorKey:           "ache",
			title:               "马车 8 配车别只盯面板最高速，优先拉高「迷你涡轮」弯道单圈能快 1.8 秒",
			markdown:            "在 150cc 马里奥赛道用同一走线跑 5 圈计时赛对比：\n\n- 堆满最高速的酷霸王重车单圈最佳 **1:51.6**，连续弯道充紫火偏慢；\n- 改用高迷你涡轮配车（耀西 + 熊车 + 滚轮），出弯加速和紫火时长优势巨大，单圈直接跑到 **1:49.8**，硬生生快出 1.8 秒。",
			actionKeys:          []string{"a_ache_mk8_mt"},
			problemKey:          "p_mk_define",
			problemRuleFeedback: "明确 150cc 马里奥赛道 5 圈计时对照（1:51.6 vs 1:49.8）与具体车手零件，符合规则。",
			turns: []seedChatTurn{
				{"整理我马里奥赛道 5 圈计时赛数据，说明为什么隐藏属性迷你涡轮比面板最高速更关键。", "已用 1:51.6 与 1:49.8 的同赛道对照突出迷你涡轮在多弯道图中的决定性优势。"},
			},
			hoursAgo: 216,
		},
		{
			key:        "e_mk2",
			graphKey:   "g_mk8",
			authorKey:  "gubei",
			title:      "200cc 彩虹之路不掉崖的核心不是松油门，是「漂移中轻点 B 键刹车」",
			markdown:   "认可高迷你涡轮配车在弯道的手感，但在 200cc 彩虹之路与新酷霸王城，决定你掉不掉崖的决定性操作是**刹车漂移**。\n\n连续 10 轮对照：入弯前松油门不仅没漂移火还掉崖 6 次；改为按住油门漂移的同时轻点 B 键收紧内线，**10 轮零掉崖且单圈快 4 秒**。",
			actionKeys: []string{"a_gubei_200cc_brake"},
			cites: []seedCiteSpec{
				{sourceKey: "e_mk1", stance: "adopt", opinion: "高迷你涡轮车身配合 200cc 漂移点刹，既能保住内线不飞出护栏又能不断火"},
			},
			problemKey:          "p_mk_define",
			problemRuleFeedback: "给出 200cc 彩虹之路 10 轮松油门 vs 漂移点刹的掉崖数（6 次→0 次）与 4 秒圈速差，符合规则。",
			turns: []seedChatTurn{
				{"承接阿澈的配车实测，补充我在 200cc 彩虹之路 10 轮点刹零掉崖的数据。", "已衔接高迷你涡轮前提，突出「不断油门 + 轻点 B 键收内线」的核心技巧。"},
			},
			hoursAgo: 186,
		},
		{
			key:        "e_mk3",
			graphKey:   "g_mk8",
			authorKey:  "luwei",
			title:      "反驳全场景无脑「耀西熊车」：线上 8000 分混战房里，高加速容错车名次更高",
			markdown:   "把计时赛顶配车直接搬进 12 人线上混战房是个典型误区。连续测试 20 局 150cc 线上房发现：\n\n- 偏极速/刷榜取向的配车一旦在中段吃红龟壳，重启慢、极易连续挨撞，10 局平均名次 **6.4**；\n- 改选高加速、高操控车身后，吃道具 1.2 秒内迅速回速，10 局平均名次稳在 **3.2**。",
			actionKeys: []string{"a_luwei_mk8_lobby"},
			cites: []seedCiteSpec{
				{sourceKey: "e_mk1", stance: "reject", opinion: "反驳把计时赛无道具环境的配车标准直接套用到 12 人线上混战：混战中被打断节奏后加速回复更关键"},
				{sourceKey: "e_mk2", stance: "adopt", opinion: "认可刹车漂移是 200cc 防掉崖的硬技术，无论哪套配车都必须掌握"},
			},
			problemKey:          "p_mk_define",
			problemRuleFeedback: "以 20 局线上 8000 分房平均名次对照（6.4 vs 3.2）精准反驳无道具计时赛配车的场景越界，符合规则。",
			turns: []seedChatTurn{
				{"我要反驳阿澈那套计时赛配车直接打线上房的说法，同时认可顾北的点刹技巧，用我 20 局线上名次 6.4 对比 3.2 说话。", "已将计时配车引用设为反对、点刹设为认可，精准划清「无道具刷榜」与「12 人混战」的场景边界。"},
			},
			hoursAgo: 160,
		},
		{
			key:        "e_mk4",
			graphKey:   "g_mk8",
			authorKey:  "ache",
			title:      "马车 8 双场景配车与跑法：计时冲分拉迷你涡轮，线上混战切高加速配点刹",
			markdown:   "陆微 20 局混战房的反驳很扎实，重新整理 30 局计时赛与 200cc 线上实测后，结论收束为**按场景切双套方案**：\n\n- **单人计时冲榜**：优先堆满迷你涡轮，配合极限走线抢单圈；\n- **12 人线上/200cc 混战**：切高加速高操控车身降低吃红龟壳的惩罚，叠加弯道轻点 B 键刹车漂移，前四率稳定在 **73%**。",
			actionKeys: []string{"a_ache_mk8_dual"},
			cites: []seedCiteSpec{
				{sourceKey: "e_mk1", stance: "adopt", opinion: selfOpinion},
				{sourceKey: "e_mk2", stance: "adopt", opinion: "把漂移中轻点 B 键作为 200cc 必配动作纳入最终方案"},
				{sourceKey: "e_mk3", stance: "adopt", opinion: "接受线上混战与无道具计时赛的差异，在 12 人房切回高加速容错车显著拉高前四率"},
			},
			problemKey:          "p_mk_define",
			problemRuleFeedback: "整合双场景实测与 73% 前四率数据，将迷你涡轮、高加速容错与 200cc 刹车漂移收束为完整可执行方案。",
			turns: []seedChatTurn{
				{"陆微反驳得有道理，我把计时赛和 12 人混战房拆成两套方案，结合顾北的点刹和我 30 局 73% 前四率实测收口。", "已合并三条引用，形成覆盖计时冲榜与 12 人混战的完整双场景定论。"},
			},
			hoursAgo: 134,
		},
		{
			key:        "e_mk5",
			graphKey:   "g_mk8",
			authorKey:  "bailu",
			title:      "线上马车最后半圈第 2 名比第 1 名更稳：手握红龟防蓝龟，终弯再反超",
			markdown:   "统计 15 局 150cc 线上赛最后半圈走势后发现：**整圈硬顶在第 1 名反而风险最大**——有 8 局在终点前吃蓝龟跌出前三。\n\n像《斯普拉遁 3》不孤军冒进一样，有意控在第 2 名手留一颗红龟或蘑菇，等蓝龟炸完头车再在终弯切内线反超，拿第 1 名的局数直接翻倍。",
			actionKeys: []string{"a_bailu_mk8_p2"},
			cites: []seedCiteSpec{
				{sourceKey: "e_mk2", stance: "adopt", opinion: "稳健的刹车漂移能力让你敢贴紧第 1 名车尾控位，不用怕过弯冲出赛道"},
				{sourceKey: "e_mk4", stance: "adopt", opinion: "高加速容错车身配第 2 名控位，哪怕中途擦碰也能迅速追回发力距离"},
				{sourceKey: "e_sp3", stance: "adopt", opinion: "跨作共鸣：和涂地不孤身前压一样，马车放弃表面风光抢第 1 反而更容易赢下终局"},
			},
			problemKey:          "p_mk_discuss",
			problemRuleFeedback: "基于 15 局线上赛蓝龟统计（8 局领跑翻车 vs 控第 2 名夺冠翻倍）给出清晰道具控位思路，符合交流型规则。",
			turns: []seedChatTurn{
				{"引用顾北的点刹、阿澈的混战车，再跨图呼应小满那篇涂地别冒进，写写我 15 局线上赛控第 2 名反超的体验。", "已串联三处引用，用 8 局吃蓝龟翻车数据清晰讲透控位策略。"},
			},
			hoursAgo: 102,
		},
		{
			key:        "e_mk6",
			graphKey:   "g_mk8",
			authorKey:  "qiao",
			title:      "客厅同屏带新手别教漂移：直接开「智能驾驶+轻量加速车」，三场玩嗨一整晚",
			markdown:   "如果说线上房拼的是控位与刹车漂移，那线下客厅双人/四人聚会的胜负手则是**别把硬核操作塞给第一次摸手柄的朋友**。\n\n实测给朋友单持 Joy-Con 打开智能驾驶 + 轻量高加速车，不掉崖、撞墙能秒提速，三场就能跑进前三，比讲半小时漂移原理更能让大家玩到不想散场。",
			actionKeys: []string{"a_qiao_pro_pad"},
			cites: []seedCiteSpec{
				{sourceKey: "e_mk4", stance: "adopt", opinion: "把双场景思路再往外延展一步：线下聚会场景高加速容错车的价值甚至高于线上房"},
				{sourceKey: "e_mk5", stance: "adopt", opinion: "智能驾驶帮新手保住中游排名吃好道具，也能自然体验到最后半圈反超的快乐"},
			},
			problemKey:          "p_mk_discuss",
			problemRuleFeedback: "结合客厅单持 Joy-Con 实测，给出新手三场跑进前三的聚会设置方案，补齐聚会场景视角，符合交流型规则。",
			turns: []seedChatTurn{
				{"承接阿澈双场景和白露的控位快乐，补一条客厅线下带新手直接开智能驾驶的实测建议。", "已衔接两处前提，突出轻量高加速车 + 智能驾驶对聚会氛围的提升。"},
			},
			hoursAgo: 78,
		},

		// ══════════════════════════════════════════════════════════════
		// 图 5：《火焰纹章：风花雪月》超难配队与战术（g_fe · 5 篇）
		// ══════════════════════════════════════════════════════════════
		{
			key:                 "e_fe1",
			graphKey:            "g_fe",
			authorKey:           "linjian",
			title:               "风花雪月无继承超难前五章别雨露均沾：70% 经验集中给四名核心防卡关",
			markdown:            "青狮线无继承超难打第 5 章「戈迪耶家督之乱」做了两种经验分配对照：\n\n- 10 名学员平均练级时，全员卡在 7~8 级，面对增援盗贼两刀阵亡直接卡关；\n- 把 **70% 经验集中喂给主角、级长与两名前排主力**，抢在第 5 章前升到 10 级考出中级职，稳稳扛住两轮增援零阵亡。",
			actionKeys:          []string{"a_linjian_fe_ch5"},
			problemKey:          "p_fe_define",
			problemRuleFeedback: "标明青狮无继承超难第 5 章背景，以 7~8 级卡关对比 4 核心 10 级转职零阵亡，符合规则。",
			turns: []seedChatTurn{
				{"整理我青狮无继承超难第 5 章的两种经验分配对比，强调前五章绝对不能平均练人。", "已突出 70% 经验集中与抢 10 级考中级职的关键节点，结论清晰可复现。"},
			},
			hoursAgo: 210,
		},
		{
			key:        "e_fe2",
			graphKey:   "g_fe",
			authorKey:  "zhixia",
			title:      "超难中期最稳输出不是必杀武器，是「鬼神一击 + 3 格曲射 + 计策定身」三件套",
			markdown:   "在核心主力顺利度过前五章后，第 6~10 章面对高防重甲与成群飞马，**靠概率暴击赌命风险极高**。\n\n实测全员物理手补强盗拿「鬼神一击（主动+6力）」、弓手靠 3 格曲射无伤蹭血，再配大范围计策定身封行动，零必杀武器也能每回合算死伤害稳推。",
			actionKeys: []string{"a_zhixia_fe_kit"},
			cites: []seedCiteSpec{
				{sourceKey: "e_fe1", stance: "adopt", opinion: "前五章集中经验抢到 10 级中级职，正是为了尽早拿到强盗鬼神一击与弓手曲射成型"},
			},
			problemKey:          "p_fe_define",
			problemRuleFeedback: "给出第 6~10 章具体的强盗/弓手特技与计策定身配合，全程不依赖低概率暴击，符合问题规则。",
			turns: []seedChatTurn{
				{"承接林间前五章抢 10 级转职的观点，补上第 6~10 章鬼神一击、曲射和计策定身三件套实测。", "已串联前五章铺垫，明确三件套的稳定伤害与控场价值。"},
			},
			hoursAgo: 180,
		},
		{
			key:        "e_fe3",
			graphKey:   "g_fe",
			authorKey:  "bailu",
			title:      "别把骑士团计策留到通关发霉：超难遇三人扎堆立刻交，单关耗时直接减半",
			markdown:   "一周目总怕骑士团掉耐久舍不得交计策，每关反复天刻悔棋打满 50 分钟；二周目改掉仓鼠病，只要敌方三人扎堆或魔兽破盾就立刻交范围定身：\n\n**骑士团战后在修道院几乎免费补满，单关耗时从 50 分钟降到 22 分钟，天刻次数省下一半以上。**",
			actionKeys: []string{"a_bailu_fe_gambit"},
			cites: []seedCiteSpec{
				{sourceKey: "e_fe1", stance: "adopt", opinion: "前五章核心主力成型后，配合大胆交计策就能把增援回合的容错拉到极高"},
				{sourceKey: "e_zd3", stance: "adopt", opinion: "跨作治好同一种仓鼠病：和塞尔达大胆用白银角一样，风花雪月大方交计策反而越打越轻松"},
			},
			problemKey:          "p_fe_discuss",
			problemRuleFeedback: "以一周目 50 分钟对比二周目 22 分钟的真实耗时，打破舍不得交计策的心理障碍，符合交流型规则。",
			turns: []seedChatTurn{
				{"引用林间那篇，再跨图呼应许知夏在塞尔达治仓鼠病那篇，写写我大方交计策后单关从 50 分钟降到 22 分钟的体验。", "已串联跨图心理共鸣与具体耗时对比，提醒玩家骑士团战后补给极廉价。"},
			},
			hoursAgo: 152,
		},
		{
			key:        "e_fe4",
			graphKey:   "g_fe",
			authorKey:  "luwei",
			title:      "质疑超难反复 SL 凹成长率：提前考中级职吃「最低面板保底」省心十倍",
			markdown:   "不少超难攻略在前期集中经验的同时，还鼓吹升级读档凹速度和力量成长。我实测花 2 小时 SL 凹出来的速度点，**10 级考过盗贼/堡垒骑士瞬间就会按职业最低面板直接补正拉平，前面白凹一半。**\n\n超难真正稳健的成长策略不是赌脸 SL，而是按鬼神+曲射规划路线，靠中级/高级职转职保底硬抬短板属性。",
			actionKeys: []string{"a_luwei_anti_meta"},
			cites: []seedCiteSpec{
				{sourceKey: "e_fe1", stance: "doubt", opinion: "认可集中经验抢 10 级，但质疑配套“给主力反复 SL 凹成长点”的流行做法——转职保底机制让凹点收益极低"},
				{sourceKey: "e_fe2", stance: "adopt", opinion: "强盗鬼神一击与转职保底面板结合，本身就能把固定伤害和基础属性抬到足够稳过超难的线"},
			},
			problemKey:          "p_fe_define",
			problemRuleFeedback: "以 2 小时 SL 被 10 级盗贼最低面板直接补平的实测为例，用确定性转职保底取代看脸凹点，形成最优解。",
			turns: []seedChatTurn{
				{"我要质疑前期顺带凹成长率的流行攻略，认可许知夏的鬼神三件套，把转职保底面板拉出来做定论。", "已对凹点做法提出有理有据的质疑，并将经验集中、鬼神曲射与转职保底整合成免 SL 方案。"},
			},
			hoursAgo: 126,
		},
		{
			key:        "e_fe5",
			graphKey:   "g_fe",
			authorKey:  "linjian",
			title:      "超难终盘配队和马车控位一样：放弃低概率暴击赌命，靠 95% 命中与再移动兜底",
			markdown:   "青狮无继承超难最后三章全程禁止天刻悔棋，实测最稳的终盘思路是把所有随机性压到最低：\n\n- 全队补足「命中+20」配骑士团修正，保证每次出手命中 **95%+**；\n- 飞兵与骑兵利用「再移动」打完即退危险区外。\n\n就像马车线上控第 2 名防蓝龟一样，战棋不赌 20% 必杀，每回合稳扎稳打反而零 SL 一遍过。",
			actionKeys: []string{"a_linjian_fe_hit"},
			cites: []seedCiteSpec{
				{sourceKey: "e_fe2", stance: "adopt", opinion: "鬼神一击与曲射带来的确定性固定伤害，是终盘不赌暴击的基石"},
				{sourceKey: "e_fe3", stance: "adopt", opinion: "终盘关键回合大方交范围计策控住敌方增援，极大压缩翻车概率"},
				{sourceKey: "e_fe4", stance: "adopt", opinion: "放弃凹点转向机制保底，与终盘追求 95%+ 稳定命中的理念完全一致"},
				{sourceKey: "e_mk5", stance: "adopt", opinion: "跨作对比：和马车放弃领跑硬吃蓝龟、选择稳健控位一样，超难战棋也是降低方差赢过赌上限"},
			},
			problemKey:          "p_fe_discuss",
			problemRuleFeedback: "以青狮超难终盘三章禁天刻一遍过关实录收束全队稳定打法，并跨图呼应马车控位思路，符合交流型规则。",
			turns: []seedChatTurn{
				{"把许知夏、白露、陆微的三篇串起来，再跨图引一下白露马车控第 2 名那篇，写我青狮终盘禁天刻一遍过的配队心得。", "已串联四条同/跨图引用，突出「95%+ 稳定命中 + 再移动降方差」的终盘心法。"},
			},
			hoursAgo: 92,
		},

		// ══════════════════════════════════════════════════════════════
		// 图 6：《密特罗德：生存恐惧》与银河城节奏（g_metroid · 4 篇）
		// ══════════════════════════════════════════════════════════════
		{
			key:                 "e_mt1",
			graphKey:            "g_metroid",
			authorKey:           "zhouhe",
			title:               "生存恐惧的地图设计奇迹：零弹窗教学，用单向通道自然牵你走向新能力",
			markdown:            "全程关闭小地图图标提示重玩阿尔塔利亚到卡塔里斯前两小时，最震撼的是它的**隐形导游设计**：\n\n每拿到一项新能力（蜘蛛磁铁或幻影斗篷），身后退路总会被单向门或塌陷通道自然收拢，你唯一顺手走得通的方向，恰好就是拿新能力破开新区域的捷径。零任务箭头、极少迷路，却完整保留了自己探路的爽感。",
			actionKeys:          []string{"a_zhouhe_dread_map"},
			problemKey:          "p_mt_define",
			problemRuleFeedback: "基于关图标重玩阿尔塔利亚到卡塔里斯两小时实测，具体拆解单向通道如何实现无文字引导，符合规则。",
			turns: []seedChatTurn{
				{"写写我关掉小地图图标重玩生存恐惧前两小时的体验，拆解它怎么靠单向通道做到不弹教程还不迷路。", "已结合蜘蛛磁铁与幻影斗篷节点，把隐形单向动线引导写得具体可验证。"},
			},
			hoursAgo: 204,
		},
		{
			key:        "e_mt2",
			graphKey:   "g_metroid",
			authorKey:  "chenyu",
			title:      "卡在克雷德或乌鸦喙别瞎跳瞎射：空手跑两轮纯看「白光闪点」，第三轮自然过",
			markdown:   "《生存恐惧》的 Boss 初见伤害极高，但几乎每一招都藏着清晰可读的视觉信号。打乌鸦喙前 5 把一直急着边跳边射屡屡暴毙；\n\n第 6、7 把强制自己一枪不开，**只盯白光反击闪点和冲击波安全区走位**，看透整套出招表后，第 8 把几乎无伤直接推入终结演出。",
			actionKeys: []string{"a_chenyu_kraid_parry"},
			cites: []seedCiteSpec{
				{sourceKey: "e_mt1", stance: "adopt", opinion: "和地图用地形视觉替代文字一样，Boss 战也把所有破局提示藏在了白光与起手动作里"},
			},
			problemKey:          "p_mt_define",
			problemRuleFeedback: "以乌鸦喙 5 连败后改为 2 轮纯观察、第 8 把近无伤通关的实录，给出可复制的 Boss 拆招方法，符合规则。",
			turns: []seedChatTurn{
				{"承接周禾说生存恐惧靠视觉引导，写我打乌鸦喙前 5 把暴毙、空手观察 2 轮后第 8 把几乎无伤的复盘。", "已衔接视觉引导共性，突出「两轮不开枪纯读白光闪点」的高效破局法。"},
			},
			hoursAgo: 174,
		},
		{
			key:        "e_mt3",
			graphKey:   "g_metroid",
			authorKey:  "gubei",
			title:      "E.M.M.I. 巡逻区最稳脱身法：别赌极限弹反，提前规划「绕圈拉扯+贴墙隐身」",
			markdown:   "在紫/蓝 E.M.M.I. 巡逻区实测 20 次脱身策略：\n\n- 被扑倒后极限弹反窗口极短且帧点随机，硬赌 20 次只活下来 **3 次**；\n- 改为进门先看高台绕圈动线、把机器引开主道，拐角立刻开幻影斗篷贴墙静音，20 次稳稳逃脱 **18 次**。",
			actionKeys: []string{"a_gubei_emmi_loop"},
			cites: []seedCiteSpec{
				{sourceKey: "e_mt1", stance: "adopt", opinion: "摸清巡逻区的高台循环结构后，逃生路线本身就顺着地形设计自然展开"},
				{sourceKey: "e_mt2", stance: "adopt", opinion: "与 Boss 战不同，E.M.M.I. 的随机反击窗口不适合硬背，更适合观察巡逻动线主动避战"},
				{sourceKey: "e_od1", stance: "adopt", opinion: "跨作共鸣：和奥德赛练熟基础飞扑踩帽一样，把滑铲与挂墙基础身法练顺，逃生容错高得多"},
			},
			problemKey:          "p_mt_discuss",
			problemRuleFeedback: "给出 20 次硬赌弹反（3/20）对比绕圈贴墙隐身（18/20）的清晰实测，符合交流型规则。",
			turns: []seedChatTurn{
				{"引用周禾和陈屿的观点，再跨图引乔的奥德赛基础身法，对比我 20 次 E.M.M.I. 赌弹反和绕圈贴墙的逃生率。", "已串联三处引用，用 3/20 与 18/20 的强烈对比讲清 E.M.M.I. 区的正确避险思路。"},
			},
			hoursAgo: 140,
		},
		{
			key:        "e_mt4",
			graphKey:   "g_metroid",
			authorKey:  "xiaoman",
			title:      "二周目试了早期拿炸弹跳关才发现：任天堂连破序打克雷德的演出都提前做好了",
			markdown:   "二周目借滑铲跳提前拿到形态球炸弹再去打克雷德，二阶段竟然直接触发了**钻进克雷德肚皮连环爆破的专属隐藏击杀动画**。\n\n一周目老老实实顺着单向地图走已经很爽，二周目敢于打破顺序还会收到制作组亲手埋的官方彩蛋，这才是顶级银河城的耐玩度。",
			actionKeys: []string{"a_xiaoman_dread_seq"},
			cites: []seedCiteSpec{
				{sourceKey: "e_mt1", stance: "adopt", opinion: "一周目单向通道保证不迷路，二周目才发现设计师偷偷留了供老手反推的序列破坏通道"},
				{sourceKey: "e_mt3", stance: "adopt", opinion: "在一周目练熟滑铲、绕圈和身法衔接后，二周目挑战早期拿炸弹的跳关路线顺手得多"},
				{sourceKey: "e_od8", stance: "adopt", opinion: "跨作呼应：任天堂在奥德赛暗月和生存恐惧里都兼顾了普通通关底线与老手探索彩蛋"},
				{sourceKey: "e_fe2", stance: "adopt", opinion: "和风花雪月发现特技机制组合一样，摸透底层工具后的“官方默许破格玩法”最让人上头"},
			},
			problemKey:          "p_mt_discuss",
			problemRuleFeedback: "以二周目早期拿炸弹触发克雷德专属肚皮爆破隐藏演出的实录，展现双周目深度设计，符合交流型规则。",
			turns: []seedChatTurn{
				{"引用周禾、顾北，再跨图呼应白露奥德赛暗月和许知夏风花雪月机制组合，写我二周目早期拿炸弹炸穿克雷德的惊喜。", "已串联四条引用，完整保留克雷德隐藏击杀演出彩蛋的实玩震撼感。"},
			},
			hoursAgo: 86,
		},
	}
}
