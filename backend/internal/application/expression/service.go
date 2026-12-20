package expression

import (
	"context"
	"strings"
	"time"
	"unicode/utf8"

	appai "github.com/singaurora/exec-graph/backend/internal/application/ai"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
)

const (
	maxEvidenceActions  = constants.ExpressionMaxEvidenceActions
	maxExpressionCites  = constants.ExpressionMaxCitations
	maxChatMessageRunes = constants.ExpressionChatMessageLimit
	defaultExprPageSize = 20
)

// AIProvider 是平台固定 AI 模型的推理接口，直接复用 infrastructure/ai.Client。
type AIProvider interface {
	Model() string
	Complete(ctx context.Context, messages []appai.Message) (appai.Completion, error)
}

// Repository 定义表达与 AI 推理对话的数据访问契约。
type Repository interface {
	FindGraphMeta(ctx context.Context, graphUUID string) (GraphMeta, error)
	FindProblemByUUID(ctx context.Context, graphUUID, problemUUID string) (ProblemPremise, error)
	FindActionsByUUIDs(ctx context.Context, authorUUID string, uuids []string) ([]ActionPremise, error)
	FindExpressionsByUUIDs(ctx context.Context, uuids []string) ([]CitationPremise, error)
	HasCitationPath(ctx context.Context, fromExprUUID, toExprUUID string) (bool, error)
	EnsureConversation(ctx context.Context, graphUUID, ownerUUID, conversationUUID string, expressionUUID *string) (string, []StoredMessage, error)
	LoadConversationMessages(ctx context.Context, graphUUID, ownerUUID, conversationUUID string) ([]StoredMessage, error)
	RecordGeneration(ctx context.Context, params RecordGenerationParams) (StoredGeneration, []StoredMessage, error)
	FindGeneration(ctx context.Context, generationUUID string) (StoredGeneration, error)
	FindLatestDraftGeneration(ctx context.Context, conversationUUID string) (*StoredGeneration, error)
	ConfirmCreate(ctx context.Context, gen StoredGeneration, authorUUID string) (StoredExpression, error)
	ConfirmUpdate(ctx context.Context, expressionUUID, authorUUID string, expectedVersion uint32, gen StoredGeneration) (StoredExpression, error)
	SoftDelete(ctx context.Context, expressionUUID, authorUUID string) error
	FindExpressionByUUID(ctx context.Context, expressionUUID string) (StoredExpression, error)
	LoadDetailExtras(ctx context.Context, expr StoredExpression) ([]EvidenceActionView, []CitationView, []CitationView, []StoredMessage, error)
	ListByGraph(ctx context.Context, viewerUUID, graphUUID, keyword, tag, tagPrefix string, onlyTagged bool, sort string, offset, limit int) ([]StoredExpression, int64, error)
	ListByAuthor(ctx context.Context, authorUUID, keyword, sort string, offset, limit int) ([]StoredExpression, int64, error)
	ListHighlights(ctx context.Context, userUUID string) ([]StoredExpression, error)
	ListFollowingExpressions(ctx context.Context, userUUID string, offset, limit int) ([]StoredExpression, int64, error)
	ListFollowingCitations(ctx context.Context, userUUID string, offset, limit int) ([]CitationView, int64, error)
	LoadGraphNetwork(ctx context.Context, graphUUID string) ([]StoredExpression, []CitationView, error)
	ReplaceUserTags(ctx context.Context, userUUID, graphUUID, expressionUUID string, tags []string) ([]string, error)
	LoadUserTagsForExpressions(ctx context.Context, userUUID string, expressionUUIDs []string) (map[string][]string, error)
	ListUserTags(ctx context.Context, userUUID, graphUUID string) ([]TagSummaryView, []string, error)
}

// RecordGenerationParams 封装单轮 AI 推理落库所需字段。
type RecordGenerationParams struct {
	ConversationUUID     string
	GraphUUID            string
	ExpressionUUID       *string
	AuthorUUID           string
	RequestKey           string
	UserMessage          string
	AIReply              string
	PromptSnapshot       string
	ActionUUIDs          []string
	Citations            []CitationInput
	ProblemUUID          *string
	ProblemRuleSatisfied bool
	ProblemRuleFeedback  string
	GraphPromptFeedback  string
	Model                string
	GeneratedTitle       string
	GeneratedMarkdown    string
	InputTokens          uint32
	OutputTokens         uint32
}

// Service 实现表达（论文）与固定 AI 推理的核心业务规则。
type Service struct {
	repo Repository
	ai   AIProvider
}

// New 创建表达应用服务。
func New(repo Repository, ai AIProvider) *Service {
	return &Service{repo: repo, ai: ai}
}

// Generate 校验前提并调用平台固定 AI 生成本轮推理回复与候选最终表达。
func (s *Service) Generate(ctx context.Context, userUUID string, input GenerateInput) (GenerateResult, error) {
	return s.GenerateStream(ctx, userUUID, input, nil)
}

// GenerateStream 执行写作 AI 推理并在只读工具检索与整理阶段实时回调 onEvent，供 SSE 流式推送。
func (s *Service) GenerateStream(ctx context.Context, userUUID string, input GenerateInput, onEvent func(StreamEvent)) (GenerateResult, error) {
	if !id.Valid(userUUID) {
		return GenerateResult{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	if !id.Valid(input.GraphUUID) {
		return GenerateResult{}, fault.New(fault.Invalid, "图标识无效")
	}
	if s.ai == nil || strings.TrimSpace(s.ai.Model()) == "" {
		return GenerateResult{}, fault.New(fault.Unavailable, "平台 AI 暂未启用")
	}
	msg := strings.TrimSpace(input.Message)
	if msg == "" || utf8.RuneCountInString(msg) > maxChatMessageRunes {
		return GenerateResult{}, fault.New(fault.Invalid, "对话说明不能为空且不超过 4000 字")
	}
	reqKey := strings.TrimSpace(input.RequestKey)
	if reqKey == "" {
		reqKey = id.New()
	} else if !id.Valid(reqKey) {
		return GenerateResult{}, fault.New(fault.Invalid, "请求幂等键无效")
	}
	graph, err := s.repo.FindGraphMeta(ctx, input.GraphUUID)
	if err != nil {
		return GenerateResult{}, err
	}
	var existing *StoredExpression
	var exprPtr *string
	if strings.TrimSpace(input.ExpressionUUID) != "" {
		if !id.Valid(input.ExpressionUUID) {
			return GenerateResult{}, fault.New(fault.Invalid, "观点标识无效")
		}
		found, err := s.repo.FindExpressionByUUID(ctx, input.ExpressionUUID)
		if err != nil {
			return GenerateResult{}, err
		}
		if found.AuthorUUID != userUUID {
			return GenerateResult{}, fault.New(fault.Forbidden, "只能修改自己的观点")
		}
		if found.GraphUUID != input.GraphUUID {
			return GenerateResult{}, fault.New(fault.Invalid, "观点不属于当前引文图")
		}
		existing = &found
		v := found.UUID
		exprPtr = &v
	}
	actionIDs, actions, err := s.validateActions(ctx, userUUID, input.ActionUUIDs)
	if err != nil {
		return GenerateResult{}, err
	}
	cites, citePremises, err := s.validateCitations(ctx, input.GraphUUID, userUUID, existing, input.Citations, false)
	if err != nil {
		return GenerateResult{}, err
	}
	var problemPremise *ProblemPremise
	var problemPtr *string
	if pid := strings.TrimSpace(input.ProblemUUID); pid != "" {
		if !id.Valid(pid) {
			return GenerateResult{}, fault.New(fault.Invalid, "问题标识无效")
		}
		prob, err := s.repo.FindProblemByUUID(ctx, input.GraphUUID, pid)
		if err != nil {
			return GenerateResult{}, err
		}
		problemPremise = &prob
		v := prob.UUID
		problemPtr = &v
	}
	convID := strings.TrimSpace(input.ConversationUUID)
	if convID == "" && existing != nil {
		convID = existing.ConversationUUID
	}
	if convID != "" && !id.Valid(convID) {
		return GenerateResult{}, fault.New(fault.Invalid, "对话标识无效")
	}
	convUUID, history, err := s.repo.EnsureConversation(ctx, input.GraphUUID, userUUID, convID, exprPtr)
	if err != nil {
		return GenerateResult{}, err
	}
	latestDraft, err := s.repo.FindLatestDraftGeneration(ctx, convUUID)
	if err != nil {
		return GenerateResult{}, err
	}
	var draftCtx *promptDraftContext
	if latestDraft != nil && strings.TrimSpace(latestDraft.GeneratedMarkdown) != "" {
		probID := ""
		if latestDraft.ProblemUUID != nil {
			probID = strings.TrimSpace(*latestDraft.ProblemUUID)
		}
		draftCtx = &promptDraftContext{
			Title:                latestDraft.GeneratedTitle,
			Markdown:             latestDraft.GeneratedMarkdown,
			FromPublished:        false,
			ProblemUUID:          probID,
			ProblemRuleSatisfied: latestDraft.ProblemRuleSatisfied,
		}
	} else if existing != nil && strings.TrimSpace(existing.Markdown) != "" {
		draftCtx = &promptDraftContext{
			Title:         existing.Title,
			Markdown:      existing.Markdown,
			FromPublished: true,
		}
	}
	hasCarryForwardDraft := latestDraft != nil && strings.TrimSpace(latestDraft.GeneratedMarkdown) != ""
	hasCustomGraphPrompt := strings.TrimSpace(graph.ExpressionPrompt) != ""
	toolRepo, hasToolRepo := s.repo.(ToolRepository)
	_, hasToolAI := s.ai.(appai.ToolProvider)
	toolsEnabled := hasToolRepo && hasToolAI
	promptMessages, refToUUID := buildPromptMessages(graph, userUUID, actions, citePremises, problemPremise, draftCtx, history, msg, toolsEnabled)
	var rt *toolRuntime
	if toolsEnabled {
		selectedActSet := make(map[string]struct{}, len(actionIDs))
		for _, aid := range actionIDs {
			selectedActSet[aid] = struct{}{}
		}
		selectedCiteSet := make(map[string]struct{}, len(cites))
		for _, c := range cites {
			selectedCiteSet[c.SourceExpressionUUID] = struct{}{}
		}
		rt = &toolRuntime{
			repo:                s.repo,
			toolRepo:            toolRepo,
			viewerUUID:          userUUID,
			currentGraphUUID:    input.GraphUUID,
			selectedActionSet:   selectedActSet,
			selectedCitationSet: selectedCiteSet,
		}
	}
	completion, toolTraces, finalMsgs, err := s.runCompletionWithTools(ctx, promptMessages, rt, onEvent)
	if err != nil {
		return GenerateResult{}, err
	}
	parsed, err := parseAIOutput(completion.Content, refToUUID, problemPremise != nil, hasCustomGraphPrompt, hasCarryForwardDraft)
	if err != nil {
		if onEvent != nil {
			onEvent(StreamEvent{Type: "status", Label: "正在整理输出格式…"})
		}
		// 若带工具回合后模型直接输出了自然语言或格式不规范，复用已检索上下文以强制 json_object 补做一次轻量格式收敛，不重跑工具循环。
		repairMsgs := append([]appai.Message(nil), finalMsgs...)
		repairMsgs = append(repairMsgs,
			appai.Message{Role: "assistant", Content: completion.Content},
			appai.Message{Role: "user", Content: "请将你刚才的回复严格整理为系统约定的单个合法 JSON 对象（不要输出 JSON 以外的额外文字；如通过工具发现了值得加入关联的行动或观点，请一并填入 suggestedActionUuids / suggestedCitationUuids）。"},
		)
		repaired, rerr := s.ai.Complete(ctx, repairMsgs)
		if rerr != nil {
			return GenerateResult{}, err
		}
		completion.InputTokens += repaired.InputTokens
		completion.OutputTokens += repaired.OutputTokens
		completion.Content = repaired.Content
		parsed, err = parseAIOutput(completion.Content, refToUUID, problemPremise != nil, hasCustomGraphPrompt, hasCarryForwardDraft)
		if err != nil {
			return GenerateResult{}, err
		}
	}
	effectiveTitle := parsed.Title
	effectiveMarkdown := parsed.Markdown
	if effectiveMarkdown == "" && hasCarryForwardDraft {
		// 本轮未重写草稿时自动沿用同一会话已有未发布草稿，使补全引文理由或核验后可直接发布。
		effectiveTitle = latestDraft.GeneratedTitle
		effectiveMarkdown = latestDraft.GeneratedMarkdown
	}
	cites = mergeAICitations(cites, citePremises, userUUID, parsed.Citations)
	suggestedActions, suggestedCitations := s.hydrateSuggestedRelations(ctx, userUUID, existing, actionIDs, cites, parsed.SuggestedActionUUIDs, parsed.SuggestedCitationUUIDs)
	gen, updatedMessages, err := s.repo.RecordGeneration(ctx, RecordGenerationParams{
		ConversationUUID:     convUUID,
		GraphUUID:            input.GraphUUID,
		ExpressionUUID:       exprPtr,
		AuthorUUID:           userUUID,
		RequestKey:           reqKey,
		UserMessage:          msg,
		AIReply:              parsed.Reply,
		PromptSnapshot:       graph.ExpressionPrompt,
		ActionUUIDs:          actionIDs,
		Citations:            cites,
		ProblemUUID:          problemPtr,
		ProblemRuleSatisfied: parsed.ProblemRuleSatisfied,
		ProblemRuleFeedback:  parsed.ProblemRuleFeedback,
		GraphPromptFeedback:  parsed.GraphPromptFeedback,
		Model:                s.ai.Model(),
		GeneratedTitle:       effectiveTitle,
		GeneratedMarkdown:    effectiveMarkdown,
		InputTokens:          completion.InputTokens,
		OutputTokens:         completion.OutputTokens,
	})
	if err != nil {
		return GenerateResult{}, err
	}
	outProblemID := ""
	if problemPtr != nil {
		outProblemID = *problemPtr
	}
	return GenerateResult{
		ConversationUUID:     convUUID,
		GenerationUUID:       gen.UUID,
		Model:                gen.Model,
		Reply:                parsed.Reply,
		Title:                effectiveTitle,
		Markdown:             effectiveMarkdown,
		Messages:             toMessageViews(updatedMessages),
		ActionUUIDs:          actionIDs,
		Citations:            cites,
		ProblemUUID:          outProblemID,
		ProblemRuleSatisfied: parsed.ProblemRuleSatisfied,
		ProblemRuleFeedback:  parsed.ProblemRuleFeedback,
		GraphPromptFeedback:  parsed.GraphPromptFeedback,
		ToolTraces:           toolTraces,
		SuggestedActions:     suggestedActions,
		SuggestedCitations:   suggestedCitations,
	}, nil
}

// hydrateSuggestedRelations 对 AI 推荐新增的行动/引用 UUID 执行真实性与归属过滤，剔除已选、无效、已删除或越权条目。
func (s *Service) hydrateSuggestedRelations(
	ctx context.Context,
	authorUUID string,
	existing *StoredExpression,
	selectedActionIDs []string,
	selectedCitations []CitationInput,
	rawActionIDs []string,
	rawCitationIDs []string,
) ([]EvidenceActionView, []SuggestedCitationView) {
	selectedActSet := make(map[string]struct{}, len(selectedActionIDs))
	for _, u := range selectedActionIDs {
		selectedActSet[u] = struct{}{}
	}
	pendingActionIDs := make([]string, 0, len(rawActionIDs))
	for _, u := range rawActionIDs {
		if _, dup := selectedActSet[u]; !dup {
			pendingActionIDs = append(pendingActionIDs, u)
		}
	}
	var suggestedActions []EvidenceActionView
	if len(pendingActionIDs) > 0 {
		if found, err := s.repo.FindActionsByUUIDs(ctx, authorUUID, pendingActionIDs); err == nil {
			for _, a := range found {
				suggestedActions = append(suggestedActions, EvidenceActionView{
					UUID:      a.UUID,
					Title:     a.Title,
					Markdown:  a.Markdown,
					CreatedAt: timezone.InChina(a.CreatedAt).Format(time.RFC3339),
				})
			}
		}
	}

	selectedCiteSet := make(map[string]struct{}, len(selectedCitations))
	for _, c := range selectedCitations {
		selectedCiteSet[c.SourceExpressionUUID] = struct{}{}
	}
	pendingCiteIDs := make([]string, 0, len(rawCitationIDs))
	for _, u := range rawCitationIDs {
		if existing != nil && u == existing.UUID {
			continue
		}
		if _, dup := selectedCiteSet[u]; !dup {
			pendingCiteIDs = append(pendingCiteIDs, u)
		}
	}
	var suggestedCitations []SuggestedCitationView
	if len(pendingCiteIDs) > 0 {
		if found, err := s.repo.FindExpressionsByUUIDs(ctx, pendingCiteIDs); err == nil {
			byID := make(map[string]CitationPremise, len(found))
			for _, f := range found {
				byID[f.UUID] = f
			}
			for _, u := range pendingCiteIDs {
				item, ok := byID[u]
				if !ok {
					continue
				}
				suggestedCitations = append(suggestedCitations, SuggestedCitationView{
					UUID:       item.UUID,
					GraphUUID:  item.GraphUUID,
					GraphTitle: item.GraphTitle,
					AuthorUUID: item.AuthorUUID,
					AuthorName: item.AuthorName,
					Title:      item.Title,
					Markdown:   item.Markdown,
					IsSelf:     item.AuthorUUID == authorUUID,
				})
			}
		}
	}
	return suggestedActions, suggestedCitations
}

// mergeAICitations 将 AI 依对话判定的他人引文态度与理由回填到本轮引用列表；本人自引始终锁定为认可与固定理由。
func mergeAICitations(base []CitationInput, premises []CitationPremise, authorUUID string, aiCites []CitationInput) []CitationInput {
	if len(base) == 0 {
		return base
	}
	authorBySource := make(map[string]string, len(premises))
	for _, p := range premises {
		authorBySource[p.UUID] = p.AuthorUUID
	}
	aiBySource := make(map[string]CitationInput, len(aiCites))
	for _, c := range aiCites {
		aiBySource[c.SourceExpressionUUID] = c
	}
	out := make([]CitationInput, len(base))
	copy(out, base)
	for i := range out {
		if authorBySource[out[i].SourceExpressionUUID] == authorUUID {
			out[i].Stance = "adopt"
			out[i].Opinion = constants.SelfCitationFixedOpinion
			continue
		}
		if filled, ok := aiBySource[out[i].SourceExpressionUUID]; ok {
			out[i].Stance = filled.Stance
			out[i].Opinion = filled.Opinion
		}
	}
	return out
}

func toExpressionView(item StoredExpression) ExpressionView {
	return ExpressionView{
		UUID:          item.UUID,
		Code:          item.Code,
		GraphUUID:     item.GraphUUID,
		GraphTitle:    item.GraphTitle,
		AuthorUUID:    item.AuthorUUID,
		Author:        item.Author,
		Title:         item.Title,
		Markdown:      item.Markdown,
		Model:         item.Model,
		EvidenceCount: item.EvidenceCount,
		CitationCount: item.CitationCount,
		Problem:       item.Problem,
		Version:       item.Version,
		CreatedAt:     timezone.InChina(item.CreatedAt).Format(time.RFC3339),
		UpdatedAt:     timezone.InChina(item.UpdatedAt).Format(time.RFC3339),
	}
}
