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
		// 图 1：独立开发与 AI 编程实践（g_ai · 8 篇 · 高密技术演进网）
		// ══════════════════════════════════════════════════════════════
		{
			key:                 "e_ai1",
			graphKey:            "g_ai",
			authorKey:           "shenyan",
			title:               "让 AI 写业务代码前先立红绿单测护栏，首次通过率能翻倍",
			markdown:            "统计近两周 12 个后端业务需求可以确认：**AI 编程返工的最大来源不是模型写不出代码，而是缺少客观可执行的验收边界。**\n\n- 仅靠自然语言描述需求时，首次通过率只有 41%，人工 Review 平均耗时 26 分钟；\n- 先补齐现有测试样例与关键边界断言，再让 AI 实现逻辑，首次通过率升至 **83%**，Review 时间压缩到 11 分钟。",
			actionKeys:          []string{"a_shenyan_tdd"},
			problemKey:          "p_ai_define",
			problemRuleFeedback: "已附带 12 次真实后端需求的通过率与 Review 耗时对照，明确给出单测护栏作为首要变量，符合规则。",
			turns: []seedChatTurn{
				{"整理我近两周 12 个需求的 AI 编程统计，先不吹效率，重点写单测护栏前后的通过率差异。", "已按你的实测数据提炼核心判断：问题不在代码生成速度，而在缺少可执行验收边界，突出 41%→83% 通过率变化。"},
				{"把 Review 耗时从 26 分钟降到 11 分钟也补进列表里，方便回答定义型问题。", "已补充 Review 耗时对比并核对问题规则，全部数据均来自你的行动记录。"},
			},
			hoursAgo: 224,
		},
		{
			key:        "e_ai2",
			graphKey:   "g_ai",
			authorKey:  "chenyu",
			title:      "把类型、Lint、单测与构建绑成单条命令，才能拦住 AI 跨层漂移",
			markdown:   "认可前人用单测提升首次通过率的做法，但在全栈独立项目里，**单测之外的类型检查、分层 Lint 与构建校验必须合成一条零门槛命令**。\n\n近一个月坚持每次改动后运行统一校验脚本，提前拦下 9 次跨层导入违规与 DTO 字段漂移，实现上线零白屏。",
			actionKeys: []string{"a_chenyu_ci"},
			cites: []seedCiteSpec{
				{sourceKey: "e_ai1", stance: "adopt", opinion: "认可测试护栏的核心价值，但在独立全栈仓库中还需叠加类型、Lint 与构建的一键门禁"},
			},
			problemKey:          "p_ai_define",
			problemRuleFeedback: "基于一个月 9 次拦截记录，补齐了单测之外的静态门禁边界，符合问题规则。",
			turns: []seedChatTurn{
				{"承接沈砚那篇单测护栏观点，结合我一个月拦下 9 次跨层违规的脚本记录，强调全链路一键门禁。", "已将你的 9 次拦截实录衔接在单测护栏之后，突出类型、Lint 与构建三位一体防漂移。"},
			},
			hoursAgo: 196,
		},
		{
			key:        "e_ai3",
			graphKey:   "g_ai",
			authorKey:  "miao",
			title:      "大改动拆成「纯逻辑→视图→实测」三小步提交，比整包改造稳得多",
			markdown:   "在前人测试与静态门禁基础上，决定改动是否失控的另一关键变量是**单步提交粒度**。\n\n改造侧栏筛选组件时，整包一次改 8 个文件触发 3 处样式回退；拆为「抽纯函数配单测 → 接入视图 → 浏览器实测」三小步后，每步 diff 控制在 120 行内，实现零回退。",
			actionKeys: []string{"a_miao_ai_split"},
			cites: []seedCiteSpec{
				{sourceKey: "e_ai1", stance: "adopt", opinion: "承接先立单测护栏的原则，并把护栏前置到拆出的纯逻辑第一步"},
				{sourceKey: "e_ai2", stance: "adopt", opinion: "配合一键验证脚本，小步提交后每次回归耗时更短、排错范围更小"},
			},
			problemKey:          "p_ai_discuss",
			problemRuleFeedback: "提供了整包改动与三步拆分改动的具体文件数与回退次数对照，符合交流型问题要求。",
			turns: []seedChatTurn{
				{"引用沈砚和陈屿的观点表示认可，用我改侧栏筛选的 8 文件回退 vs 三小步零回退实录写一条工作流建议。", "已串联两条前提引用，提炼出「纯逻辑→视图→实测」三步提交节拍，并保留 120 行 diff 上限实测细节。"},
			},
			hoursAgo: 184,
		},
		{
			key:        "e_ai4",
			graphKey:   "g_ai",
			authorKey:  "shenyan",
			title:      "6 万行仓库排查 bug 别整包塞上下文，给 AI 目录索引按需读取更准",
			markdown:   "针对复杂仓库中的上下文组织，实测证明**“堆料式全量粘贴”反而稀释注意力**：\n\n- 全量塞入 18 个关联文件消耗 4.2 万 Token，模型仍误判状态同步根因；\n- 改为先提供清晰目录索引与只读检索工具，让 AI 按需读取 4 个目标文件，Token 下降 **72%** 且一次定位真实竞态。",
			actionKeys: []string{"a_shenyan_context"},
			cites: []seedCiteSpec{
				{sourceKey: "e_ai1", stance: "adopt", opinion: selfOpinion},
				{sourceKey: "e_ai3", stance: "adopt", opinion: "认可小步推进思路，同时补充复杂仓库应改用目录索引+按需读取，避免单轮上下文过载"},
			},
			problemKey:          "p_ai_discuss",
			problemRuleFeedback: "给出了 6 万行仓库下全量粘贴与按需读取的 Token 消耗和定位准确率实测对比，符合规则。",
			turns: []seedChatTurn{
				{"延续我之前的单测观点并承接喵酱的小步拆解，重点写 6 万行仓库里按需读文件比全量塞上下文省 72% Token 的对比。", "已按自引延续规范衔接前文，突出 18 文件 4.2 万 Token 误判与 4 文件精准定位的实测反差。"},
			},
			hoursAgo: 168,
		},
		{
			key:        "e_ai5",
			graphKey:   "g_ai",
			authorKey:  "luwei",
			title:      "AI 自动补写的单测超三成是“假安全网”，断言必须盯紧可观察行为",
			markdown:   "针对把“有单测”等同于“有护栏”的乐观预期，抽查 30 条由 AI 直接补写的前后端单测发现：**其中 11 条只断言 mock 调用或脆弱样式类名，人为注入业务 bug 后依然全绿。**\n\n真正有效的护栏不看覆盖率数字，而要求每条测试只验证业务输入输出、权限边界或纯算法结果，且至少经历一次“改错代码必红”的反证检查。",
			actionKeys: []string{"a_luwei_ai_audit"},
			cites: []seedCiteSpec{
				{sourceKey: "e_ai1", stance: "doubt", opinion: "质疑仅靠 AI 顺手补单测的可靠性：抽查 30 条有 11 条属于注入 bug 仍通过的假安全网"},
				{sourceKey: "e_ai2", stance: "doubt", opinion: "一键脚本只能保证测试跑了，若断言本身脆弱，绿灯反而会制造虚假安全感"},
			},
			problemKey:          "p_ai_define",
			problemRuleFeedback: "以 30 条真实单测抽查数据（11 条失效）提出关键反证，并给出可观察行为断言标准，符合规则。",
			turns: []seedChatTurn{
				{"我对沈砚和陈屿的观点都要提出质疑：不是加了单测和脚本就安全了，我抽查 30 条 AI 写的单测有 11 条是假安全网。", "已将两条引用设为质疑并聚焦「假安全网」边界，明确提出“改错必红”与可观察行为断言标准。"},
			},
			hoursAgo: 154,
		},
		{
			key:        "e_ai6",
			graphKey:   "g_ai",
			authorKey:  "qiao",
			title:      "先花 5 分钟写清 10 行接口契约，AI 返工轮次能从 5 轮压到 2 轮",
			markdown:   "在承接小步推进、按需检索与反脆弱断言的基础上，动手编码前最被低估的一步是**先用 10 行文字钉死输入输出契约与边界清单**。\n\n两个同规模表单模块实测对比：直接口头提需求返工 5 轮耗时 68 分钟；先给 10 行契约和边界后，2 轮即通过单测与构建，总耗时压至 **24 分钟**。",
			actionKeys: []string{"a_qiao_ai_spec"},
			cites: []seedCiteSpec{
				{sourceKey: "e_ai3", stance: "adopt", opinion: "认可小步提交节奏，补充动手前先立 10 行契约能显著降低第一步的返工率"},
				{sourceKey: "e_ai4", stance: "adopt", opinion: "认同按需检索减少噪声，清晰的接口契约能帮助模型直奔目标文件"},
				{sourceKey: "e_ai5", stance: "adopt", opinion: "采纳可观察行为断言建议，把契约里的边界清单直接变成验收用例"},
			},
			problemKey:          "p_ai_define",
			problemRuleFeedback: "结合两组同规模表单模块的返工轮次（5→2）与耗时（68→24 分钟）对照，整合前人护栏与反脆弱断言，符合定义型规则。",
			turns: []seedChatTurn{
				{"综合喵酱、沈砚和陆微的三篇观点，结合我 68 分钟 vs 24 分钟表单契约对照，论证动手前 10 行契约的价值。", "已承接三位作者的前提，将 10 行接口契约与反脆弱验收清单闭环串联，并完整保留 5 轮→2 轮的实测对照。"},
			},
			hoursAgo: 114,
		},
		{
			key:        "e_ai7",
			graphKey:   "g_ai",
			authorKey:  "shenyan",
			title:      "超过 350 行的组件先拆纯函数与子区块再改需求，AI 才不会误伤周边",
			markdown:   "结合契约前置与行为断言实践，在持续迭代的仓库中还要守住**文件体积红线**。\n\n把 520 行图谱弹窗拆为「容器 / SVG 画布 / 悬浮资料卡」三个职责单一模块后，后续连续叠加暗色主题与键盘复位需求时，修改精准命中目标文件，周边布局零误伤。",
			actionKeys: []string{"a_shenyan_refactor"},
			cites: []seedCiteSpec{
				{sourceKey: "e_ai5", stance: "adopt", opinion: "拆出纯逻辑模块后，编写面向可观察行为的反脆弱单测成本大幅降低"},
				{sourceKey: "e_ai6", stance: "adopt", opinion: "认可契约前置，当组件超过 350 行时先拆分边界能让契约更清晰"},
			},
			problemKey:          "p_ai_discuss",
			problemRuleFeedback: "结合 520 行弹窗拆分后的真实二次迭代命中率，为团队协作与持续演进提供了可执行的结构边界，符合规则。",
			turns: []seedChatTurn{
				{"承接陆微的反脆弱单测和乔的契约前置，用我拆 520 行图谱弹窗的记录补一条 350 行红线经验。", "已结合你拆分容器/画布/资料卡的实测，说明结构边界如何同时降低 AI 误伤率和单测编写成本。"},
			},
			hoursAgo: 84,
		},
		{
			key:        "e_ai8",
			graphKey:   "g_ai",
			authorKey:  "chenyu",
			title:      "深水区改动别用 25 分钟番茄钟，50 分钟静默窗口配小步 AI 回归更顺手",
			markdown:   "在具备契约与小步流程后，连续 10 个工作日对照发现：**25 分钟番茄钟铃声恰好打断复杂逻辑的心流进入点**，容易在半成品状态匆忙让 AI 接着改。\n\n改为 **50 分钟静默编码窗口 + 10 分钟离座走动**，配合睡前桌面清空降低启动阻力，有效提交数提升约三成。",
			actionKeys: []string{"a_chenyu_pomodoro"},
			cites: []seedCiteSpec{
				{sourceKey: "e_ai3", stance: "adopt", opinion: "50 分钟窗口刚好容纳一个「纯逻辑→视图→实测」小步闭环"},
				{sourceKey: "e_ai6", stance: "doubt", opinion: "提醒契约写完后仍需整块不被打断的审阅时段，否则碎片时间审查 AI 代码反而漏 bug"},
				{sourceKey: "e_desk2", stance: "adopt", opinion: "跨图采纳睡前 3 分钟清桌法，减少 50 分钟静默窗口开始前的分心摩擦"},
			},
			problemKey:          "p_ai_discuss",
			problemRuleFeedback: "以 10 个工作日 50 分钟窗口与 25 分钟番茄钟对照说明专注节律对 AI 审阅质量的影响，符合交流型问题要求。",
			turns: []seedChatTurn{
				{"引用喵酱的小步提交、乔的契约观点（提醒需要整块审阅时间），并跨图引用喵酱在书桌图里的清桌记录，写出我的 50 分钟静默窗口实测。", "已完成同图与跨图引用衔接，清晰保留 10 个工作日有效提交提升三成的实测边界。"},
			},
			hoursAgo: 60,
		},

		// ══════════════════════════════════════════════════════════════
		// 图 2：一锅番茄面的复盘与引用（g_noodle · 7 篇 · 经典生活演进网）
		// ══════════════════════════════════════════════════════════════
		{
			key:                 "e_nd1",
			graphKey:            "g_noodle",
			authorKey:           "linjian",
			title:               "去皮或切 3mm 极细丁，是番茄面入口顺滑的第一道门槛",
			markdown:            "3 人盲测对比表明，影响番茄面入口顺滑度的首要变量是番茄皮残留。\n\n- **追求最佳挂汤顺滑度**：开水烫 20 秒去皮能彻底消除皮渣感；\n- **工作日省时折中**：带皮切至 **3mm 极细丁** 在盲测中有 2 人未吃出明显差异，可省去烧水烫皮的 2 分钟。",
			actionKeys:          []string{"a_linjian_peel"},
			problemKey:          "p_nd_define",
			problemRuleFeedback: "提供了 3 人盲测与 20 秒烫皮 / 3mm 切丁两套具体参数边界，符合定义型规则。",
			turns: []seedChatTurn{
				{"结合我的 3 人盲测记录，论证去皮对番茄面顺滑度的影响，顺便给赶时间的人留一个带皮切细丁的折中解。", "已基于你的盲测结果整理出「20 秒烫皮」与「3mm 极细丁」双轨方案，数据严谨可复现。"},
			},
			hoursAgo: 212,
		},
		{
			key:        "e_nd2",
			graphKey:   "g_noodle",
			authorKey:  "qiao",
			title:      "决定汤底浓稠且不糊锅的关键：中小火 6 分钟出沙与厚底不粘锅",
			markdown:   "在承接前人「去皮决定顺滑度」的基础上，双锅对照实测表明决定**浓稠度与防糊锅**的主导变量在于火候、锅具与加水节奏：\n\n1. **少许盐 + 中小火煸炒 6 分钟出红油**，分两次注入开水，汤底挂勺浓稠且自然回甜；\n2. **选用厚底不粘锅**比熟铁锅容错率高得多，边缘零焦化且饭后温水冲洗仅需 25 秒。",
			actionKeys: []string{"a_qiao_fire", "a_qiao_pan"},
			cites: []seedCiteSpec{
				{sourceKey: "e_nd1", stance: "adopt", opinion: "认可去皮或切细丁解决入口顺滑度，进一步补充决定浓稠不糊锅的核心是火候与锅具"},
			},
			problemKey:          "p_nd_define",
			problemRuleFeedback: "以火候对照与铁锅/不粘锅对照两条实测行动量化出沙时长（6 分钟）与洗锅成本（25 秒），符合规则。",
			turns: []seedChatTurn{
				{"引用林间的去皮观点表示认可，再结合我大火/中小火和铁锅/不粘锅两次实测，论证浓稠防糊的核心变量。", "已将你的两条对照行动整合为火候与锅具两条核心变量，明确区分了「顺滑度」与「浓稠防糊」两个维度。"},
			},
			hoursAgo: 190,
		},
		{
			key:        "e_nd3",
			graphKey:   "g_noodle",
			authorKey:  "zhixia",
			title:      "工作日高频做面场景下，单顿精细熬汤不如先锁定低损耗食材结构",
			markdown:   "针对强调 6 分钟慢炒出沙的浓汤做法，放入连续五天的工作日场景会产生备菜与食材过期压力。\n\n连续 3 周称重盘点显示：先将采购收束为「2 种耐放根茎 + 1 种快熟叶菜 + 蛋面」，周食材损耗率能从 **28% 压到 6%**，单餐成本稳在 9.4 元，比单顿追求极致浓汤更利于长期坚持。",
			actionKeys: []string{"a_zhixia_meal"},
			cites: []seedCiteSpec{
				{sourceKey: "e_nd2", stance: "doubt", opinion: "质疑单顿精细慢炒在连续工作日的可持续性，需先控采购结构与食材损耗"},
			},
			turns: []seedChatTurn{
				{"对乔那篇 6 分钟浓汤出沙方案提出工作日可持续性质疑，用我三周称重盘点 28%→6% 损耗的数据展开论证。", "已将引用设为质疑，围绕单顿口感上限与周度采购损耗之间的张力写出清晰边界。"},
			},
			hoursAgo: 166,
		},
		{
			key:        "e_nd4",
			graphKey:   "g_noodle",
			authorKey:  "xiaoman",
			title:      "面条选型决定浓汤能否真正挂味：细碱面耐泡不断，最配高浓度红汤",
			markdown:   "光有浓稠红汤还不够，面条材质直接决定风味承载效率。同锅浓汤静置 5 分钟实测：\n\n- **普通挂面**：3 分钟即涨坨糊汤，稀释汤底；\n- **手擀面**：吸汤最强但多耗 3 分钟煮制；\n- **细碱面**：耐泡不断、煮制快，恰好与高浓度中小火红汤互补。",
			actionKeys: []string{"a_xiaoman_noodle"},
			cites: []seedCiteSpec{
				{sourceKey: "e_nd2", stance: "adopt", opinion: "细碱面不易坨但自身吸汤偏弱，正好需要这篇 6 分钟高浓度红汤来补足挂味"},
			},
			problemKey:          "p_nd_discuss",
			problemRuleFeedback: "附带三种面条同锅静置 5 分钟实测对比，为提香挂味讨论补充了关键的面条变量，符合规则。",
			turns: []seedChatTurn{
				{"引用乔的浓汤出沙结论，用我测过的三种面条静置对比补齐选面这一环。", "已衔接浓汤前提并清晰对比挂面、手擀面与细碱面的防坨和挂味边界。"},
			},
			hoursAgo: 144,
		},
		{
			key:        "e_nd5",
			graphKey:   "g_noodle",
			authorKey:  "qiao",
			title:      "浓汤与工作日可持续并不冲突：单锅卧蛋 + 晚间 2 分钟预处理即可 14 分钟闭环",
			markdown:   "针对「慢炒浓汤在工作日难以坚持」的质疑，结合连续 5 天实录与晨晚动线计时可以反驳：**真正让人周三后放弃的不是 6 分钟出沙，而是多锅具洗碗和临场切配。**\n\n通过「前一晚 2 分钟划刀备菜 + 厚底不粘锅出沙 + 汤滚直接卧蛋 + 细碱面」，全程实测 **13 分 40 秒**、洗锅 30 秒，兼顾浓稠挂味与连续 5 天零中断执行。",
			actionKeys: []string{"a_qiao_15min", "a_qiao_5days"},
			cites: []seedCiteSpec{
				{sourceKey: "e_nd2", stance: "adopt", opinion: selfOpinion},
				{sourceKey: "e_nd3", stance: "reject", opinion: "反驳把放弃归因于 6 分钟慢炒的判断：实录证明真正摩擦在多锅具清洗和临场切配"},
				{sourceKey: "e_nd4", stance: "adopt", opinion: "采纳细碱面选型，配合高浓度红汤兼顾 3 分钟快煮与不涨坨"},
			},
			problemKey:          "p_nd_define",
			problemRuleFeedback: "整合前人去皮、出沙火候、细碱面选型，并用 13 分 40 秒动线计时与连续 5 天实录正面回应可持续性质疑，符合规则。",
			turns: []seedChatTurn{
				{"我想延续我之前那篇出沙观点，反驳许知夏把放弃归因于慢炒的看法，同时采纳小满的细碱面，用我 15 分钟计时和 5 天实录写成完整闭环。", "已按自引规范延续前文，并将反驳焦点收束到「多锅具清洗摩擦」，完整保留 13 分 40 秒与连续 5 天零中断实测。"},
			},
			hoursAgo: 128,
		},
		{
			key:        "e_nd6",
			graphKey:   "g_noodle",
			authorKey:  "xiaoman",
			title:      "关火前 10 秒手撕鲜罗勒拌入红汤，比葱花更能撑起番茄酸甜层次",
			markdown:   "在「浓汤 + 细碱面」基础打稳后，想要不增加任何备菜负担就把风味再拉高一档，最推荐**关火前 10 秒手撕 5 片鲜甜罗勒**。\n\n盲测对比传统葱花：余温带出的草本清香能让番茄的酸甜更立体，同时完全不抢卧蛋的鲜香。",
			actionKeys: []string{"a_xiaoman_basil"},
			cites: []seedCiteSpec{
				{sourceKey: "e_nd5", stance: "adopt", opinion: "认可 14 分钟单锅闭环流程，在其出锅前 10 秒零耗时叠加鲜罗勒提香"},
			},
			problemKey:          "p_nd_discuss",
			problemRuleFeedback: "基于鲜罗勒与葱花的同锅盲测对比，提供了几乎零额外耗时的提香实操技巧，符合交流型规则。",
			turns: []seedChatTurn{
				{"承接乔的 14 分钟单锅闭环，分享我阳台鲜罗勒对比葱花的盲测提香技巧，回答交流型问题。", "已无缝挂接在关火前 10 秒节点，清晰对比罗勒与葱花的风味差异并满足问题规则。"},
			},
			hoursAgo: 120,
		},
		{
			key:        "e_nd7",
			graphKey:   "g_noodle",
			authorKey:  "linjian",
			title:      "周末一次炒出 4 份浓缩番茄底酱冷冻，工作日 7 分钟复刻九成浓汤风味",
			markdown:   "针对 14 分钟现煮闭环，如果加班到 21 点以后连 6 分钟站灶都觉得累，可以把出沙动作前移到周末：\n\n周日花 22 分钟一次炒出 6 个番茄的浓红底酱分 4 盒冷冻，工作日直接丢进沸水煮细碱面，单顿压缩到 **7 分钟**，出锅前补几片鲜罗勒即可复刻约九成现炒风味。",
			actionKeys: []string{"a_linjian_broth"},
			cites: []seedCiteSpec{
				{sourceKey: "e_nd5", stance: "doubt", opinion: "质疑深夜加班时现炒 6 分钟的精力门槛，改用周末批量炒酱冷冻可把单顿压至 7 分钟"},
				{sourceKey: "e_nd6", stance: "adopt", opinion: "采纳关火前手撕鲜罗勒技巧，刚好弥补冷冻底酱香气略逊于现炒的小缺口"},
			},
			problemKey:          "p_nd_discuss",
			problemRuleFeedback: "结合周末 22 分钟批量炒酱与工作日 7 分钟复原实测，对现煮方案给出高疲惫场景变体，符合规则。",
			turns: []seedChatTurn{
				{"对乔的 14 分钟现煮提出深夜加班疲惫场景的质疑，采纳小满的鲜罗勒补香，结合我冷冻浓缩番茄底酱的实测写一篇新观点。", "已准确切分深夜低精力边界，并将鲜罗勒补香与 7 分钟冷冻复原方案组合呈现。"},
			},
			hoursAgo: 86,
		},

		// ══════════════════════════════════════════════════════════════
		// 图 3：工作日可持续饮食与备餐（g_meal · 6 篇 · 含跨图引用 + 行动复用）
		// ══════════════════════════════════════════════════════════════
		{
			key:                 "e_ml1",
			graphKey:            "g_meal",
			authorKey:           "zhixia",
			title:               "单人周采购收束为“2 根茎 + 1 叶菜 + 蛋面”，食材损耗率从 28% 降至 6%",
			markdown:            "多数人工作日做饭半途而废，根源在于周末买了一冰箱难消耗的散装蔬菜，周中打开冰箱先看到发黄烂叶。\n\n连续 3 周称重盘点证明：把清单锁死为「2 种耐放根茎 + 1 种快熟叶菜 + 鸡蛋/鸡胸/细碱面」，损耗率可从 **28% 压低至 6%**，单餐成本稳在 9.4 元。",
			actionKeys:          []string{"a_zhixia_meal"},
			problemKey:          "p_ml_define",
			problemRuleFeedback: "提供了连续 3 周称重损耗率（28%→6%）与 9.4 元单餐成本数据，符合定义型规则。",
			turns: []seedChatTurn{
				{"用我三周称重盘点和配图行动，在饮食备餐图里先立一条关于周采购结构的底线观点。", "已突出 28%→6% 损耗率与 9.4 元单餐成本，构建低心理负担的周采购结构。"},
			},
			hoursAgo: 160,
		},
		{
			key:        "e_ml2",
			graphKey:   "g_meal",
			authorKey:  "linjian",
			title:      "次日带饭保住绿叶菜脆绿的关键：沸水加盐滴油焯 40 秒立刻过凉",
			markdown:   "在收束采购清单之外，面向公司午间带饭场景，绿叶菜复热发黄出水是最大劝退点。\n\n对照实测显示：上海青/菜心沸水加盐和 3 滴食用油焯 **40 秒**，立刻过冷水沥干装盒，次日微波高火 90 秒仍翠绿脆爽，出水减少约 70%。",
			actionKeys: []string{"a_linjian_greens"},
			cites: []seedCiteSpec{
				{sourceKey: "e_ml1", stance: "adopt", opinion: "承接周采购中仅留 1 种快熟叶菜的结构，补齐次日带饭复热不发黄的关键工艺"},
			},
			problemKey:          "p_ml_discuss",
			problemRuleFeedback: "给出了 40 秒焯水滴油过凉与 90 秒微波复热对照实测，解决了带饭叶菜痛点，符合规则。",
			turns: []seedChatTurn{
				{"承接许知夏的采购清单观点，用我的青菜焯水过油实验回答带饭体验问题。", "已精准衔接叶菜选型与次日复热锁色参数，保留减少 70% 出水的实测结果。"},
			},
			hoursAgo: 156,
		},
		{
			key:        "e_ml3",
			graphKey:   "g_meal",
			authorKey:  "qiao",
			title:      "工作日坚持现煮的底线公式：单锅、15 分钟内、洗锅低于 1 分钟",
			markdown:   "跨图复用不粘锅洗锅实测、13 分 40 秒做面动线与连续 5 天精力记录，能够不靠意志力坚持的工作日现煮系统必须同时满足三条硬约束：\n\n- **单锅完成**：拒绝中途换锅炒配菜；\n- **总时长 ≤ 15 分钟**：靠前一晚 2 分钟静态预处理压平临场决策；\n- **洗锅 ≤ 1 分钟**：厚底不粘锅配低油煮焖，温水冲刷 25 秒收尾。",
			actionKeys: []string{"a_qiao_pan", "a_qiao_15min", "a_qiao_5days"},
			cites: []seedCiteSpec{
				{sourceKey: "e_ml1", stance: "adopt", opinion: "采纳精简周采购结构，减少下班打开冰箱后的选菜摩擦"},
				{sourceKey: "e_nd1", stance: "adopt", opinion: "跨图采纳林间的 3mm 切丁折中法，在工作日现煮公式里省下 2 分钟烫皮时间"},
			},
			problemKey:          "p_ml_define",
			problemRuleFeedback: "跨图复用 3 份连续实测行动，将做饭坚持门槛量化为单锅、15 分钟与洗锅 1 分钟三条硬边界，符合规则。",
			turns: []seedChatTurn{
				{"复用我在番茄面图里用过的不粘锅、15 分钟计时和 5 天精力记录，结合许知夏的采购结构和林间在番茄面图里的切丁折中，提炼工作日现煮底线公式。", "已跨图整合你的三份行动依据，并将单锅 / 15 分钟 / 洗锅 1 分钟三条约束清晰量化。"},
			},
			hoursAgo: 124,
		},
		{
			key:        "e_ml4",
			graphKey:   "g_meal",
			authorKey:  "miao",
			title:      "晚间单锅现煮顺手多焯一份叶菜装盒，打通晚餐与次日午饭双闭环",
			markdown:   "把前两位作者的方案组合起来看，**现煮晚餐和次日带饭根本不需要分两套流程**。\n\n晚间单锅煮主食时，利用同一锅沸水在起锅前顺手花 40 秒焯好次日午饭叶菜并过凉装盒，不额外增加洗锅数量，一周五天晚饭热乎、午饭不踩雷。",
			actionKeys: []string{"a_miao_desk_clear"},
			cites: []seedCiteSpec{
				{sourceKey: "e_ml2", stance: "adopt", opinion: "采纳 40 秒加盐滴油焯水锁色工艺作为次日午间青菜标准"},
				{sourceKey: "e_ml3", stance: "adopt", opinion: "严格守住乔的单锅与洗锅 1 分钟底线，借同一锅沸水捎带完成次日备菜"},
			},
			problemKey:          "p_ml_define",
			problemRuleFeedback: "整合采购损耗、单锅现煮与带饭锁色三条路径，给出零新增洗锅摩擦的晚间+次日双闭环方案，符合规则。",
			turns: []seedChatTurn{
				{"结合林间的带饭焯水和乔的单锅公式，提出晚餐现煮顺手捎带次日午饭青菜的双闭环方案。", "已自然衔接两位作者的硬约束，重点突出“同一锅沸水零新增洗锅”的可持续性。"},
			},
			hoursAgo: 100,
		},
		{
			key:        "e_ml5",
			graphKey:   "g_meal",
			authorKey:  "luwei",
			title:      "别盲抄“15 分钟极简做饭”，先核对自己的洗碗动线与下班到家时段",
			markdown:   "复盘 10 篇实操笔记复用踩坑经验时发现，**绝大多数饮食方案失败不是方法不对，而是照搬者忽略了隐含前提**：\n\n- 15 分钟现煮的前提是厨房台面清空且晚间 20 点前到家；\n- 若常在 21 点后精疲力竭归家，应直接切到高损耗容忍的预分装底酱，而不是硬扛现煮产生挫败感。",
			actionKeys: []string{"a_luwei_checklist"},
			cites: []seedCiteSpec{
				{sourceKey: "e_ml3", stance: "doubt", opinion: "质疑 15 分钟现煮公式对 21 点后晚归人群的适用性，需先核对到家精力与台面状态"},
				{sourceKey: "e_nd3", stance: "adopt", opinion: "跨图认可许知夏把周度损耗与精力波动纳入考量的视角"},
			},
			problemKey:          "p_ml_discuss",
			problemRuleFeedback: "基于笔记复用边界复盘，明确指出 15 分钟现煮公式在晚归低精力场景下的失效条件，符合交流型规则。",
			turns: []seedChatTurn{
				{"结合我复盘实操笔记写适用边界的记录，对乔的 15 分钟现煮提出晚归人群边界质疑，并跨图认可许知夏在番茄面图的损耗视角。", "已构建清晰的失效边界分析，区分 20 点前现煮与 21 点后预分装两条路径。"},
			},
			hoursAgo: 94,
		},
		{
			key:        "e_ml6",
			graphKey:   "g_meal",
			authorKey:  "zhixia",
			title:      "训练日与静坐日应区分晚餐碳水蛋白比例，跑完盲目减碳反而加重次日酸痛",
			markdown:   "在稳住日常采购与晚饭动线后，若叠加上班族晚间跑步习惯，**不能把“低脂备餐”一刀切套用到训练日**。\n\n6 次长距离跑后饮食记录显示：跑后只喝水次日大腿沉重感明显；30 分钟内补充 1 杯无糖豆浆 + 1 根香蕉或水煮蛋，次日晨起僵硬感减轻大半。",
			actionKeys: []string{"a_zhixia_protein"},
			cites: []seedCiteSpec{
				{sourceKey: "e_ml4", stance: "adopt", opinion: "在晚间+带饭双闭环之上，为训练日增加跑后 30 分钟快速碳蛋补给模块"},
				{sourceKey: "e_run1", stance: "adopt", opinion: "跨图衔接周禾的跑中补水心率漂移实验，把补给链条延伸到跑后 30 分钟恢复窗口"},
			},
			problemKey:          "p_ml_discuss",
			problemRuleFeedback: "结合 6 次跑后饮食与次日体感记录，为运动人群补充了训练日与静坐日分流方案，符合规则。",
			turns: []seedChatTurn{
				{"承接喵酱的双闭环备餐，跨图引用周禾在跑步图里的补水观点，结合我 6 次跑后补给记录写出训练日饮食分流建议。", "已打通跑步补水与跑后 30 分钟碳蛋补给的跨图链路，完整保留豆浆+香蕉/水煮蛋实测方案。"},
			},
			hoursAgo: 56,
		},

		// ══════════════════════════════════════════════════════════════
		// 图 4：城市骑行与通勤车养护（g_bike · 5 篇）
		// ══════════════════════════════════════════════════════════════
		{
			key:                 "e_bk1",
			graphKey:            "g_bike",
			authorKey:           "ache",
			title:               "通勤车踩踏咔哒异响别急着换中轴：按脚踏→座管→尾钩顺序排查最省钱",
			markdown:            "车架金属传导极易让骑手把异响误判为昂贵的中轴损坏。实测三天异响排障表明，应严格按**零成本到高成本**顺序排查：\n\n1. 先紧脚踏螺纹并抹薄脂；\n2. 拆洗座管与夹头清砂（可消除过半周期性异响）；\n3. 检查链条节距与尾钩垂直度，实录中校直轻歪 1.5mm 的尾钩后异响彻底消失。",
			actionKeys:          []string{"a_ache_drivetrain"},
			problemKey:          "p_bk_define",
			problemRuleFeedback: "附带完整三步拆装排障顺序与尾钩 1.5mm 实测定位记录，避免了盲目换件，符合规则。",
			turns: []seedChatTurn{
				{"整理我那条带现场照片的异响排障记录，总结一份从低成本到高成本的通勤车咔哒声排查顺序。", "已提炼脚踏→座管→尾钩三步排障链路，重点提醒金属传导误判中轴的常见坑。"},
			},
			hoursAgo: 174,
		},
		{
			key:        "e_bk2",
			graphKey:   "g_bike",
			authorKey:  "ache",
			title:      "晴天城市通勤把湿性链条油换成滴蜡，300 公里告别黑油蹭裤脚",
			markdown:   "在传动调校静音之后，通勤车最影响日常心情的摩擦是链条油泥蹭脏裤脚。\n\n北京干燥季节 300 公里实测对比：湿性油 80 公里即发黑粘灰；改用干性滴蜡并每 150 公里补涂一次后，链条手摸几乎无黑油且传动更安静。",
			actionKeys: []string{"a_ache_wax"},
			cites: []seedCiteSpec{
				{sourceKey: "e_bk1", stance: "adopt", opinion: selfOpinion},
			},
			problemKey:          "p_bk_discuss",
			problemRuleFeedback: "给出了 300 公里通勤下湿性油与滴蜡的泥垢与补涂周期对照，符合交流型规则。",
			turns: []seedChatTurn{
				{"延续我异响排查那篇观点，分享 300 公里通勤链条滴蜡对比湿性油的实测体验。", "已按自引规范延续前文，明确标注干燥季节 150 公里补涂周期的适用前提。"},
			},
			hoursAgo: 134,
		},
		{
			key:        "e_bk3",
			graphKey:   "g_bike",
			authorKey:  "gubei",
			title:      "城区混合路面通勤放弃 28C 竞赛胎，35C 防刺胎 600 公里零扎胎更省心",
			markdown:   "同样西安城区混合路面各骑 600 公里实测：28C 竞赛胎虽然均速快 1.1 km/h，但累计扎胎 3 次、迟到 2 回；\n\n换成 **35C 防刺外胎**后实现 600 公里零扎胎，过减速带和井盖时的手腕冲击明显下降，对通勤场景性价比远超盲目减重。",
			actionKeys: []string{"a_gubei_tire"},
			cites: []seedCiteSpec{
				{sourceKey: "e_bk1", stance: "adopt", opinion: "认同通勤车优先解决高频故障而非堆贵件的思路，选对防刺宽胎能大幅降低半路修车率"},
			},
			problemKey:          "p_bk_define",
			problemRuleFeedback: "以双组 600 公里扎胎次数（3 次→0 次）与均速差（1.1 km/h）量化通勤外胎取舍，符合规则。",
			turns: []seedChatTurn{
				{"认可阿澈不盲目换贵件的思路，结合我 28C 和 35C 各骑 600 公里的扎胎记录，论证通勤该选宽防刺胎。", "已将均速权衡与零扎胎收益并列呈现，精准对接通勤低故障目标。"},
			},
			hoursAgo: 118,
		},
		{
			key:        "e_bk4",
			graphKey:   "g_bike",
			authorKey:  "miao",
			title:      "南方雨季通勤把胎压降到 55 PSI 配树脂片，湿地刹停短 1.4 米且慎用纯滴蜡",
			markdown:   "在南方多雨沿海城市通勤，干燥气候下的保养经验必须修正边界：\n\n1. 32C 外胎从 75 PSI 降到 **55 PSI** 配合树脂来令片，22 km/h 湿地刹停距离缩短约 **1.4 米**且过弯不打滑；\n2. 连续雨天纯滴蜡冲刷衰减极快，建议雨季切回中轻度全天候链条油，晴天再恢复滴蜡。",
			actionKeys: []string{"a_miao_bike_rain"},
			cites: []seedCiteSpec{
				{sourceKey: "e_bk2", stance: "doubt", opinion: "质疑滴蜡在南方连续雨季的耐久度：大雨冲刷衰减快，雨季仍需全天候油过渡"},
				{sourceKey: "e_bk3", stance: "adopt", opinion: "认同通勤优先稳与防滑，宽胎配较低胎压在湿滑柏油路收益更大"},
			},
			problemKey:          "p_bk_define",
			problemRuleFeedback: "补充了南方雨季胎压（75→55 PSI）与湿地制动距离（-1.4 米）实测，并界定了滴蜡的气候边界，符合规则。",
			turns: []seedChatTurn{
				{"质疑阿澈滴蜡在南方连续雨季的适用性，认可顾北宽胎稳健思路，用我厦门雨季 55 PSI 刹停实测写一条雨季通勤规范。", "已分别标注质疑与认可立场，突出 55 PSI 与 1.4 米刹停缩短数据及雨季链油切换边界。"},
			},
			hoursAgo: 110,
		},
		{
			key:        "e_bk5",
			graphKey:   "g_bike",
			authorKey:  "ache",
			title:      "夜骑补光选 400 流明德规截止线前灯 + 呼吸常亮尾灯，照清路面也不晃行人",
			markdown:   "补齐机械静音、防刺宽胎与雨季胎压后，夜间辅路通勤的安全短板在于照明方式。\n\n无路灯路段实测：400 流明带**德规截止线**前灯把光束压在路面，对向行人不再抬手遮眼；尾灯用呼吸常亮而非高频爆闪，更利于后方机动车判断真实车距。",
			actionKeys: []string{"a_ache_light"},
			cites: []seedCiteSpec{
				{sourceKey: "e_bk3", stance: "adopt", opinion: "宽胎稳住夜骑暗坑容错，配合截止线前灯提前看清井盖和碎石"},
				{sourceKey: "e_bk4", stance: "adopt", opinion: "采纳雨季降胎压与气候分级思路，夜雨路面更需低眩光铺光"},
			},
			problemKey:          "p_bk_discuss",
			problemRuleFeedback: "基于无路灯辅路实测，明确给出截止线前灯与呼吸常亮尾灯的夜间安全配置，符合交流型规则。",
			turns: []seedChatTurn{
				{"承接顾北的防刺宽胎和喵酱的雨季安全思路，分享我无路灯路段测出来的截止线前灯与呼吸尾灯经验。", "已串联夜间暗坑视野与对向防眩光要点，满足交流型问题要求。"},
			},
			hoursAgo: 68,
		},

		// ══════════════════════════════════════════════════════════════
		// 图 5：长期跑步与睡眠恢复实验（g_run · 5 篇）
		// ══════════════════════════════════════════════════════════════
		{
			key:                 "e_run1",
			graphKey:            "g_run",
			authorKey:           "zhouhe",
			title:               "24℃ 10 公里有氧跑在第 4 和第 7 公里小口补电解质，心率漂移压在 4 bpm 内",
			markdown:            "很多跑者把 10 公里后程掉速归咎于耐力不足，忽略了轻度脱水引发的心率漂移。\n\n同路线 24℃ 5:45 配速对照：全程不补水第 7 公里后心率漂移 **+11 bpm**；在第 4 与第 7 公里各小口补 120ml 电解质水，后程心率漂移被稳稳压在 **+4 bpm** 以内。",
			actionKeys:          []string{"a_zhouhe_drift"},
			problemKey:          "p_run_define",
			problemRuleFeedback: "给出了 24℃ 10 公里同配速下的补水节点与心率漂移（+11→+4 bpm）实测对照，符合规则。",
			turns: []seedChatTurn{
				{"整理我 24℃ 10 公里补水与不补水的心率漂移对照，强调轻度脱水对后程心率的影响。", "已清晰呈现 4km / 7km 补水节点与 +11→+4 bpm 漂移差异，结论直接可复用。"},
			},
			hoursAgo: 160,
		},
		{
			key:        "e_run2",
			graphKey:   "g_run",
			authorKey:  "zhouhe",
			title:      "配速不变把步频从 166 提到 178，着地点收近重心后 12 公里膝外侧不再酸胀",
			markdown:   "解决代谢与补水稳定后，决定能否跑过一整年的是关节负荷控制。\n\n用节拍器配合短步幅连续跑 4 周，将步频从 **166 提升至 178**，在配速不变的情况下落地点收近身体重心下方，过去超过 12 公里必现的膝外侧酸胀彻底消失。",
			actionKeys: []string{"a_zhouhe_cadence"},
			cites: []seedCiteSpec{
				{sourceKey: "e_run1", stance: "adopt", opinion: selfOpinion},
			},
			problemKey:          "p_run_define",
			problemRuleFeedback: "以 4 周节拍器训练与步频 166→178 对照说明关节减负效果，符合定义型规则。",
			turns: []seedChatTurn{
				{"延续我心率稳定那篇观点，补充 4 周把步频从 166 提到 178 后膝外侧不再酸胀的实录。", "已按自引规范延续前文，突出“配速不变、缩短步幅、着地点靠近重心”三个实操关键点。"},
			},
			hoursAgo: 106,
		},
		{
			key:        "e_run3",
			graphKey:   "g_run",
			authorKey:  "qiao",
			title:      "11℃ 低温晨跑把动态热身拉满 8 分钟，前 2 公里心率可低 16 bpm",
			markdown:   "前人解决了中后程心率漂移，而在秋冬季低温晨跑里，**前 2 公里心率飙高与呼吸发紧**才是劝退主因。\n\n11℃、5:40 配速对照实测：直接起步前 2 公里心率冲至 **162 bpm**；先做 8 分钟高抬腿与踝髋动态热身后，同配速前 2 公里心率稳在 **146 bpm**。",
			actionKeys: []string{"a_qiao_run_warmup"},
			cites: []seedCiteSpec{
				{sourceKey: "e_run1", stance: "adopt", opinion: "认可全程稳控心率漂移的思路，补充低温环境下前 2 公里必须靠 8 分钟动态热身压住心率尖峰"},
			},
			problemKey:          "p_run_define",
			problemRuleFeedback: "以 11℃ 同路线对照量化 8 分钟动态热身对前 2 公里心率（162→146 bpm）的稳定作用，符合规则。",
			turns: []seedChatTurn{
				{"承接周禾的后程心率漂移观点，用我 11℃ 晨跑 8 分钟动态热身 162→146 bpm 的实测补齐低温开跑前半程。", "已与后程补水形成前后程心率稳控闭环，严格保留 11℃ 与 5:40 配速实测前提。"},
			},
			hoursAgo: 96,
		},
		{
			key:        "e_run4",
			graphKey:   "g_run",
			authorKey:  "bailu",
			title:      "跑量涨不上去未必是腿不够强：把最后一口咖啡提前到 14:00，深睡多出 24 分钟",
			markdown:   "只盯跑中配速和热身还不够，**隐性睡眠债会直接抬高次日静息心率并拖垮恢复**。\n\n两周手表监测对照：16:00 后喝美式虽然能睡着，但深睡平均少 **24 分钟**、晨起静息心率高 4 bpm；把咖啡因截止点提前到 **14:00** 后，入睡潜伏期稳在 15 分钟内，晨跑体感轻盈得多。",
			actionKeys: []string{"a_bailu_caffeine"},
			cites: []seedCiteSpec{
				{sourceKey: "e_run1", stance: "doubt", opinion: "质疑仅靠跑中补水就能稳心率：若前夜深睡不足，晨起静息心率本身就偏高 4 bpm"},
				{sourceKey: "e_run3", stance: "adopt", opinion: "认可晨跑前 8 分钟热身，而前夜优质深睡能让热身后的心率落点更低"},
			},
			problemKey:          "p_run_discuss",
			problemRuleFeedback: "以两周手表深睡（+24 分钟）与静息心率（-4 bpm）对照数据论证 14:00 咖啡因红线，符合交流型规则。",
			turns: []seedChatTurn{
				{"提醒周禾单看跑中补水不够、睡眠债也会抬高静息心率，同时认可乔的低温热身，用我两周咖啡因 14:00 截止记录写一条恢复建议。", "已分别标注质疑与认可立场，完整呈现 24 分钟深睡差与 4 bpm 静息心率变化。"},
			},
			hoursAgo: 80,
		},
		{
			key:        "e_run5",
			graphKey:   "g_run",
			authorKey:  "gubei",
			title:      "周中用 40 分钟高踏频低阻骑行替代恢复跑，维持有氧心率同时明显减负跟腱",
			markdown:   "对于周跑量 30 公里以上的业余跑者，硬塞低配速“垃圾恢复跑”反而累积跟腱微小劳损。\n\n把周四 6 公里恢复跑替换为 **40 分钟 90 踏频低阻骑行**后，心率同样稳在 135 bpm 有氧区，周末长距离跑时的跟腱紧绷感明显消失。",
			actionKeys: []string{"a_gubei_cross"},
			cites: []seedCiteSpec{
				{sourceKey: "e_run2", stance: "adopt", opinion: "承接周禾的关节减负目标，在提高步频外引入无冲击骑行进一步降低周中跟腱负荷"},
				{sourceKey: "e_run4", stance: "adopt", opinion: "认可恢复优先于硬堆里程的理念，交叉训练配 14:00 咖啡因红线恢复更快"},
				{sourceKey: "e_bk1", stance: "adopt", opinion: "跨图采纳阿澈把通勤车传动调到顺手静音的排障前提，才能稳稳维持 90 高踏频恢复骑"},
			},
			problemKey:          "p_run_discuss",
			problemRuleFeedback: "给出 40 分钟 90 踏频 135 bpm 交叉训练替代恢复跑的真实跟腱负荷对照，符合交流型规则。",
			turns: []seedChatTurn{
				{"综合周禾的减负目标和白露的恢复理念，再跨图引用阿澈的通勤车静音排障，分享我用低阻骑行替代恢复跑的实测。", "已打通跑步恢复与骑行交叉训练的跨图引用链，清晰保留 90 踏频与 135 bpm 心率参数。"},
			},
			hoursAgo: 50,
		},

		// ══════════════════════════════════════════════════════════════
		// 图 6：极简书桌与深度工作环境（g_desk · 4 篇 · 3 篇本图互引 + 1 篇纯跨图孤立观点）
		// ══════════════════════════════════════════════════════════════
		{
			key:                 "e_desk1",
			graphKey:            "g_desk",
			authorKey:           "bailu",
			title:               "加班或夜班后只做 10 分钟“收杂物+3 行便签+手机离桌”复位，次日零启动阻力",
			markdown:            "复杂收纳系统往往撑不过一周。连续 21 天实验证明，真正可长期坚持的桌面复位只有三步：\n\n1. 收走水杯和杂物；\n2. 用 3 行便签写下明日唯一首要动作；\n3. 手机放到门厅充电。\n\n21 天完成率 **90%**，次日坐下不再先发呆 20 分钟。",
			actionKeys:          []string{"a_bailu_reset"},
			problemKey:          "p_desk_define",
			problemRuleFeedback: "提供了连续 21 天 90% 完成率的三步极简复位法与启动体感对比，符合定义型规则。",
			turns: []seedChatTurn{
				{"整理我连续 21 天夜班后 10 分钟桌面复位实录，强调“只留三步”才是坚持下来的关键。", "已提炼三步极简复位清单并突出 21 天 90% 完成率，贴合低阻力启动目标。"},
			},
			hoursAgo: 144,
		},
		{
			key:        "e_desk2",
			graphKey:   "g_desk",
			authorKey:  "miao",
			title:      "把桌面复位进一步压到睡前 3 分钟“三件套”，次日 2 分钟内开工比例升至 86%",
			markdown:   "承接 10 分钟极简复位的思路，对于非夜班居家办公场景，把动作再压缩到**睡前 3 分钟清空到仅剩显示器、键盘与水杯**，执行阻力几乎归零。\n\n连续 14 天记录显示：次日坐下后 **2 分钟内直接进入第一项任务**的比例从 35% 跃升至 **86%**。",
			actionKeys: []string{"a_miao_desk_clear"},
			cites: []seedCiteSpec{
				{sourceKey: "e_desk1", stance: "adopt", opinion: "认可低阻力复位核心逻辑，将步骤进一步压到睡前 3 分钟清桌面以适配常规工作日"},
			},
			problemKey:          "p_desk_define",
			problemRuleFeedback: "给出连续 14 天开工启动比例从 35% 提升至 86% 的量化对照，成功将复位成本压到 3 分钟，符合规则。",
			turns: []seedChatTurn{
				{"承接白露的 10 分钟复位法，用我 14 天睡前 3 分钟清桌 35%→86% 快速开工的数据进一步收敛耗时。", "已精准对比 10 分钟与 3 分钟场景差异，突出 86% 快速启动率这一可验证结果。"},
			},
			hoursAgo: 136,
		},
		{
			key:        "e_desk3",
			graphKey:   "g_desk",
			authorKey:  "miao",
			title:      "晚间写作把屏幕挂灯从 5500K 调回 4000K，眼干减轻且不再拖慢入睡节律",
			markdown:   "桌面清空解决的是视觉噪声，而晚间深度写作常被忽略的变量是**色温对睡眠节律的反噬**。\n\n连续 6 晚同亮度对照：5500K 冷白光虽然前 40 分钟提神，但 23 点后眼干明显且入睡推迟约 30 分钟；切回 **4000K 暖白光配低照度背景灯**后，写作 90 分钟眼部更舒适且入睡顺畅。",
			actionKeys: []string{"a_miao_lighting"},
			cites: []seedCiteSpec{
				{sourceKey: "e_desk1", stance: "adopt", opinion: "承接桌面复位服务于次日状态的思路，补充晚间光照色温对次日精力同样关键"},
				{sourceKey: "e_run4", stance: "adopt", opinion: "跨图采纳白露关于守护夜间入睡节律的实测观点，把 14:00 控咖啡与晚间 4000K 暖光联动起来"},
			},
			problemKey:          "p_desk_discuss",
			problemRuleFeedback: "通过 6 晚 5500K 与 4000K 色温对照，量化了眼干体感与 30 分钟入睡延迟差异，符合交流型规则。",
			turns: []seedChatTurn{
				{"承接白露的桌面复位，并跨图引用她在跑步图里的 14:00 咖啡因睡眠观点，分享我 4000K 与 5500K 挂灯 6 晚实测。", "已串联桌面环境与夜间节律两条线索，明确写出 30 分钟入睡延迟与 90 分钟写作体感差异。"},
			},
			hoursAgo: 74,
		},
		{
			key:        "e_desk4",
			graphKey:   "g_desk",
			authorKey:  "luwei",
			title:      "深度工作前给外部参考补写 1 句“失效边界”，比换笔记软件更能减少返工",
			markdown:   "除物理桌面外，信息桌面同样决定深度工作质量。在 10 篇实操笔记中强制为每条外部参考补写 **“何时失效”** 后，一个月内回看复用时的踩坑率从 **40% 降至 10%**。\n\n这条习惯与 AI 协作中先立契约、按需检索高度一致：先清掉模糊前提，专注力才不会浪费在事后返工上。",
			actionKeys: []string{"a_luwei_checklist"},
			cites: []seedCiteSpec{
				// 刻意仅引用跨图观点（0 条本图连线），自然展示本图列表完整可见 + 节点关系图过滤孤立节点横幅 + 跨图溯源链接！
				{sourceKey: "e_ai4", stance: "adopt", opinion: "跨图采纳沈砚的按需索引理念，给信息桌面降噪远胜盲目堆砌参考资料"},
				{sourceKey: "e_ai6", stance: "adopt", opinion: "跨图呼应乔的契约前置原则，把适用边界写清楚能把后续复用踩坑率压到 10%"},
			},
			problemKey:          "p_desk_discuss",
			problemRuleFeedback: "以 10 篇笔记一个月复用踩坑率（40%→10%）证明信息环境降噪对深度工作的直接价值，符合交流型规则。",
			turns: []seedChatTurn{
				{"我想在书桌与深度工作图里跨图引用沈砚的按需检索和乔的契约前置，结合我 10 篇笔记踩坑率从 40% 降到 10% 的复盘，谈谈信息桌面减法。", "已完成跨图引用整合，将物理桌面减法自然延伸至信息桌面边界管理。"},
			},
			hoursAgo: 64,
		},
	}
}
