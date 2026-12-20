package mcp

const mcpServerInstructions = `你是连接「引序（Exec Graph）」平台的 AI 创作助手。平台核心理念是“先有真实行动，再基于行动与引用整理观点”。

工作规范：
1. 行动与观点走“MCP 写草稿 → 网页端只读预览确认发布”流程：
   - 写行动请调用 save_action_draft（保留用户口语中的具体细节与体感，标题 <= 64 字，正文 <= 8192 字，最多 9 张图）。
   - 写观点请调用 save_expression_draft（先检索用户行动库 list_my_actions 和相关观点 search_expressions；引用他人观点须填写 stance 与 1~256 字边界理由 opinion；若关联问题 problemUuid，须先调用 get_problem_detail 读取问题规则并由你自核验，在 problemRuleFeedback 中写清符合规则的依据；定义型问题如已有最佳回答，须客观对比后决定 beatsCurrentBest）。
   - 若用户要求修改草稿，可带上原 draftUuid 再次调用 save_action_draft / save_expression_draft 原地覆盖更新。
   - 每次保存草稿成功后，把返回信息与网页预览入口（左侧「草稿」）告诉用户，由用户只读预览后点击「确认发布」。
2. 传图片（create_image_upload）：先申请短效直传 URL 与请求头，用 multipart/form-data (字段名 file) 直接 POST 本地图片拿到 assetUuid，再传入 save_action_draft。
3. 引文图与问题无需草稿：可通过 create_graph、create_problem、update_problem 直接操作，用户也可在网页端直接创建编辑。
4. 模型标识（clientModel）：调用 save_action_draft / save_expression_draft 时，务必在 clientModel 中如实填写你当前实际运行的模型名称（仅 ASCII 字符，如 claude-sonnet-4-5、gpt-5、Gemini 4 Neon (high)、deepseek-reasoner 等）；若无法确认精确版本号或推理强度，直接在对话中向用户确认后再填入（或按用户告知的标识更新），不要填 MCP 客户端名或留空。`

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
			Description: "列出指定引文图下（或全站）的问题列表，含问题类型（define/discuss）、规则、回答数与当前最佳摘要。",
			InputSchema: objSchema(map[string]any{
				"graphUuid": strProp("可选，指定引文图 UUID；不填则查全站问题"),
				"keyword":   strProp("可选关键词"),
				"sort":      strEnumProp("排序：answers（按回答数）或 recent（按最近活跃）", []string{"answers", "recent"}),
				"page":      intProp("页码，默认 1"),
			}, nil),
		},
		{
			Name:        "get_problem_detail",
			Description: "读取单个问题的完整规则（ruleText）、类型（define/discuss）、当前最佳回答全文与历史合规回答列表。发观点回答问题前必须先调用此工具自核验规则。",
			InputSchema: objSchema(map[string]any{
				"problemUuid": strProp("问题 UUID"),
			}, []string{"problemUuid"}),
		},
		{
			Name:        "create_problem",
			Description: "在指定引文图下发起一个新问题（define 定义型或 discuss 交流型）。",
			InputSchema: objSchema(map[string]any{
				"graphUuid": strProp("所属引文图 UUID"),
				"kind":      strEnumProp("问题类型：define（定义型，追求演进最佳解）或 discuss（交流型，追求持续碰撞，最新合规回答置顶）", []string{"define", "discuss"}),
				"title":     strProp("问题标题，1~64 字"),
				"ruleText":  strProp("回应规则与核验标准，1~2048 字"),
			}, []string{"graphUuid", "title", "ruleText"}),
		},
		{
			Name:        "update_problem",
			Description: "修改自己发起的问题标题、类型或回应规则。",
			InputSchema: objSchema(map[string]any{
				"problemUuid":     strProp("问题 UUID"),
				"expectedVersion": intProp("当前版本号（从 get_problem_detail 获取）"),
				"kind":            strEnumProp("问题类型：define 或 discuss", []string{"define", "discuss"}),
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
			Description: "读取单条个人行动的完整正文、配图列表、版本号与已关联观点。",
			InputSchema: objSchema(map[string]any{
				"actionUuid": strProp("个人行动 UUID"),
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
			Description: "保存或更新一条「待发布个人行动草稿」（支持新建行动或修订已有行动）。保存后用户可在网页端左侧「草稿」中 1:1 只读预览并点击确认发布。",
			InputSchema: objSchema(map[string]any{
				"draftUuid":   strProp("可选，修改已有未发布草稿时传入原 draftUuid 即可原地覆盖更新"),
				"actionUuid":  strProp("可选，修订已发布行动时传入目标 actionUuid（需同时提供 version）"),
				"version":     intProp("修订已发布行动时必填：目标行动当前版本号"),
				"title":       strProp("行动标题，1~64 字"),
				"markdown":    strProp("行动详情正文，保留真实细节与体感，1~8192 字"),
				"clientModel": strProp("必填：请如实填写你当前实际运行的 AI 模型名称（例如 claude-sonnet-4-5、gpt-5、gemini-2.5-pro、deepseek-reasoner 等）；不确定精确小版本时填模型系列名，不要填 MCP 客户端名"),
				"images": map[string]any{
					"type":        "array",
					"description": "可选，最多 9 张通过 create_image_upload 上传的图片",
					"items": objSchema(map[string]any{
						"assetUuid": strProp("上传返回的 assetUuid"),
						"altText":   strProp("可选图片说明，不超过 128 字"),
					}, []string{"assetUuid"}),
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
				"markdown":       strProp("观点完整 Markdown 正文，1~8192 字"),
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
				"beatsCurrentBest":    boolProp("仅针对 define 定义型且已有最佳回答的问题：本地 AI 客观对比当前最佳后判断是否超越并晋升新一代最佳"),
				"clientModel":         strProp("必填：请如实填写你当前实际运行的 AI 模型名称（例如 claude-sonnet-4-5、gpt-5、gemini-2.5-pro、deepseek-reasoner 等）；不确定精确小版本时填模型系列名，不要填 MCP 客户端名"),
			}, []string{"graphUuid", "title", "markdown", "clientModel"}),
		},
		{
			Name:        "list_mcp_drafts",
			Description: "列出当前用户所有等待确认发布的 MCP 行动与观点草稿，便于继续迭代修改。",
			InputSchema: objSchema(map[string]any{}, nil),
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
			Description: "检索观点列表，支持按引文图、关键词或当前用户的私有标签（tag / tagPrefix）筛选。",
			InputSchema: objSchema(map[string]any{
				"graphUuid":  strProp("可选，限定引文图 UUID；不填则跨全站搜索"),
				"keyword":    strProp("可选关键词"),
				"tag":        strProp("可选，精确匹配当前用户私有标签（不含 #）"),
				"tagPrefix":  strProp("可选，模糊前缀匹配当前用户私有标签"),
				"onlyTagged": boolProp("是否只看我打过私有标签的观点"),
				"sort":       strEnumProp("排序：citations（被引用最多，默认）或 latest（最新）", []string{"citations", "latest"}),
				"page":       intProp("页码，默认 1"),
				"limit":      intProp("每页数量，默认 20"),
			}, nil),
		},
		{
			Name:        "get_expression_detail",
			Description: "读取单篇观点的完整正文、依据行动、引用/被引用关系、问题规则核验与当前用户的私有标签。",
			InputSchema: objSchema(map[string]any{
				"expressionUuid": strProp("观点 UUID"),
			}, []string{"expressionUuid"}),
		},
		{
			Name:        "set_expression_tags",
			Description: "覆盖设置当前用户对某篇观点的个人私有标签（最多 5 个，每个不超过 16 字，仅本人可见）。",
			InputSchema: objSchema(map[string]any{
				"expressionUuid": strProp("观点 UUID"),
				"tags": map[string]any{
					"type":        "array",
					"description": "标签数组（不含 #），传空数组表示清空",
					"items":       map[string]any{"type": "string"},
				},
			}, []string{"expressionUuid", "tags"}),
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
