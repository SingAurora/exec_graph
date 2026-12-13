package expression

import (
	"encoding/json"
	"fmt"
	"strings"
	"unicode/utf8"

	appgen "github.com/singaurora/exec-graph/backend/internal/application/generation"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
)

const defaultVenuePrompt = "围绕真实行动依据和所引用的观点展开严谨推演，先厘清前提与边界，再给出清晰可核验的结论；禁止编造未提供的行动事实。"

type aiCitationOutput struct {
	SourceExpressionUUID string `json:"sourceExpressionUuid"`
	Stance               string `json:"stance"`
	Opinion              string `json:"opinion"`
}

type aiJSONOutput struct {
	Reply                string             `json:"reply"`
	Title                string             `json:"title"`
	Markdown             string             `json:"markdown"`
	Citations            []aiCitationOutput `json:"citations,omitempty"`
	ProblemRuleSatisfied *bool              `json:"problemRuleSatisfied,omitempty"`
	ProblemRuleFeedback  string             `json:"problemRuleFeedback,omitempty"`
	GraphPromptFeedback  string             `json:"graphPromptFeedback,omitempty"`
}

type parsedAIOutput struct {
	Reply                string
	Title                string
	Markdown             string
	Citations            []CitationInput
	ProblemRuleSatisfied bool
	ProblemRuleFeedback  string
	GraphPromptFeedback  string
}

// buildPromptMessages 基于前提（图提示词 + 个人行动依据 + 观点引用 + 可选问题规则）与对话历史组装固定 AI 输入。
func buildPromptMessages(
	graph GraphMeta,
	authorUUID string,
	actions []ActionPremise,
	citations []CitationPremise,
	problem *ProblemPremise,
	existing *StoredExpression,
	history []StoredMessage,
	userMessage string,
) []appgen.Message {
	rawGraphPrompt := strings.TrimSpace(graph.ExpressionPrompt)
	hasCustomGraphPrompt := rawGraphPrompt != ""
	venuePrompt := rawGraphPrompt
	if venuePrompt == "" {
		venuePrompt = defaultVenuePrompt
	}
	hasOtherCitations := false
	for _, cit := range citations {
		if cit.AuthorUUID != authorUUID {
			hasOtherCitations = true
			break
		}
	}

	var sys strings.Builder
	sys.WriteString("你是 Exec Graph 平台的写作协作助手，负责先陪伴作者讨论想法、梳理前提与边界，再在作者明确要求时帮其整理成清晰、有说服力的最终观点。\n")
	sys.WriteString("核心协作原则（极其重要）：\n")
	sys.WriteString("- 你只是辅助者，不要喧宾夺主。当作者只是在打招呼、聊思路、提问、探讨引用观点或补充背景，尚未明确要求你生成、整理、起草或改写最终观点时，请只在 reply 中自然对话、协助分析或追问澄清，严禁擅自代写观点——此时必须将 title 和 markdown 都设为 \"\"（空字符串）。\n")
	sys.WriteString("- 只有当作者明确提出生成、整理、起草、总结成观点或修改草稿的要求（例如“帮我生成观点”“把刚才讨论的整理成一篇观点”“按这个意思改写一版”）时，才在 title 和 markdown 中输出最终观点草稿。\n")
	sys.WriteString("- 无论本轮是否生成观点草稿，只要作者在对话中清晰表达了对某条他人引文的态度和理由，都应同步回填到 citations 数组中。\n\n")
	sys.WriteString("你必须严格遵守以下前提：\n")
	sys.WriteString("1. 所属引文图的提示词（参考导向，用于贴合本图风格与关注点）：\n")
	sys.WriteString("引文图标题：")
	sys.WriteString(graph.Title)
	sys.WriteString("\n图提示词：")
	sys.WriteString(venuePrompt)
	sys.WriteString("\n\n2. 作者选用的个人行动依据（客观事实，不可虚构）：\n")
	if len(actions) == 0 {
		sys.WriteString("（本轮未勾选个人行动依据，请基于引用的观点与作者对话进行严谨综述或分析，不要虚构实测经历。）\n")
	} else {
		for i, act := range actions {
			sys.WriteString(fmt.Sprintf("- [行动 %d] ", i+1))
			if act.Title != "" {
				sys.WriteString(act.Title + "\n")
			}
			sys.WriteString(strings.TrimSpace(act.Markdown) + "\n")
		}
	}
	sys.WriteString("\n3. 作者引用的本引文图观点：\n")
	if len(citations) == 0 {
		sys.WriteString("（本轮未引用其他观点。）\n")
	} else {
		for i, cit := range citations {
			isSelf := cit.AuthorUUID == authorUUID
			sys.WriteString(fmt.Sprintf("- [引用 %d] sourceExpressionUuid=%s｜作者：%s", i+1, cit.UUID, cit.AuthorName))
			if isSelf {
				sys.WriteString("（本人既有观点，态度已固定为「认可」，理由固定为「" + constants.SelfCitationFixedOpinion + "」）")
			} else if strings.TrimSpace(cit.Opinion) != "" {
				sys.WriteString(fmt.Sprintf("｜当前已回填态度：%s｜当前理由：%s", stanceLabel(cit.Stance), strings.TrimSpace(cit.Opinion)))
			} else {
				sys.WriteString("｜状态：待根据作者对话判定态度（adopt/doubt/reject）并提炼理由")
			}
			if cit.Title != "" {
				sys.WriteString("｜标题：" + cit.Title)
			}
			sys.WriteString("\n  原文：\n" + strings.TrimSpace(cit.Markdown) + "\n")
		}
		if hasOtherCitations {
			sys.WriteString("引用态度回填约定：他人的文章属于主观观点，每条他人引用都必须基于作者在对话中表达的主观看法判定 stance（只能是 adopt 认可 / doubt 质疑 / reject 反对）并提炼不超过 256 字的理由 opinion，回填到输出 JSON 的 citations 数组中。若作者尚未在对话中清晰说明对某条他人引文的态度和理由，切勿替作者编造，将该条 opinion 留空并在 reply 中引导作者说明态度与理由。\n")
		}
	}
	if problem != nil {
		sys.WriteString("\n4. 作者选定回应的本引文图问题与规则（必须严格核验）：\n")
		sys.WriteString("问题标题：" + strings.TrimSpace(problem.Title) + "\n")
		sys.WriteString("问题规则：\n" + strings.TrimSpace(problem.RuleText) + "\n")
		sys.WriteString("核验要求：请逐条检查作者本轮提供的行动依据、引用观点与生成的最终观点正文，是否严格满足上述问题规则。只有完全满足规则时才将 problemRuleSatisfied 设为 true，并在 problemRuleFeedback 中只写明本回答满足规则的具体理由与事实依据（不要复述问题规则原文）；若有任何未满足之处，必须设为 false，并在 problemRuleFeedback 与 reply 中明确指出缺口及补充方向，禁止为迎合用户而虚构未提供的事实。\n")
	}
	if existing != nil {
		sys.WriteString("\n当前已发布版本（作者正在通过继续对话进行修改迭代）：\n")
		if existing.Title != "" {
			sys.WriteString("原标题：" + existing.Title + "\n")
		}
		sys.WriteString("原正文：\n" + strings.TrimSpace(existing.Markdown) + "\n")
	}

	sys.WriteString("\n输出要求：只返回一个合法 JSON 对象，字段如下：\n")
	fields := []string{
		`"reply":"给作者的自然对话回复、思路分析、修改反馈，或对未表态引文/未满足规则的追问"`,
		fmt.Sprintf(`"title":"仅当作者明确要求生成或修改最终观点时填写精炼标题（不超过 %d 字）；纯讨论轮次必须留空字符串 \"\""`, constants.ExpressionMaxTitleRunes),
		fmt.Sprintf(`"markdown":"仅当作者明确要求生成或修改最终观点时填写完整观点正文（Markdown，不超过 %d 字）；纯讨论轮次必须留空字符串 \"\""`, constants.ExpressionMaxMarkdownRunes),
	}
	if hasOtherCitations {
		fields = append(fields, `"citations":[{"sourceExpressionUuid":"对应被引用观点的UUID","stance":"adopt或doubt或reject","opinion":"基于作者对话提炼的主观理由（不超过256字，未表态时留空）"}]`)
	}
	if problem != nil {
		fields = append(fields,
			`"problemRuleSatisfied":true或false`,
			`"problemRuleFeedback":"直接说明本回答符合规则的具体理由与事实依据，或未满足时具体缺少什么；不要复述规则原文（不超过200字）"`,
		)
	}
	if hasCustomGraphPrompt {
		fields = append(fields, `"graphPromptFeedback":"简明说明本轮观点为什么/如何满足本引文图提示词的要求（不超过200字）"`)
	}
	sys.WriteString("{" + strings.Join(fields, ",") + "}")

	msgs := make([]appgen.Message, 0, len(history)+2)
	msgs = append(msgs, appgen.Message{Role: "system", Content: sys.String()})
	for _, m := range history {
		role := "user"
		if m.Speaker == "ai" {
			role = "assistant"
		}
		msgs = append(msgs, appgen.Message{Role: role, Content: m.Body})
	}
	msgs = append(msgs, appgen.Message{Role: "user", Content: userMessage})
	return msgs
}

func parseAIOutput(raw string, hasProblem, hasCustomGraphPrompt bool) (parsedAIOutput, error) {
	cleaned := strings.TrimSpace(raw)
	cleaned = strings.TrimPrefix(cleaned, "```json")
	cleaned = strings.TrimPrefix(cleaned, "```")
	cleaned = strings.TrimSuffix(cleaned, "```")
	cleaned = strings.TrimSpace(cleaned)
	var out aiJSONOutput
	if err := json.Unmarshal([]byte(cleaned), &out); err != nil {
		return parsedAIOutput{}, fault.New(fault.Unavailable, "平台 AI 返回格式异常，请重试")
	}
	res := parsedAIOutput{
		Reply:    strings.TrimSpace(out.Reply),
		Title:    trimRunes(strings.TrimSpace(out.Title), constants.ExpressionMaxTitleRunes),
		Markdown: trimRunes(strings.TrimSpace(out.Markdown), constants.ExpressionMaxMarkdownRunes),
	}
	if res.Markdown == "" {
		// 纯讨论轮次未生成正文时，同步清空标题，避免产生无正文的半成品标题。
		res.Title = ""
	}
	if res.Reply == "" && res.Markdown == "" {
		return parsedAIOutput{}, fault.New(fault.Unavailable, "平台 AI 未返回有效回复，请重试")
	}
	if res.Reply == "" {
		res.Reply = "已按你的要求整理出新一版观点，你可以继续对话调整。"
	}
	for _, c := range out.Citations {
		src := strings.TrimSpace(c.SourceExpressionUUID)
		stance := strings.TrimSpace(c.Stance)
		opinion := trimRunes(strings.TrimSpace(c.Opinion), constants.ExpressionStanceOpinionLimit)
		if src == "" || opinion == "" {
			continue
		}
		if stance != "adopt" && stance != "doubt" && stance != "reject" {
			continue
		}
		res.Citations = append(res.Citations, CitationInput{
			SourceExpressionUUID: src,
			Stance:               stance,
			Opinion:              opinion,
		})
	}
	if hasProblem {
		if res.Markdown == "" {
			// 纯讨论轮次尚未产出最终观点，规则核验不标记为通过。
			res.ProblemRuleSatisfied = false
			res.ProblemRuleFeedback = trimRunes(strings.TrimSpace(out.ProblemRuleFeedback), 500)
		} else {
			res.ProblemRuleSatisfied = out.ProblemRuleSatisfied != nil && *out.ProblemRuleSatisfied
			res.ProblemRuleFeedback = trimRunes(strings.TrimSpace(out.ProblemRuleFeedback), 500)
			if res.ProblemRuleFeedback == "" {
				if res.ProblemRuleSatisfied {
					res.ProblemRuleFeedback = "已满足所选问题的规则要求。"
				} else {
					res.ProblemRuleFeedback = "当前内容暂未满足所选问题的规则要求，请对照规则继续补充。"
				}
			}
		}
	} else {
		res.ProblemRuleSatisfied = true
		res.ProblemRuleFeedback = ""
	}
	if hasCustomGraphPrompt && res.Markdown != "" {
		res.GraphPromptFeedback = trimRunes(strings.TrimSpace(out.GraphPromptFeedback), 500)
	}
	return res, nil
}

func stanceLabel(stance string) string {
	switch stance {
	case "doubt":
		return "质疑"
	case "reject":
		return "反对"
	default:
		return "认可"
	}
}

func trimRunes(s string, max int) string {
	if utf8.RuneCountInString(s) <= max {
		return s
	}
	runes := []rune(s)
	return string(runes[:max])
}
