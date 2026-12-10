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

const defaultVenuePrompt = "围绕真实行动依据和所引用的他人表达展开严谨推演，先厘清前提与边界，再给出清晰可核验的结论；禁止编造未提供的行动事实。"

type aiJSONOutput struct {
	Reply    string `json:"reply"`
	Title    string `json:"title"`
	Markdown string `json:"markdown"`
}

// buildPromptMessages 基于 3 个前提（图规范 + 个人行动依据 + 他人表达引用）与对话历史组装固定 AI 输入。
func buildPromptMessages(
	graph GraphMeta,
	actions []ActionPremise,
	citations []CitationPremise,
	existing *StoredExpression,
	history []StoredMessage,
	userMessage string,
) []appgen.Message {
	venuePrompt := strings.TrimSpace(graph.ExpressionPrompt)
	if venuePrompt == "" {
		venuePrompt = defaultVenuePrompt
	}
	var sys strings.Builder
	sys.WriteString("你是 Exec Graph 平台的固定推理助手，负责帮助作者在严格证据约束下，形成清晰、有说服力的最终表达（论文）。\n")
	sys.WriteString("你必须严格遵守以下三个前提：\n")
	sys.WriteString("1. 所属行动图（期刊）的表达规范：\n")
	sys.WriteString("图标题：")
	sys.WriteString(graph.Title)
	sys.WriteString("\n表达规范：")
	sys.WriteString(venuePrompt)
	sys.WriteString("\n\n2. 作者选用的个人行动依据（客观事实，不可虚构）：\n")
	if len(actions) == 0 {
		sys.WriteString("（本轮未勾选个人行动依据，请基于引用的他人表达与作者对话进行严谨综述或分析，不要虚构实测经历。）\n")
	} else {
		for i, act := range actions {
			sys.WriteString(fmt.Sprintf("- [行动 %d] ", i+1))
			if act.Title != "" {
				sys.WriteString(act.Title + "\n")
			}
			sys.WriteString(strings.TrimSpace(act.Markdown) + "\n")
		}
	}
	sys.WriteString("\n3. 作者引用的本图他人表达：\n")
	if len(citations) == 0 {
		sys.WriteString("（本轮未引用其他人的表达。）\n")
	} else {
		for i, cit := range citations {
			sys.WriteString(fmt.Sprintf("- [引用 %d] 作者：%s｜立场：%s", i+1, cit.AuthorName, stanceLabel(cit.Stance)))
			if cit.Title != "" {
				sys.WriteString("｜标题：" + cit.Title)
			}
			if strings.TrimSpace(cit.Opinion) != "" {
				sys.WriteString("\n  作者评语：" + strings.TrimSpace(cit.Opinion))
			}
			sys.WriteString("\n  原文：\n" + strings.TrimSpace(cit.Markdown) + "\n")
		}
	}
	if existing != nil {
		sys.WriteString("\n当前已发布版本（作者正在通过继续对话进行修改迭代）：\n")
		if existing.Title != "" {
			sys.WriteString("原标题：" + existing.Title + "\n")
		}
		sys.WriteString("原正文：\n" + strings.TrimSpace(existing.Markdown) + "\n")
	}
	sys.WriteString("\n输出要求：只返回一个合法 JSON 对象，字段如下：\n")
	sys.WriteString(`{"reply":"给作者的简短推理说明或修改反馈","title":"精炼的表达标题（不超过 64 字）","markdown":"最终对外展示的完整观点正文（Markdown，逻辑清晰、贴合前提与作者主张）"}`)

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

func parseAIOutput(raw string) (aiJSONOutput, error) {
	cleaned := strings.TrimSpace(raw)
	cleaned = strings.TrimPrefix(cleaned, "```json")
	cleaned = strings.TrimPrefix(cleaned, "```")
	cleaned = strings.TrimSuffix(cleaned, "```")
	cleaned = strings.TrimSpace(cleaned)
	var out aiJSONOutput
	if err := json.Unmarshal([]byte(cleaned), &out); err != nil {
		return aiJSONOutput{}, fault.New(fault.Unavailable, "平台 AI 返回格式异常，请重试")
	}
	out.Reply = strings.TrimSpace(out.Reply)
	out.Title = trimRunes(strings.TrimSpace(out.Title), constants.ExpressionMaxTitleRunes)
	out.Markdown = strings.TrimSpace(out.Markdown)
	if out.Markdown == "" {
		return aiJSONOutput{}, fault.New(fault.Unavailable, "平台 AI 未生成有效表达正文，请补充说明后重试")
	}
	if out.Reply == "" {
		out.Reply = "已结合所选行动依据与引用更新最终表达，你可以继续对话调整。"
	}
	return out, nil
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
