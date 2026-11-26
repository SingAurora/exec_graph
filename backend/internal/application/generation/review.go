package generation

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/singaurora/exec-graph/backend/internal/application/action"
)

type agreementReviewResponse struct {
	Reviews []action.SourceAssessment `json:"reviews"`
}

// reviewActionAgreements 用独立的分析调用判断本次 objective 是否回应来源约定。
// 主生成同时写行动和判约定容易把“具体回应”误判为不符合，单独核对能减少这种干扰。
func (s *Service) reviewActionAgreements(ctx context.Context, sources []action.GenerationSource, objective string, fallback []action.SourceAssessment) []action.SourceAssessment {
	if s.analysisProvider == nil || strings.TrimSpace(objective) == "" {
		return fallback
	}
	reviews := append([]action.SourceAssessment{}, fallback...)
	known := map[string]bool{}
	for _, review := range reviews {
		known[review.SourceID] = true
	}
	var prompt strings.Builder
	prompt.WriteString("你是约定核对员。只判断本次行动是否回应了每个来源的约定，不判断来源节点过去是否满足它的上游约定。\n")
	prompt.WriteString("只返回 JSON，格式为 {\"reviews\":[{\"sourceUuid\":\"\",\"complies\":true|false,\"exceptionReason\":\"\"}]}，不要代码块。\n")
	prompt.WriteString("规则：本次行动给出了约定要求的具体做法、结果或关键回合就是 true；同义表述也算；只有态度、计划、缺失或无法判断才 false，并说明缺少什么；不能仅因用词不同判 false；没有约定的来源不评。\n\n")
	for _, source := range sources {
		if strings.TrimSpace(source.AgreementText) == "" {
			continue
		}
		if !known[source.NodeID] {
			reviews = append(reviews, action.SourceAssessment{SourceID: source.NodeID, Provided: true})
			known[source.NodeID] = true
		}
		prompt.WriteString("来源：")
		prompt.WriteString(source.NodeID)
		prompt.WriteString("\n来源表达：")
		prompt.WriteString(source.ExpressionText)
		prompt.WriteString("\n来源约定：")
		prompt.WriteString(source.AgreementText)
		prompt.WriteString("\n\n")
	}
	if len(reviews) == 0 {
		return fallback
	}
	prompt.WriteString("本次行动：")
	prompt.WriteString(objective)
	completion, err := s.analysisProvider.Complete(ctx, []Message{{Role: "user", Content: prompt.String()}})
	if err != nil {
		return fallback
	}
	var raw agreementReviewResponse
	if err := json.Unmarshal([]byte(strings.TrimSpace(completion.Content)), &raw); err != nil {
		return fallback
	}
	bySource := map[string]action.SourceAssessment{}
	for _, review := range raw.Reviews {
		if _, exists := bySource[review.SourceID]; exists {
			continue
		}
		review.Provided = true
		if review.Complies != nil && *review.Complies {
			review.ExceptionReason = nil
		}
		if review.Complies != nil && !*review.Complies && (review.ExceptionReason == nil || strings.TrimSpace(*review.ExceptionReason) == "") {
			reason := "未能证明满足约定"
			review.ExceptionReason = &reason
		}
		bySource[review.SourceID] = review
	}
	fallbackBySource := map[string]action.SourceAssessment{}
	for _, review := range fallback {
		fallbackBySource[review.SourceID] = review
	}
	for index := range reviews {
		review, ok := bySource[reviews[index].SourceID]
		if !ok {
			if old, exists := fallbackBySource[reviews[index].SourceID]; exists {
				reviews[index] = old
			}
			continue
		}
		reviews[index] = review
	}
	return reviews
}
