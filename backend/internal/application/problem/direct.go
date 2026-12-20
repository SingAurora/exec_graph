package problem

import (
	"context"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/application/submission"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

// SubmitDirectAnswerInput 允许本地 AI 通过 MCP 自核验后直接将观点登记为问题回答。
type SubmitDirectAnswerInput struct {
	ProblemID     string `json:"problemUuid"`
	NodeID        string `json:"nodeUuid"`
	RuleFeedback  string `json:"problemRuleFeedback"`
	ReviewSummary string `json:"reviewSummary,omitempty"`
	ClientModel   string `json:"clientModel,omitempty"`
}

// SubmitDirectAnswer 不依赖平台内置 AI，采纳本地 AI 提供的规则核验说明直接提交问题回答。
func (s *Service) SubmitDirectAnswer(ctx context.Context, actor identity.Actor, key string, input SubmitDirectAnswerInput) (AnswerView, error) {
	var out AnswerView
	if !id.Valid(key) {
		key = id.New()
	}
	if !id.Valid(input.ProblemID) || !id.Valid(input.NodeID) {
		return out, fault.New(fault.Invalid, "问题或观点标识不合法")
	}
	feedback := strings.TrimSpace(input.RuleFeedback)
	if feedback == "" {
		return out, fault.New(fault.Invalid, "请提供本地 AI 自核验后的问题规则符合说明")
	}
	if utf8.RuneCountInString(feedback) > 1000 {
		return out, fault.New(fault.Invalid, "规则核验说明不能超过 1000 字")
	}

	var candidate SubmissionCandidate
	err := s.store.Within(ctx, actor, func(tx Transaction) error {
		var loadErr error
		candidate, loadErr = tx.LoadSubmissionCandidate(actor.UserID, input.ProblemID, input.NodeID)
		return loadErr
	})
	if err != nil {
		return out, err
	}

	summary := strings.TrimSpace(input.ReviewSummary)
	if summary == "" {
		summary = feedback
	}
	if utf8.RuneCountInString(summary) > 256 {
		summary = string([]rune(summary)[:256])
	}
	modelName := strings.TrimSpace(input.ClientModel)
	if modelName == "" {
		modelName = "unknown"
	}
	if utf8.RuneCountInString(modelName) > 64 {
		modelName = string([]rune(modelName)[:64])
	}

	decision := ReviewDecision{
		Compliant:         true,
		Summary:           summary,
		ReasoningMarkdown: feedback,
		Model:             modelName,
	}

	err = s.store.Within(ctx, actor, func(tx Transaction) error {
		var runErr error
		out, runErr = submission.Run(tx, submitAnswerCommand, key, input, func() (AnswerView, error) {
			return tx.CommitAnswer(SaveAnswerRecord{
				AnswerID:            id.New(),
				ProblemID:           candidate.Problem.UUID,
				GraphID:             candidate.Problem.GraphUUID,
				NodeID:              candidate.Candidate.NodeID,
				ActorID:             actor.UserID,
				ExpressionSnapshot:  candidate.Candidate.ExpressionMarkdown,
				ProblemVersion:      candidate.Problem.Version,
				PreviousAnswerCount: candidate.Problem.AnswerCount,
				Decision:            decision,
				Now:                 time.Now().UTC(),
			})
		})
		return runErr
	})
	return out, err
}
