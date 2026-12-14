package expression

import (
	"context"
	"strings"

	appai "github.com/singaurora/exec-graph/backend/internal/application/ai"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
)

// runCompletionWithTools 执行带只读工具调用回合的 AI 推理，在每步工具起止时触发 onEvent 进度回调，
// 并在达到上限时强制收敛为最终结构化 JSON；同时返回完整消息上下文供格式自愈复用。
func (s *Service) runCompletionWithTools(
	ctx context.Context,
	initialMessages []appai.Message,
	rt *toolRuntime,
	onEvent func(StreamEvent),
) (appai.Completion, []ToolTraceView, []appai.Message, error) {
	emit := func(ev StreamEvent) {
		if onEvent != nil {
			onEvent(ev)
		}
	}
	toolAI, hasToolProvider := s.ai.(appai.ToolProvider)
	if !hasToolProvider || rt == nil || rt.toolRepo == nil {
		emit(StreamEvent{Type: "status", Label: "正在思考并组织回复…"})
		comp, err := s.ai.Complete(ctx, initialMessages)
		return comp, nil, initialMessages, err
	}
	tools := expressionToolDefinitions()
	messages := append([]appai.Message(nil), initialMessages...)
	var traces []ToolTraceView
	var totalIn, totalOut uint32
	totalCalls := 0

	emit(StreamEvent{Type: "status", Label: "正在分析问题与上下文…"})
	for round := 0; round < constants.AIMaxToolRounds; round++ {
		comp, err := toolAI.CompleteWithTools(ctx, messages, tools)
		if err != nil {
			if round == 0 && len(traces) == 0 {
				fallback, ferr := s.ai.Complete(ctx, initialMessages)
				return fallback, nil, initialMessages, ferr
			}
			return appai.Completion{}, traces, messages, err
		}
		totalIn += comp.InputTokens
		totalOut += comp.OutputTokens
		if len(comp.ToolCalls) == 0 {
			comp.InputTokens = totalIn
			comp.OutputTokens = totalOut
			return comp, traces, messages, nil
		}
		messages = append(messages, appai.Message{
			Role:             "assistant",
			Content:          comp.Content,
			ReasoningContent: comp.ReasoningContent,
			ToolCalls:        comp.ToolCalls,
		})
		for _, call := range comp.ToolCalls {
			if totalCalls >= constants.AIMaxToolCallsPerTurn {
				messages = append(messages, appai.Message{
					Role:       "tool",
					ToolCallID: call.ID,
					Content:    mustJSON(map[string]any{"error": "本轮工具调用已达上限，请直接基于现有信息输出最终 JSON 回复。"}),
				})
				continue
			}
			totalCalls++
			toolName := strings.TrimSpace(call.Function.Name)
			emit(StreamEvent{Type: "tool_start", Tool: toolName, Label: toolDisplayLabel(toolName)})
			resultJSON, trace := rt.execute(ctx, call)
			traces = append(traces, trace)
			emit(StreamEvent{Type: "tool_done", Tool: trace.Tool, Label: trace.Label, Summary: trace.Summary})
			messages = append(messages, appai.Message{
				Role:       "tool",
				ToolCallID: call.ID,
				Content:    resultJSON,
			})
		}
		emit(StreamEvent{Type: "status", Label: "已获取资料，正在综合整理回复…"})
	}

	// 工具回合达到上限后，不带 tools 再调用一次（自动启用 json_object 约束），收敛为最终 JSON 输出。
	emit(StreamEvent{Type: "status", Label: "正在整理最终回复…"})
	messages = append(messages, appai.Message{
		Role:    "user",
		Content: "工具检索已完成，请直接基于已获取的素材，严格按系统约定的 JSON 格式输出最终回复。",
	})
	finalComp, err := s.ai.Complete(ctx, messages)
	if err != nil {
		return appai.Completion{}, traces, messages, err
	}
	finalComp.InputTokens += totalIn
	finalComp.OutputTokens += totalOut
	return finalComp, traces, messages, nil
}
