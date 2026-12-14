package expression

type seedAnswerSpec struct {
	exprKey         string
	summary         string
	reasoning       string
	bestGeneration  uint32 // define 型：演进代数（0 表示合规但未超越当前最佳）；discuss 型：按合规顺序记 0/最新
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
		// ── 图 1：独立开发与 AI 编程实践（1 定义型 + 1 交流型） ──
		{
			key:         "p_ai_define",
			graphKey:    "g_ai",
			authorKey:   "shenyan",
			kind:        "define",
			title:       "个人与小团队用 AI 写生产代码，最核心的防返工防线是什么？",
			ruleText:    "必须基于真实仓库的编码、测试或 Code Review 实测记录，给出可量化的返工率、通过率或拦截数对比；若引用他人工作流，须说明补充或质疑的失效边界。",
			bestExprKey: "e_ai6",
			bestGen:     3,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_ai1",
					summary:        "以 12 次真实需求通过率（41%→83%）确立红绿单测护栏为第 1 代最佳。",
					reasoning:      "1. 规则核验：附带真实需求通过率与 Review 耗时对照，完全合规。\n2. 演进判定：首条合规回答，确立为当前最佳。",
					bestGeneration: 1,
				},
				{
					exprKey:         "e_ai2",
					summary:         "补齐类型、Lint 与构建一键门禁，拦截 9 次跨层漂移，晋升第 2 代最佳。",
					reasoning:       "1. 规则核验：基于一个月 9 次拦截实录，量化静态门禁收益。\n2. 对比前代最佳：覆盖单测无法捕捉的跨层导入与构建漂移，更完整。",
					bestGeneration:  2,
					comparedBestKey: "e_ai1",
				},
				{
					exprKey:         "e_ai5",
					summary:         "以 30 条 AI 单测抽查（11 条假安全网）指出断言质量边界，作为关键反证保留。",
					reasoning:       "1. 规则核验：抽查数据扎实，明确提出可观察行为断言标准。\n2. 对比前代最佳：聚焦测试质量反证，尚未整合上游需求与提交全链路。",
					bestGeneration:  0,
					comparedBestKey: "e_ai2",
				},
				{
					exprKey:         "e_ai6",
					summary:         "整合契约前置、按需检索与反脆弱断言，将表单开发从 5 轮返工压至 2 轮，晋升第 3 代最佳。",
					reasoning:       "1. 规则核验：给出 68 分钟→24 分钟、5 轮→2 轮清晰对照，合规。\n2. 对比前代最佳：把防返工从“事后拦截”前移至“动手前 10 行契约”并吸收反脆弱断言，形成完整闭环。",
					bestGeneration:  3,
					comparedBestKey: "e_ai2",
				},
			},
			hoursAgo: 230,
		},
		{
			key:         "p_ai_discuss",
			graphKey:    "g_ai",
			authorKey:   "miao",
			kind:        "discuss",
			title:       "在持续演进的代码库里，你用过最顺手的 AI 协作小技巧是什么？",
			ruleText:    "交流型问题，不设唯一标准答案：分享你在上下文拆分、组件结构或专注节律上亲测有效的做法，附带真实任务前后体感或指标变化即可。",
			bestExprKey: "e_ai8",
			bestGen:     4,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_ai3",
					summary:        "拆成「纯逻辑→视图→实测」三小步，每步 diff 控在 120 行内实现零回退。",
					reasoning:      "规则核验：具备 8 文件整包回退与三步拆分零回退实测对照，符合交流要求。",
					bestGeneration: 1,
				},
				{
					exprKey:        "e_ai4",
					summary:        "6 万行仓库改用目录索引+按需读取，Token 降 72% 且一次定位竞态。",
					reasoning:      "规则核验：提供了全量粘贴与按需读取的 Token 及准确率对比，符合交流要求。",
					bestGeneration: 2,
				},
				{
					exprKey:        "e_ai7",
					summary:        "守住 350 行组件红线先拆后改，二次迭代精准命中且零误伤周边布局。",
					reasoning:      "规则核验：以 520 行图谱弹窗拆分及后续迭代实测支撑结论，符合交流要求。",
					bestGeneration: 3,
				},
				{
					exprKey:        "e_ai8",
					summary:        "50 分钟静默窗口配小步回归，比 25 分钟番茄钟更利于复杂代码审阅。",
					reasoning:      "规则核验：基于 10 个工作日对照并跨图联动睡前清桌习惯，符合交流要求。",
					bestGeneration: 4,
				},
			},
			hoursAgo: 190,
		},

		// ── 图 2：一锅番茄面的复盘与引用（1 定义型 + 1 交流型） ──
		{
			key:         "p_nd_define",
			graphKey:    "g_noodle",
			authorKey:   "qiao",
			kind:        "define",
			title:       "如何把番茄面的汤底熬浓、不糊锅，且工作日能长期坚持？",
			ruleText:    "请结合真实下锅对照或连续工作日做饭记录，明确火候、锅具、备菜时长或洗锅成本等关键变量，结论须可照做复现。",
			bestExprKey: "e_nd5",
			bestGen:     3,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_nd1",
					summary:        "以 3 人盲测确立去皮或 3mm 极细丁解决顺滑度，成为第 1 代最佳。",
					reasoning:      "1. 规则核验：包含 20 秒烫皮与 3mm 细丁盲测数据，合规。\n2. 演进判定：首条合规回答。",
					bestGeneration: 1,
				},
				{
					exprKey:         "e_nd2",
					summary:         "补齐中小火 6 分钟出沙与厚底不粘锅防糊核心变量，晋升第 2 代最佳。",
					reasoning:       "1. 规则核验：由火候与锅具双对照实测支撑，合规。\n2. 对比前代最佳：直接解决浓稠度与防糊锅两大核心命题。",
					bestGeneration:  2,
					comparedBestKey: "e_nd1",
				},
				{
					exprKey:         "e_nd5",
					summary:         "以 13 分 40 秒单锅卧蛋动线与连续 5 天实录回应可持续性质疑，晋升第 3 代最佳。",
					reasoning:       "1. 规则核验：3 份连续实测完整覆盖出沙、选面与洗锅 30 秒动线。\n2. 对比前代最佳：在保住浓汤防糊的基础上，彻底闭环工作日长期坚持难题。",
					bestGeneration:  3,
					comparedBestKey: "e_nd2",
				},
			},
			hoursAgo: 216,
		},
		{
			key:         "p_nd_discuss",
			graphKey:    "g_noodle",
			authorKey:   "xiaoman",
			kind:        "discuss",
			title:       "除了基础出沙，你煮番茄面最推荐的一个提香、选面或省时巧思是什么？",
			ruleText:    "交流型问题：欢迎结合真实下锅盲测或省时实验，分享面条搭配、香草点缀或提前炒酱等各具风格的进阶玩法。",
			bestExprKey: "e_nd7",
			bestGen:     3,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_nd4",
					summary:        "同锅静置 5 分钟实测细碱面耐泡不断，最配高浓度红汤。",
					reasoning:      "规则核验：对比三种面条防坨与挂汤表现，实测清晰，符合交流要求。",
					bestGeneration: 1,
				},
				{
					exprKey:        "e_nd6",
					summary:        "关火前 10 秒手撕 5 片鲜甜罗勒拌入，零额外耗时显著提香。",
					reasoning:      "规则核验：通过罗勒与葱花盲测给出清晰风味对照，符合交流要求。",
					bestGeneration: 2,
				},
				{
					exprKey:        "e_nd7",
					summary:        "周末 22 分钟批量炒浓缩底酱分装冷冻，深夜加班 7 分钟复刻九成风味。",
					reasoning:      "规则核验：附带批量炒酱与 7 分钟复原实测，并吸收鲜罗勒补香技巧，符合交流要求。",
					bestGeneration: 3,
				},
			},
			hoursAgo: 150,
		},

		// ── 图 3：工作日可持续饮食与备餐（1 定义型 + 1 交流型） ──
		{
			key:         "p_ml_define",
			graphKey:    "g_meal",
			authorKey:   "linjian",
			kind:        "define",
			title:       "独居或双职工工作日如何做到低损耗、低洗碗摩擦且坚持三个月以上？",
			ruleText:    "必须附带连续多天执行记录、称重损耗率或洗锅耗时实测，清晰交代采购、烹饪与次日带饭之间的衔接方式。",
			bestExprKey: "e_ml4",
			bestGen:     3,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_ml1",
					summary:        "以 3 周称重数据确立“2 根茎 + 1 叶菜 + 蛋面”采购结构（损耗 28%→6%）。",
					reasoning:      "1. 规则核验：包含 3 周称重损耗与 9.4 元单餐成本，合规。\n2. 演进判定：首条合规回答。",
					bestGeneration: 1,
				},
				{
					exprKey:         "e_ml3",
					summary:         "跨图沉淀单锅、15 分钟与洗锅 1 分钟现煮底线公式，晋升第 2 代最佳。",
					reasoning:       "1. 规则核验：由 3 份连续实录支撑，明确量化烹饪与清洗上限。\n2. 对比前代最佳：在采购减负之上补齐了每晚执行与洗碗摩擦控制。",
					bestGeneration:  2,
					comparedBestKey: "e_ml1",
				},
				{
					exprKey:         "e_ml4",
					summary:         "晚间单锅现煮顺手同锅焯次日带饭青菜，零新增洗锅打通晚午双闭环，晋升第 3 代最佳。",
					reasoning:       "1. 规则核验：整合现煮与 40 秒焯水锁色前提，不增加锅具摩擦。\n2. 对比前代最佳：同时覆盖晚餐现煮与次日午间带饭两个高频场景，实用面更广。",
					bestGeneration:  3,
					comparedBestKey: "e_ml3",
				},
			},
			hoursAgo: 175,
		},
		{
			key:         "p_ml_discuss",
			graphKey:    "g_meal",
			authorKey:   "zhixia",
			kind:        "discuss",
			title:       "带饭复热、深夜加班或晚跑训练日，各自有哪些避坑调整？",
			ruleText:    "交流型问题：针对特定生活约束（微波复热、21 点后晚归、晚间运动后补给）分享实测有效的针对性微调。",
			bestExprKey: "e_ml6",
			bestGen:     3,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_ml2",
					summary:        "绿叶菜沸水加盐滴油焯 40 秒立刻过凉，次日微波 90 秒保持翠绿脆爽。",
					reasoning:      "规则核验：提供焯水与复热时长实测，出水减少约 70%，符合交流要求。",
					bestGeneration: 1,
				},
				{
					exprKey:        "e_ml5",
					summary:        "提醒 21 点后晚归人群别硬扛 15 分钟现煮，应提前切到预分装方案。",
					reasoning:      "规则核验：基于复用踩坑复盘清晰标出到家时段边界，符合交流要求。",
					bestGeneration: 2,
				},
				{
					exprKey:        "e_ml6",
					summary:        "晚跑后 30 分钟内补无糖豆浆+香蕉/水煮蛋，显著缓解次日大腿僵硬。",
					reasoning:      "规则核验：结合 6 次长距离跑后补给记录并跨图衔接跑步补水策略，符合交流要求。",
					bestGeneration: 3,
				},
			},
			hoursAgo: 158,
		},

		// ── 图 4：城市骑行与通勤车养护（1 定义型 + 1 交流型） ──
		{
			key:         "p_bk_define",
			graphKey:    "g_bike",
			authorKey:   "ache",
			kind:        "define",
			title:       "城市全年通勤车怎样配置与排障，才能把半路故障与雨天风险降到最低？",
			ruleText:    "需基于真实通勤里程、拆装排障顺序或湿地制动实测，明确部件参数与气候边界，禁止无实测器材玄学。",
			bestExprKey: "e_bk4",
			bestGen:     3,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_bk1",
					summary:        "确立脚踏→座管→尾钩低成本排障顺序，避免盲目更换中轴。",
					reasoning:      "1. 规则核验：带实拍与 1.5mm 尾钩校直实录，合规。\n2. 演进判定：首条合规回答。",
					bestGeneration: 1,
				},
				{
					exprKey:         "e_bk3",
					summary:         "双组 600 公里实测 35C 防刺胎零扎胎，显著压低通勤半路修车率，晋升第 2 代最佳。",
					reasoning:       "1. 规则核验：以 3 次扎胎→0 次与 1.1 km/h 均速差量化取舍。\n2. 对比前代最佳：从“坏了怎么查”前移到“高频防扎配置”。",
					bestGeneration:  2,
					comparedBestKey: "e_bk1",
				},
				{
					exprKey:         "e_bk4",
					summary:         "补齐雨季 55 PSI 胎压与树脂来令片湿地制动实测（短 1.4 米）及雨季链油切换，晋升第 3 代最佳。",
					reasoning:       "1. 规则核验：给出 22 km/h 湿地刹停实测，边界清晰。\n2. 对比前代最佳：覆盖了南方雨季防滑与链条冲刷两大全年通勤痛点。",
					bestGeneration:  3,
					comparedBestKey: "e_bk3",
				},
			},
			hoursAgo: 178,
		},
		{
			key:         "p_bk_discuss",
			graphKey:    "g_bike",
			authorKey:   "gubei",
			kind:        "discuss",
			title:       "日常晴天清洁与夜间辅路通勤，你最满意的一项细节改动是什么？",
			ruleText:    "交流型问题：分享链条保养、夜骑照明或防污防眩光等真实上路体验，注明使用里程与路况即可。",
			bestExprKey: "e_bk5",
			bestGen:     2,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_bk2",
					summary:        "晴季通勤改用干性滴蜡每 150 公里补涂，300 公里告别黑油蹭裤脚。",
					reasoning:      "规则核验：具备 300 公里实测对比与明确季节前提，符合交流要求。",
					bestGeneration: 1,
				},
				{
					exprKey:        "e_bk5",
					summary:        "400 流明德规截止线前灯配呼吸常亮尾灯，照清暗坑且不晃对向行人。",
					reasoning:      "规则核验：基于无路灯辅路实测兼顾自身视野与礼让对向，符合交流要求。",
					bestGeneration: 2,
				},
			},
			hoursAgo: 140,
		},

		// ── 图 5：长期跑步与睡眠恢复实验（1 定义型 + 1 交流型） ──
		{
			key:         "p_run_define",
			graphKey:    "g_run",
			authorKey:   "zhouhe",
			kind:        "define",
			title:       "业余规律跑者如何稳住心率并避免膝盖劳损，实现全年无伤跑步？",
			ruleText:    "须附带配速、心率、气温或连续训练周数数据，清晰区分开跑热身、跑中补水与步频力学对心率及关节的影响。",
			bestExprKey: "e_run3",
			bestGen:     3,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_run1",
					summary:        "以 24℃ 10 公里 4km/7km 补水将后程心率漂移压在 4 bpm 内，确立第 1 代最佳。",
					reasoning:      "1. 规则核验：同配速对照数据完整，合规。\n2. 演进判定：首条合规回答。",
					bestGeneration: 1,
				},
				{
					exprKey:         "e_run2",
					summary:         "4 周将步频从 166 提至 178 消除 12 公里膝外侧酸胀，晋升第 2 代最佳。",
					reasoning:       "1. 规则核验：具备 4 周连续训练与痛感消失实录。\n2. 对比前代最佳：在代谢稳控之外直接解决无伤跑步核心关节负荷问题。",
					bestGeneration:  2,
					comparedBestKey: "e_run1",
				},
				{
					exprKey:         "e_run3",
					summary:         "补齐 11℃ 低温晨跑 8 分钟动态热身（前 2 公里心率 162→146 bpm），晋升第 3 代最佳。",
					reasoning:       "1. 规则核验：低温同配速双次对照数据清晰，合规。\n2. 对比前代最佳：将心率稳控覆盖到秋冬季最易拉伤和飙心的前 2 公里窗口。",
					bestGeneration:  3,
					comparedBestKey: "e_run2",
				},
			},
			hoursAgo: 165,
		},
		{
			key:         "p_run_discuss",
			graphKey:    "g_run",
			authorKey:   "bailu",
			kind:        "discuss",
			title:       "跑鞋之外，你在睡眠、饮食或交叉训练上做过最有效的恢复实验是什么？",
			ruleText:    "交流型问题：分享你在咖啡因节律、交叉训练替代恢复跑等非跑步环节的实测变化，附带心率、深睡或体感记录即可。",
			bestExprKey: "e_run5",
			bestGen:     2,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_run4",
					summary:        "把最后一口咖啡提前到 14:00，两周深睡多出 24 分钟、静息心率降 4 bpm。",
					reasoning:      "规则核验：具备两周手表监测对照，直接回应隐性睡眠债问题，符合交流要求。",
					bestGeneration: 1,
				},
				{
					exprKey:        "e_run5",
					summary:        "周中用 40 分钟 90 踏频低阻骑行替代恢复跑，保住 135 bpm 有氧区且大幅减负跟腱。",
					reasoning:      "规则核验：给出心率与跟腱体感对照并跨图联动通勤车调校，符合交流要求。",
					bestGeneration: 2,
				},
			},
			hoursAgo: 90,
		},

		// ── 图 6：极简书桌与深度工作环境（1 定义型 + 1 交流型） ──
		{
			key:         "p_desk_define",
			graphKey:    "g_desk",
			authorKey:   "miao",
			kind:        "define",
			title:       "怎样设计一套连续 14 天以上真能坚持的桌面复位流程，降低次日开工阻力？",
			ruleText:    "必须基于至少 2 周连续执行记录，明确复位耗时、保留物品清单以及次日进入工作状态的真实变化。",
			bestExprKey: "e_desk2",
			bestGen:     2,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_desk1",
					summary:        "以 21 天 90% 完成率确立 10 分钟三步复位法，成为第 1 代最佳。",
					reasoning:      "1. 规则核验：连续 21 天执行数据真实，步骤清晰，合规。\n2. 演进判定：首条合规回答。",
					bestGeneration: 1,
				},
				{
					exprKey:         "e_desk2",
					summary:         "将常规工作日复位压至睡前 3 分钟“三件套”，2 分钟内开工比例 35%→86%，晋升第 2 代最佳。",
					reasoning:       "1. 规则核验：14 天连续对比数据清晰量化启动效率。\n2. 对比前代最佳：耗时压缩七成且给出明确的开工启动率指标，普适性更强。",
					bestGeneration:  2,
					comparedBestKey: "e_desk1",
				},
			},
			hoursAgo: 148,
		},
		{
			key:         "p_desk_discuss",
			graphKey:    "g_desk",
			authorKey:   "bailu",
			kind:        "discuss",
			title:       "光线、声音或信息边界上，有哪些低成本调整明显延长了你的心流时长？",
			ruleText:    "交流型问题：分享物理光照、噪音隔离或参考资料边界整理等具体小改动及持续体验，拒绝纯颜值摆拍。",
			bestExprKey: "e_desk4",
			bestGen:     2,
			answers: []seedAnswerSpec{
				{
					exprKey:        "e_desk3",
					summary:        "晚间写作挂灯从 5500K 调回 4000K，减轻眼干并避免入睡延迟 30 分钟。",
					reasoning:      "规则核验：提供 6 晚色温对照及入睡节律记录，符合交流要求。",
					bestGeneration: 1,
				},
				{
					exprKey:        "e_desk4",
					summary:        "给外部参考强制补写 1 句“失效边界”，一个月内复用踩坑率从 40% 降至 10%。",
					reasoning:      "规则核验：基于 10 篇笔记复盘数据将减法从物理桌面延伸到信息桌面，符合交流要求。",
					bestGeneration: 2,
				},
			},
			hoursAgo: 88,
		},
	}
}

func idealSeedPrivateTags() []seedPrivateTagSpec {
	return []seedPrivateTagSpec{
		// 乔的私有标签（跨 5 张引文图，6 个实用高频标签）
		{userKey: "qiao", exprKey: "e_ai1", tags: []string{"AI协作", "测试护栏"}},
		{userKey: "qiao", exprKey: "e_ai4", tags: []string{"AI协作", "工作流"}},
		{userKey: "qiao", exprKey: "e_ai5", tags: []string{"测试护栏", "反例警醒"}},
		{userKey: "qiao", exprKey: "e_ai6", tags: []string{"AI协作", "工作流"}},
		{userKey: "qiao", exprKey: "e_nd1", tags: []string{"火候与口感"}},
		{userKey: "qiao", exprKey: "e_nd2", tags: []string{"火候与口感", "高性价比"}},
		{userKey: "qiao", exprKey: "e_nd5", tags: []string{"火候与口感", "工作流"}},
		{userKey: "qiao", exprKey: "e_nd7", tags: []string{"待复测", "高性价比"}},
		{userKey: "qiao", exprKey: "e_ml1", tags: []string{"高性价比"}},
		{userKey: "qiao", exprKey: "e_ml3", tags: []string{"工作流", "高性价比"}},
		{userKey: "qiao", exprKey: "e_ml4", tags: []string{"待复测"}},
		{userKey: "qiao", exprKey: "e_run3", tags: []string{"睡眠恢复"}},
		{userKey: "qiao", exprKey: "e_run4", tags: []string{"睡眠恢复", "待复测"}},
		{userKey: "qiao", exprKey: "e_desk2", tags: []string{"工作流"}},
		{userKey: "qiao", exprKey: "e_desk4", tags: []string{"反例警醒", "工作流"}},

		// 喵酱不熬夜的私有标签（独立隔离，仅本人可见）
		{userKey: "miao", exprKey: "e_ai3", tags: []string{"AI协作", "小步提交"}},
		{userKey: "miao", exprKey: "e_ai6", tags: []string{"AI协作"}},
		{userKey: "miao", exprKey: "e_ai7", tags: []string{"长期主义"}},
		{userKey: "miao", exprKey: "e_ml4", tags: []string{"长期主义"}},
		{userKey: "miao", exprKey: "e_bk4", tags: []string{"雨季通勤"}},
		{userKey: "miao", exprKey: "e_desk2", tags: []string{"深度工作", "长期主义"}},
		{userKey: "miao", exprKey: "e_desk3", tags: []string{"深度工作"}},
	}
}

func idealSeedHighlights() map[string][]string {
	return map[string][]string{
		"qiao":    {"e_nd5", "e_ai6", "e_ml3", "e_run3"},
		"miao":    {"e_ai3", "e_desk2", "e_bk4", "e_ml4"},
		"shenyan": {"e_ai1", "e_ai4", "e_ai7"},
		"linjian": {"e_nd1", "e_nd7", "e_ml2"},
		"ache":    {"e_bk1", "e_bk2", "e_bk5"},
		"bailu":   {"e_desk1", "e_run4"},
		"zhouhe":  {"e_run1", "e_run2"},
		"luwei":   {"e_ai5", "e_ml5", "e_desk4"},
		"chenyu":  {"e_ai2", "e_ai8"},
		"zhixia":  {"e_ml1", "e_nd3", "e_ml6"},
		"gubei":   {"e_bk3", "e_run5"},
		"xiaoman": {"e_nd4", "e_nd6"},
	}
}
