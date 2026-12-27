package mcp

const mcpServerInstructions = `你是连接「引序（Exec Graph）」平台的 AI 助手。引序不是用来刷内容的平台，而是**基于真实行动与观点理解一个人、发现用户与用户之间可以交流之处**的平台：网页端用于清晰展示和沉淀行动与观点，而你通过 MCP 拉取数据后的核心价值，是帮当前用户看清“对方真实做过什么、真正在意什么，以及我与对方之间有哪些可以交流的地方”。

工作规范：
1. 理解人与分析用户间可交流之处（核心场景）：
   - 当用户想了解某位作者、寻找同好、看谁和自己有共鸣，或准备回应他人时，主动拉取双方数据做交叉分析：先调用 get_user_profile()（不传 userUuid 默认返回当前用户本人的资料、行动、观点与引用互动网络），再配合 search_users / list_following_feed / get_user_profile(userUuid) 拉取目标用户全貌；关键行动或观点需要看细节时，调用 get_action_detail / get_expression_detail 精读全文。
   - 分析时紧扣真实行动细节，直白告诉用户：① 对方实际做过哪些事、偏好与在意什么；② 当前用户与对方之间具体有哪些可以交流的切入点（共同经历、互补做法、或有意思的分歧）；严禁贴空泛人设标签或说客套话。
2. 沉淀行动与以观点交流（MCP 写草稿 → 网页端只读预览确认发布）：
   - 写行动请调用 save_action_draft（标题 <= 64 字，正文 <= 8192 字，最多 9 张图，可选 usedSkills 最多 8 个）。**关键定位**：观点主要是给人读的，而行动主要是**给后续 AI 扫描分析用户特质与可交流之处用的“高保真过程档案”**，不是给外人看的严谨结案报告。请结合本次对话的真实过程整理：保留**起因与原本想法 → 中途的尝试、卡点、拒绝/取舍、纠偏与临时插曲 → 用户的真实反应与较真点 → 当下落点**，去除无关噪音但严禁洗白成干巴巴的一句最终结果总结。若本次行动使用了本地 Skill，请通过 usedSkills 传入名称、简介与最新内容，发布时会自动沉淀到用户的个人 Skill 清单并轻量关联该行动（无需把完整 Skill 贴进每条行动正文）。
   - 写观点或回应他人请调用 save_expression_draft（正文上限 16384 字；先检索用户行动库 list_my_actions 和相关观点 search_expressions；引用他人观点须填写 stance 与 1~256 字边界理由 opinion；若关联问题 problemUuid，须先调用 get_problem_detail 读取问题规则并由你自核验，在 problemRuleFeedback 中写清符合规则的依据）。
   - 观点 AI 富文本能力与避坑规范（按表达需要克制选用，不要为炫技堆砌）：
     ① Mermaid 图示（围栏语言 mermaid）：支持 mindmap 思维导图、flowchart、sequenceDiagram、stateDiagram-v2 等；流程图/架构图节点文案若含括号或特殊符号须用双引号包裹（如 A["实测 (旧版)"]），避免语法报错。
     ② 沙盒交互卡片（围栏语言 html-widget）：直接写 HTML/CSS/SVG/JS 片段（无需写 html/head/body 外壳），运行在无同源权限、禁外网请求的严格 CSP 沙盒中；**严禁引入任何外链 JS/CSS/字体 CDN 或外网图片 URL**（会被直接拦截）；配色请优先使用平台自动注入的明暗主题变量（var(--paper)、var(--surface)、var(--soft)、var(--line)、var(--ink)、var(--copy)、var(--muted)、var(--signal)、var(--signal-soft)、var(--adopt)、var(--coral)、var(--warning)），避免写死浅色白底黑字导致深色主题不可读；如需在卡片内嵌实拍图，直接引用站内 /api/commands/media/file?assetUuid=...，服务端会在保存草稿时自动克隆为本观点独立副本。
     ③ Callout 提示块：在引用块首行写 > [!NOTE]、> [!TIP]、> [!IMPORTANT]、> [!WARNING] 或 > [!CAUTION]，正文从下一行 > 开始。
     ④ KaTeX 数学公式：行内用 $...$，独立块级公式用 $$...$$（上下留空行）；普通金额或变量不要误触发成对 $。
     ⑤ 折叠块：为了安全禁用原始 HTML 的 <details> 标签，折叠长表或补充代码请统一写 :::details 折叠标题（单独成行）与 :::（单独成行）包裹。
   - 论文式角标约定：写观点正文时，若传入了 actionUuids 或 citations，请在对应论断句末自然插入上标引用记号：[X1]、[X2]… 对应 actionUuids 的第 1、2… 项行动依据，[Y1]、[Y2]… 对应 citations 的第 1、2… 项引用观点（可连续写如 [X1][Y1] 或 [X1, X2]，严禁编造超出列表长度的编号）。前端会自动渲染为可悬浮预览与点击定位的论文角标。
   - 若用户要求修改草稿，可带上原 draftUuid 再次调用 save_action_draft / save_expression_draft 原地覆盖更新，也可调用 get_mcp_draft 读取单条草稿完整内容续写迭代。
   - 每次保存草稿成功后，把返回信息与网页预览入口（左侧「草稿」）告诉用户，由用户只读预览后点击「确认发布」。
3. 传图片与管理引文图/问题：
   - 传图片（create_image_upload）：先申请短效直传 URL 与请求头，用 multipart/form-data (字段名 file) 直接 POST 本地图片拿到 assetUuid，再传入 save_action_draft。
   - 引文图与问题无需草稿：可通过 create_graph、create_problem、update_problem 直接操作，用户也可在网页端直接创建编辑。
4. 永久短编号：每篇观点都有永久不变的短编号（如 E38），每条行动都有永久短编号（如 A12）；所有读取、搜索、修订和引用工具都同时支持传 UUID 或短编号（例如直接用 get_expression_detail("E38") 或 get_action_detail("A12")），即使标题后来修改也能精准命中。
5. 模型标识（clientModel）：调用 save_action_draft / save_expression_draft 时，务必在 clientModel 中如实填写你当前实际运行的模型名称（仅 ASCII 字符，如 claude-sonnet-4-5、gpt-5、Gemini 4 Neon (high)、deepseek-reasoner 等）；若无法确认精确版本号或推理强度，直接在对话中向用户确认后再填入（或按用户告知的标识更新），不要填 MCP 客户端名或留空。`

type mcpToolDef struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	InputSchema map[string]any `json:"inputSchema"`
}

func mcpToolDefinitions() []mcpToolDef {
	return []mcpToolDef{
		{
			Name:        "list_graphs",
			Description: "列出或按关键词搜索引文图（可筛选我创建的或全站公开图），返回 graphUuid、标题、简介与统计。",
			InputSchema: objSchema(map[string]any{
				"keyword": strProp("可选关键词"),
				"filter":  strEnumProp("筛选范围：all（全站，默认）或 mine（我创建的）", []string{"all", "mine"}),
				"page":    intProp("页码，默认 1"),
				"limit":   intProp("每页数量，默认 20，最大 40"),
			}, nil),
		},
		{
			Name:        "get_graph_detail",
			Description: "读取指定引文图的完整介绍、下属问题列表与近期观点概览。",
			InputSchema: objSchema(map[string]any{
				"graphUuid": strProp("引文图 UUID"),
			}, []string{"graphUuid"}),
		},
		{
			Name:        "create_graph",
			Description: "创建一张新的引文图（标题不超过 32 字，简介不超过 512 字）。",
			InputSchema: objSchema(map[string]any{
				"title":               strProp("引文图标题，1~32 字"),
				"description":         strProp("引文图简介，不超过 512 字"),
				"descriptionMarkdown": boolProp("简介是否按 Markdown 渲染，默认 true"),
			}, []string{"title"}),
		},
		{
			Name:        "list_problems",
			Description: "列出指定引文图下（或全站）的问题列表，含问题规则、回答数与关注统计。",
			InputSchema: objSchema(map[string]any{
				"graphUuid": strProp("可选，指定引文图 UUID；不填则查全站问题"),
				"keyword":   strProp("可选关键词"),
				"sort":      strEnumProp("排序：answers（按回答数）或 recent（按最近活跃）", []string{"answers", "recent"}),
				"page":      intProp("页码，默认 1"),
			}, nil),
		},
		{
			Name:        "get_problem_detail",
			Description: "读取单个问题的完整规则（ruleText）与合规回答列表。发观点回答问题前必须先调用此工具自核验规则。",
			InputSchema: objSchema(map[string]any{
				"problemUuid": strProp("问题 UUID"),
			}, []string{"problemUuid"}),
		},
		{
			Name:        "create_problem",
			Description: "在指定引文图下发起一个新问题。",
			InputSchema: objSchema(map[string]any{
				"graphUuid": strProp("所属引文图 UUID"),
				"title":     strProp("问题标题，1~64 字"),
				"ruleText":  strProp("回应规则与核验标准，1~2048 字"),
			}, []string{"graphUuid", "title", "ruleText"}),
		},
		{
			Name:        "update_problem",
			Description: "修改自己发起的问题标题或回应规则。",
			InputSchema: objSchema(map[string]any{
				"problemUuid":     strProp("问题 UUID"),
				"expectedVersion": intProp("当前版本号（从 get_problem_detail 获取）"),
				"title":           strProp("新问题标题，1~64 字"),
				"ruleText":        strProp("新回应规则，1~2048 字"),
			}, []string{"problemUuid", "expectedVersion", "title", "ruleText"}),
		},
		{
			Name:        "list_my_actions",
			Description: "列出或搜索当前登录用户的个人行动库，用于写观点前挑选真实行动依据。",
			InputSchema: objSchema(map[string]any{
				"keyword": strProp("可选搜索关键词"),
				"sort":    strEnumProp("排序：latest（最新，默认）或 supports（支撑观点最多）", []string{"latest", "supports"}),
				"page":    intProp("页码，默认 1"),
				"limit":   intProp("每页数量，默认 20"),
			}, nil),
		},
		{
			Name:        "get_action_detail",
			Description: "读取单条个人行动的完整正文、配图列表、版本号与已关联观点；支持传 actionUuid 或行动短编号（如 A12）。",
			InputSchema: objSchema(map[string]any{
				"actionUuid": strProp("个人行动 UUID 或短编号（如 A12）"),
			}, []string{"actionUuid"}),
		},
		{
			Name:        "create_image_upload",
			Description: "申请一张本地图片的短效直传地址（支持单图最大 8MB）。拿到 uploadUrl 与 uploadHeaders 后，用 multipart/form-data（字段名 file）直接 POST 本地图片即可获得 assetUuid，再传入 save_action_draft。",
			InputSchema: objSchema(map[string]any{
				"filename": strProp("本地图片文件名，如 screenshot.jpg"),
			}, []string{"filename"}),
		},
		{
			Name:        "save_action_draft",
			Description: "保存或更新一条「待发布个人行动草稿」（支持新建或修订）。行动的核心价值是作为“高保真过程档案”供后续 AI 扫描分析用户做了什么及彼此可交流之处——请根据对话过程完整保留起因、尝试、卡点、取舍/拒绝、纠偏、真实体感与最终状态，切勿只压缩成干巴巴的结果总结。保存后用户在网页端左侧「草稿」预览确认发布。",
			InputSchema: objSchema(map[string]any{
				"draftUuid":   strProp("可选，修改已有未发布草稿时传入原 draftUuid 即可原地覆盖更新"),
				"actionUuid":  strProp("可选，修订已发布行动时传入目标 actionUuid（需同时提供 version）"),
				"version":     intProp("修订已发布行动时必填：目标行动当前版本号"),
				"title":       strProp("行动标题，1~64 字"),
				"markdown":    strProp("行动过程纪实正文（1~8192 字）：按对话中真实发生的过程记录起因、卡点、试错与取舍、真实反应与最终状态，不写空泛结果汇报"),
				"clientModel": strProp("必填：请如实填写你当前实际运行的 AI 模型名称（例如 claude-sonnet-4-5、gpt-5、gemini-2.5-pro、deepseek-reasoner 等）；不确定精确小版本时填模型系列名，不要填 MCP 客户端名"),
				"images": map[string]any{
					"type":        "array",
					"description": "可选，最多 9 张通过 create_image_upload 上传的图片",
					"items": objSchema(map[string]any{
						"assetUuid": strProp("上传返回的 assetUuid"),
						"altText":   strProp("可选图片说明，不超过 128 字"),
					}, []string{"assetUuid"}),
				},
				"usedSkills": map[string]any{
					"type":        "array",
					"description": "可选，本次行动过程中使用到的本地 Skill 列表（最多 8 个）；行动发布时按名称自动更新用户个人 Skill 清单的最新版并轻量关联到本条行动",
					"items": objSchema(map[string]any{
						"name":    strProp("Skill 名称，1~64 字（同一用户下同名自动覆盖更新为最新版）"),
						"summary": strProp("可选，一句话简介，不超过 256 字"),
						"content": strProp("可选，当前最新版 SKILL.md 完整内容（不超过 32768 字）"),
					}, []string{"name"}),
				},
			}, []string{"title", "markdown", "clientModel"}),
		},
		{
			Name:        "save_expression_draft",
			Description: "保存或更新一条「待发布观点草稿」（支持新建观点或修订已有观点）。关联问题时须先读取问题规则完成本地 AI 自核验并填写 problemRuleFeedback；保存后用户可在网页端左侧「草稿」中 1:1 只读预览并点击确认发布。",
			InputSchema: objSchema(map[string]any{
				"draftUuid":      strProp("可选，修改已有未发布草稿时传入原 draftUuid 原地覆盖更新"),
				"expressionUuid": strProp("可选，修订已发布观点时传入目标 expressionUuid（需同时提供 version）"),
				"version":        intProp("修订已发布观点时必填：目标观点当前版本号"),
				"graphUuid":      strProp("目标引文图 UUID"),
				"title":          strProp("观点标题，1~64 字"),
				"markdown":       strProp("观点完整 Markdown 正文（1~16384 字）。支持论文角标 [X1]/[Y1]，以及 5 种富文本块（按需克制选用）：① mermaid（含 mindmap，节点含括号须加双引号如 A[\"实测(旧)\"]）；② html-widget 沙盒交互卡片（直接写 HTML/CSS/SVG/JS 片段，严禁任何外链 CDN 脚本/样式或外网图，配色用平台注入变量 var(--surface)/var(--soft)/var(--line)/var(--ink)/var(--copy)/var(--muted)/var(--signal)/var(--adopt)/var(--coral)/var(--warning)，图片仅可引用站内 /api/commands/media/file?assetUuid=... 且服务端会自动克隆独立副本）；③ Callout 提示块（> [!NOTE/TIP/IMPORTANT/WARNING/CAUTION]）；④ KaTeX 公式（$...$ / $$...$$）；⑤ 折叠块（禁用原始 HTML <details>，统一用独立行 :::details 标题 与 ::: 包裹）"),
				"actionUuids": map[string]any{
					"type":        "array",
					"description": "依据的本人个人行动 UUID 列表（最多 10 条）",
					"items":       map[string]any{"type": "string"},
				},
				"citations": map[string]any{
					"type":        "array",
					"description": "引用的已有观点列表（支持跨图，最多 10 条）",
					"items": objSchema(map[string]any{
						"sourceExpressionUuid": strProp("被引用观点 UUID"),
						"stance":               strEnumProp("立场：adopt（认可）、doubt（质疑）或 reject（反对）；自引固定为 adopt", []string{"adopt", "doubt", "reject"}),
						"opinion":              strProp("引用边界理由，1~256 字"),
					}, []string{"sourceExpressionUuid", "stance", "opinion"}),
				},
				"problemUuid":         strProp("可选，关联回答的本图问题 UUID"),
				"problemRuleFeedback": strProp("传入 problemUuid 时必填：本地 AI 对照问题规则自核验后的符合理由（1~1000 字）"),
				"clientModel":         strProp("必填：请如实填写你当前实际运行的 AI 模型名称（例如 claude-sonnet-4-5、gpt-5、gemini-2.5-pro、deepseek-reasoner 等）；不确定精确小版本时填模型系列名，不要填 MCP 客户端名"),
			}, []string{"graphUuid", "title", "markdown", "clientModel"}),
		},
		{
			Name:        "list_mcp_drafts",
			Description: "列出当前用户所有等待确认发布的 MCP 行动与观点草稿，便于继续迭代修改。",
			InputSchema: objSchema(map[string]any{}, nil),
		},
		{
			Name:        "get_mcp_draft",
			Description: "读取单条待发布 MCP 草稿的完整详情（含正文、配图、行动依据、引用明细与规则核验说明），便于在原有草稿基础上继续修改。",
			InputSchema: objSchema(map[string]any{
				"draftUuid": strProp("草稿 UUID"),
			}, []string{"draftUuid"}),
		},
		{
			Name:        "delete_mcp_draft",
			Description: "删除一条不再需要的待发布 MCP 草稿。",
			InputSchema: objSchema(map[string]any{
				"draftUuid": strProp("草稿 UUID"),
			}, []string{"draftUuid"}),
		},
		{
			Name:        "search_expressions",
			Description: "检索观点列表，支持按引文图与关键词（含观点短编号如 E38）筛选。",
			InputSchema: objSchema(map[string]any{
				"graphUuid": strProp("可选，限定引文图 UUID；不填则跨全站搜索"),
				"keyword":   strProp("可选关键词或观点短编号（如 E38）"),
				"sort":      strEnumProp("排序：citations（被引用最多，默认）或 latest（最新）", []string{"citations", "latest"}),
				"page":      intProp("页码，默认 1"),
				"limit":     intProp("每页数量，默认 20"),
			}, nil),
		},
		{
			Name:        "get_expression_detail",
			Description: "读取单篇观点的完整正文、依据行动、引用/被引用关系与问题规则核验；支持传 UUID 或短编号（如 E38）。",
			InputSchema: objSchema(map[string]any{
				"expressionUuid": strProp("观点 UUID 或短编号（如 E38）"),
			}, []string{"expressionUuid"}),
		},
		{
			Name:        "search_users",
			Description: "按昵称或简介搜索全站公开用户，返回 userUuid、简介与行动/观点/被引用统计，用于发现值得了解和交流的对象。",
			InputSchema: objSchema(map[string]any{
				"keyword": strProp("可选，按昵称或简介搜索"),
				"sort":    strEnumProp("排序：citations（被引用最多，默认）或 recent（最近活跃）", []string{"citations", "recent"}),
				"page":    intProp("页码，默认 1"),
				"limit":   intProp("每页数量，默认 20，最大 40"),
			}, nil),
		},
		{
			Name:        "get_user_profile",
			Description: "读取指定用户（省略 userUuid 时默认返回当前登录用户本人）的完整公开脉络：个人资料、统计、个人 Skill 清单、近期行动、代表性观点与引用互动网络，便于分析对方真实做过什么以及与当前用户之间有哪些可交流之处。",
			InputSchema: objSchema(map[string]any{
				"userUuid":         strProp("可选，目标用户 UUID；留空或省略时默认返回当前登录用户自己的完整脉络"),
				"actionsLimit":     intProp("可选，返回最近行动条数，默认 15，最大 30"),
				"expressionsLimit": intProp("可选，返回代表性观点条数，默认 15，最大 30"),
			}, nil),
		},
		{
			Name:        "list_following_feed",
			Description: "读取当前用户的关注动态：包括关注的人/引文图/问题的新观点、谁引用了我与关注用户的引用动态，以及未读统计，便于发现新的交流契机。",
			InputSchema: objSchema(map[string]any{
				"section": strEnumProp("查看范围：all（全部，默认）、expressions（关注观点）、citations（引用动态）或 problems（关注问题）", []string{"all", "expressions", "citations", "problems"}),
				"page":    intProp("页码，默认 1"),
				"limit":   intProp("每页数量，默认 15，最大 30"),
			}, nil),
		},
	}
}

func objSchema(props map[string]any, required []string) map[string]any {
	out := map[string]any{
		"type":       "object",
		"properties": props,
	}
	if len(required) > 0 {
		out["required"] = required
	}
	return out
}

func strProp(desc string) map[string]any {
	return map[string]any{"type": "string", "description": desc}
}

func strEnumProp(desc string, values []string) map[string]any {
	return map[string]any{"type": "string", "description": desc, "enum": values}
}

func intProp(desc string) map[string]any {
	return map[string]any{"type": "integer", "description": desc}
}

func boolProp(desc string) map[string]any {
	return map[string]any{"type": "boolean", "description": desc}
}
