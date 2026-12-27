package expression

import (
	"context"
	"fmt"
	"strings"
	"unicode/utf8"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	appmedia "github.com/singaurora/exec-graph/backend/internal/application/media"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

// CreateDirectInput 允许外部 MCP 客户端绕过平台内置模型，直接基于行动与引用发布观点。
type CreateDirectInput struct {
	GraphUUID           string          `json:"graphUuid"`
	Title               string          `json:"title"`
	Markdown            string          `json:"markdown"`
	ActionUUIDs         []string        `json:"actionUuids"`
	Citations           []CitationInput `json:"citations"`
	ProblemUUID         string          `json:"problemUuid,omitempty"`
	ProblemRuleFeedback string          `json:"problemRuleFeedback,omitempty"`
	ClientModel         string          `json:"clientModel,omitempty"`
	SourceDraftUUID     string          `json:"-"`
}

// UpdateDirectInput 允许外部 MCP 客户端直接更新作者已发布的观点。
type UpdateDirectInput struct {
	ExpressionUUID      string          `json:"expressionUuid"`
	Version             uint32          `json:"version"`
	Title               string          `json:"title"`
	Markdown            string          `json:"markdown"`
	ActionUUIDs         []string        `json:"actionUuids"`
	Citations           []CitationInput `json:"citations"`
	ProblemUUID         string          `json:"problemUuid,omitempty"`
	ProblemRuleFeedback string          `json:"problemRuleFeedback,omitempty"`
	ClientModel         string          `json:"clientModel,omitempty"`
	SourceDraftUUID     string          `json:"-"`
}

// CreateDirect 校验前提、行动归属、引用无环与本地 AI 问题规则自核验说明后，直接发布新观点。
func (s *Service) CreateDirect(ctx context.Context, userUUID string, input CreateDirectInput) (ExpressionView, error) {
	if !id.Valid(userUUID) {
		return ExpressionView{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	if !id.Valid(input.GraphUUID) {
		return ExpressionView{}, fault.New(fault.Invalid, "引文图标识无效")
	}
	title, markdown, err := validateDirectContent(input.Title, input.Markdown)
	if err != nil {
		return ExpressionView{}, err
	}
	graph, err := s.repo.FindGraphMeta(ctx, input.GraphUUID)
	if err != nil {
		return ExpressionView{}, err
	}
	actionIDs, _, err := s.validateActions(ctx, userUUID, input.ActionUUIDs)
	if err != nil {
		return ExpressionView{}, err
	}
	cleanCites, _, err := s.validateCitations(ctx, input.GraphUUID, userUUID, nil, input.Citations, true)
	if err != nil {
		return ExpressionView{}, err
	}
	problemPtr, ruleFeedback, err := s.validateDirectProblem(ctx, input.GraphUUID, input.ProblemUUID, input.ProblemRuleFeedback)
	if err != nil {
		return ExpressionView{}, err
	}
	if s.media != nil {
		var allowed []appmedia.OwnerRef
		if id.Valid(input.SourceDraftUUID) {
			allowed = append(allowed, appmedia.OwnerRef{Type: "draft", UUID: input.SourceDraftUUID})
		}
		markdown, err = s.media.PrepareOwnedMarkdown(ctx, identity.Actor{UserID: userUUID}, markdown, allowed...)
		if err != nil {
			return ExpressionView{}, err
		}
	}
	convUUID, _, err := s.repo.EnsureConversation(ctx, input.GraphUUID, userUUID, "", nil)
	if err != nil {
		return ExpressionView{}, err
	}
	modelName := normalizeDirectModel(input.ClientModel)
	gen, _, err := s.repo.RecordGeneration(ctx, RecordGenerationParams{
		ConversationUUID:     convUUID,
		GraphUUID:            input.GraphUUID,
		AuthorUUID:           userUUID,
		RequestKey:           id.New(),
		UserMessage:          "",
		AIReply:              "",
		PromptSnapshot:       graph.ExpressionPrompt,
		ActionUUIDs:          actionIDs,
		Citations:            cleanCites,
		ProblemUUID:          problemPtr,
		ProblemRuleSatisfied: problemPtr != nil,
		ProblemRuleFeedback:  ruleFeedback,
		Model:                modelName,
		GeneratedTitle:       title,
		GeneratedMarkdown:    markdown,
	})
	if err != nil {
		return ExpressionView{}, err
	}
	created, err := s.repo.ConfirmCreate(ctx, gen, userUUID)
	if err != nil {
		return ExpressionView{}, err
	}
	return toExpressionView(created), nil
}

// UpdateDirect 校验版本、归属与前提后，直接更新作者已有观点。
func (s *Service) UpdateDirect(ctx context.Context, userUUID string, input UpdateDirectInput) (ExpressionView, error) {
	if !id.Valid(userUUID) {
		return ExpressionView{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	if !id.Valid(input.ExpressionUUID) || input.Version == 0 {
		return ExpressionView{}, fault.New(fault.Invalid, "观点标识或版本号无效")
	}
	title, markdown, err := validateDirectContent(input.Title, input.Markdown)
	if err != nil {
		return ExpressionView{}, err
	}
	existing, err := s.repo.FindExpressionByUUID(ctx, input.ExpressionUUID)
	if err != nil {
		return ExpressionView{}, err
	}
	if existing.AuthorUUID != userUUID {
		return ExpressionView{}, fault.New(fault.Forbidden, "只能修改自己的观点")
	}
	graph, err := s.repo.FindGraphMeta(ctx, existing.GraphUUID)
	if err != nil {
		return ExpressionView{}, err
	}
	actionIDs, _, err := s.validateActions(ctx, userUUID, input.ActionUUIDs)
	if err != nil {
		return ExpressionView{}, err
	}
	cleanCites, _, err := s.validateCitations(ctx, existing.GraphUUID, userUUID, &existing, input.Citations, true)
	if err != nil {
		return ExpressionView{}, err
	}
	problemPtr, ruleFeedback, err := s.validateDirectProblem(ctx, existing.GraphUUID, input.ProblemUUID, input.ProblemRuleFeedback)
	if err != nil {
		return ExpressionView{}, err
	}
	if s.media != nil {
		allowed := []appmedia.OwnerRef{{Type: "expression", UUID: existing.UUID}}
		if id.Valid(input.SourceDraftUUID) {
			allowed = append(allowed, appmedia.OwnerRef{Type: "draft", UUID: input.SourceDraftUUID})
		}
		markdown, err = s.media.PrepareOwnedMarkdown(ctx, identity.Actor{UserID: userUUID}, markdown, allowed...)
		if err != nil {
			return ExpressionView{}, err
		}
	}
	existingConv := strings.TrimSpace(existing.ConversationUUID)
	exprUUID := existing.UUID
	convUUID, _, err := s.repo.EnsureConversation(ctx, existing.GraphUUID, userUUID, existingConv, &exprUUID)
	if err != nil {
		return ExpressionView{}, err
	}
	modelName := normalizeDirectModel(input.ClientModel)
	gen, _, err := s.repo.RecordGeneration(ctx, RecordGenerationParams{
		ConversationUUID:     convUUID,
		GraphUUID:            existing.GraphUUID,
		ExpressionUUID:       &exprUUID,
		AuthorUUID:           userUUID,
		RequestKey:           id.New(),
		UserMessage:          "",
		AIReply:              "",
		PromptSnapshot:       graph.ExpressionPrompt,
		ActionUUIDs:          actionIDs,
		Citations:            cleanCites,
		ProblemUUID:          problemPtr,
		ProblemRuleSatisfied: problemPtr != nil,
		ProblemRuleFeedback:  ruleFeedback,
		Model:                modelName,
		GeneratedTitle:       title,
		GeneratedMarkdown:    markdown,
	})
	if err != nil {
		return ExpressionView{}, err
	}
	updated, err := s.repo.ConfirmUpdate(ctx, existing.UUID, userUUID, input.Version, gen)
	if err != nil {
		return ExpressionView{}, err
	}
	return toExpressionView(updated), nil
}

func validateDirectContent(rawTitle, rawMarkdown string) (string, string, error) {
	title := strings.TrimSpace(rawTitle)
	markdown := strings.TrimSpace(rawMarkdown)
	if title == "" || utf8.RuneCountInString(title) > constants.ExpressionMaxTitleRunes {
		return "", "", fault.New(fault.Invalid, fmt.Sprintf("观点标题不能为空且不能超过 %d 字", constants.ExpressionMaxTitleRunes))
	}
	if markdown == "" || utf8.RuneCountInString(markdown) > constants.ExpressionMaxMarkdownRunes {
		return "", "", fault.New(fault.Invalid, fmt.Sprintf("观点正文不能为空且不能超过 %d 字", constants.ExpressionMaxMarkdownRunes))
	}
	return title, markdown, nil
}

func (s *Service) validateDirectProblem(ctx context.Context, graphUUID, rawProblemUUID, rawFeedback string) (*string, string, error) {
	problemID := strings.TrimSpace(rawProblemUUID)
	if problemID == "" {
		return nil, "", nil
	}
	if !id.Valid(problemID) {
		return nil, "", fault.New(fault.Invalid, "问题标识无效")
	}
	if _, err := s.repo.FindProblemByUUID(ctx, graphUUID, problemID); err != nil {
		return nil, "", err
	}
	feedback := strings.TrimSpace(rawFeedback)
	if feedback == "" {
		return nil, "", fault.New(fault.Invalid, "关联问题发布时，请由本地 AI 先完成问题规则自核验并填写 problemRuleFeedback 核验说明")
	}
	if utf8.RuneCountInString(feedback) > 1000 {
		return nil, "", fault.New(fault.Invalid, "问题规则核验说明不能超过 1000 字")
	}
	return &problemID, feedback, nil
}

func normalizeDirectModel(raw string) string {
	v := strings.TrimSpace(raw)
	var b strings.Builder
	for _, r := range v {
		if r >= 0x20 && r <= 0x7e {
			b.WriteRune(r)
		}
	}
	clean := strings.TrimSpace(b.String())
	if clean == "" {
		return "unknown"
	}
	if len(clean) > 64 {
		return clean[:64]
	}
	return clean
}
