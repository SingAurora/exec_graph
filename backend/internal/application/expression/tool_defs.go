package expression

import (
	"context"

	appai "github.com/singaurora/exec-graph/backend/internal/application/ai"
)

// GraphOverviewProblem 是图概览工具返回的问题摘要。
type GraphOverviewProblem struct {
	UUID        string `json:"uuid"`
	Kind        string `json:"kind"`
	Title       string `json:"title"`
	RuleExcerpt string `json:"ruleExcerpt"`
	AnswerCount uint32 `json:"answerCount"`
}

// GraphOverviewSnapshot 汇总单张引文图的元数据、问题、高被引观点与活跃作者。
type GraphOverviewSnapshot struct {
	Graph          GraphMeta              `json:"graph"`
	Problems       []GraphOverviewProblem `json:"problems"`
	TopExpressions []StoredExpression     `json:"topExpressions"`
	ActiveAuthors  []AuthorSummary        `json:"activeAuthors"`
}

// PublicUserSnapshot 是只读工具返回的目标作者公开主页信息（不含私密数据）。
type PublicUserSnapshot struct {
	UUID              string             `json:"uuid"`
	Name              string             `json:"name"`
	Bio               string             `json:"bio,omitempty"`
	RecentExpressions []StoredExpression `json:"recentExpressions"`
}

// SharedGraphSummary 描述两位用户共同活跃的引文图。
type SharedGraphSummary struct {
	GraphUUID  string `json:"graphUuid"`
	GraphTitle string `json:"graphTitle"`
}

// MutualCitationSummary 描述两位用户之间的历史互相引用记录。
type MutualCitationSummary struct {
	Direction   string `json:"direction"`
	SourceTitle string `json:"sourceTitle"`
	TargetTitle string `json:"targetTitle"`
	Stance      string `json:"stance"`
	Opinion     string `json:"opinion"`
}

// SharedProblemSummary 描述两位用户共同回答过的问题。
type SharedProblemSummary struct {
	ProblemUUID  string `json:"problemUuid"`
	GraphTitle   string `json:"graphTitle"`
	ProblemTitle string `json:"problemTitle"`
}

// CommonGroundSnapshot 汇总当前作者与目标作者的公开交集，帮助 AI 找准共鸣切入点。
type CommonGroundSnapshot struct {
	SharedGraphs    []SharedGraphSummary    `json:"sharedGraphs"`
	MutualCitations []MutualCitationSummary `json:"mutualCitations"`
	SharedProblems  []SharedProblemSummary  `json:"sharedProblems"`
}

// StreamEvent 表示写作 AI 流式执行过程中的实时阶段与工具进度事件。
type StreamEvent struct {
	Type    string          `json:"type"`
	Tool    string          `json:"tool,omitempty"`
	Label   string          `json:"label,omitempty"`
	Summary string          `json:"summary,omitempty"`
	Result  *GenerateResult `json:"result,omitempty"`
	Error   string          `json:"error,omitempty"`
}

// ToolRepository 定义 AI 写作助手按需调用的只读业务查询契约。
type ToolRepository interface {
	SearchUserActions(ctx context.Context, authorUUID, keyword string, limit int) ([]ActionPremise, error)
	SearchExpressionsForTool(ctx context.Context, viewerUUID, graphUUID, keyword, tag, authorName string, limit int) ([]StoredExpression, map[string][]string, error)
	LoadGraphOverviewForTool(ctx context.Context, graphUUID string) (GraphOverviewSnapshot, error)
	FindPublicUserProfile(ctx context.Context, userUUID, userName string) (PublicUserSnapshot, error)
	FindCommonGround(ctx context.Context, viewerUUID, targetUserUUID string) (CommonGroundSnapshot, error)
}

func toolDisplayLabel(toolName string) string {
	switch toolName {
	case "search_my_actions":
		return "检索我的行动"
	case "get_action_detail":
		return "读取行动全文"
	case "search_expressions":
		return "检索观点"
	case "get_expression_detail":
		return "阅读观点全文"
	case "get_graph_overview":
		return "查看引文图概览"
	case "find_user_profile_and_common_ground":
		return "分析作者与共同点"
	default:
		return "查阅资料"
	}
}

func expressionToolDefinitions() []appai.ToolDefinition {
	return []appai.ToolDefinition{
		{
			Type: "function",
			Function: appai.ToolFunction{
				Name:        "search_my_actions",
				Description: "按关键词检索当前作者本人记录的个人行动库（只读、仅限作者本人），用于帮作者翻找忘记关联的真实行动依据。",
				Parameters: map[string]any{
					"type": "object",
					"properties": map[string]any{
						"keyword": map[string]any{"type": "string", "description": "搜索行动标题或正文的关键词，可留空返回最近行动"},
						"limit":   map[string]any{"type": "integer", "description": "返回条数上限（1~8，默认 5）"},
					},
				},
			},
		},
		{
			Type: "function",
			Function: appai.ToolFunction{
				Name:        "get_action_detail",
				Description: "按 actionUuid 读取当前作者本人某条个人行动的完整正文（用于长行动按需查看全文）。",
				Parameters: map[string]any{
					"type": "object",
					"properties": map[string]any{
						"actionUuid": map[string]any{"type": "string", "description": "个人行动 UUID"},
					},
					"required": []string{"actionUuid"},
				},
			},
		},
		{
			Type: "function",
			Function: appai.ToolFunction{
				Name:        "search_expressions",
				Description: "按范围（本引文图或全部引文图）、关键词、作者名或当前用户的私有标签（tag）检索可供引用的公开观点。",
				Parameters: map[string]any{
					"type": "object",
					"properties": map[string]any{
						"scope":      map[string]any{"type": "string", "enum": []string{"graph", "all"}, "description": "检索范围：graph=当前引文图（默认），all=全部引文图"},
						"keyword":    map[string]any{"type": "string", "description": "按标题或正文搜索的关键词"},
						"tag":        map[string]any{"type": "string", "description": "按当前用户自己的私有标签筛选（不要带 # 或带 # 均可）"},
						"authorName": map[string]any{"type": "string", "description": "按作者公开昵称筛选"},
						"limit":      map[string]any{"type": "integer", "description": "返回条数上限（1~8，默认 5）"},
					},
				},
			},
		},
		{
			Type: "function",
			Function: appai.ToolFunction{
				Name:        "get_expression_detail",
				Description: "按 expressionUuid 读取某篇观点的完整正文、引用了谁以及被谁引用（用于长引文按需读全文或查看引用脉络）。",
				Parameters: map[string]any{
					"type": "object",
					"properties": map[string]any{
						"expressionUuid": map[string]any{"type": "string", "description": "观点 UUID"},
					},
					"required": []string{"expressionUuid"},
				},
			},
		},
		{
			Type: "function",
			Function: appai.ToolFunction{
				Name:        "get_graph_overview",
				Description: "查看当前或指定引文图的概览：简介、图下问题及规则、高被引核心观点、活跃作者列表。",
				Parameters: map[string]any{
					"type": "object",
					"properties": map[string]any{
						"graphUuid": map[string]any{"type": "string", "description": "目标引文图 UUID；留空默认当前引文图"},
					},
				},
			},
		},
		{
			Type: "function",
			Function: appai.ToolFunction{
				Name:        "find_user_profile_and_common_ground",
				Description: "查看某位作者的公开主页、近期观点，以及他与当前作者的公开共同点（共同活跃引文图、历史互引、共同回答的问题），用于找到更易引发共鸣的对话切入角度。",
				Parameters: map[string]any{
					"type": "object",
					"properties": map[string]any{
						"userUuid": map[string]any{"type": "string", "description": "目标作者 UUID（与 userName 二选一）"},
						"userName": map[string]any{"type": "string", "description": "目标作者公开昵称（与 userUuid 二选一）"},
					},
				},
			},
		},
	}
}
