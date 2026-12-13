package expression

import (
	"context"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	appgen "github.com/singaurora/exec-graph/backend/internal/application/generation"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
)

const (
	maxEvidenceActions  = 20
	maxExpressionCites  = 20
	maxChatMessageRunes = constants.ExpressionChatMessageLimit
	defaultExprPageSize = 20
)

// AIProvider 是平台固定 AI 模型的推理接口，直接复用 infrastructure/ai.Client。
type AIProvider interface {
	Model() string
	Complete(ctx context.Context, messages []appgen.Message) (appgen.Completion, error)
}

// Repository 定义表达与 AI 推理对话的数据访问契约。
type Repository interface {
	FindGraphMeta(ctx context.Context, graphUUID string) (GraphMeta, error)
	FindProblemByUUID(ctx context.Context, graphUUID, problemUUID string) (ProblemPremise, error)
	FindActionsByUUIDs(ctx context.Context, authorUUID string, uuids []string) ([]ActionPremise, error)
	FindExpressionsByUUIDs(ctx context.Context, graphUUID string, uuids []string) ([]CitationPremise, error)
	HasCitationPath(ctx context.Context, graphUUID, fromExprUUID, toExprUUID string) (bool, error)
	EnsureConversation(ctx context.Context, graphUUID, ownerUUID, conversationUUID string, expressionUUID *string) (string, []StoredMessage, error)
	LoadConversationMessages(ctx context.Context, graphUUID, ownerUUID, conversationUUID string) ([]StoredMessage, error)
	RecordGeneration(ctx context.Context, params RecordGenerationParams) (StoredGeneration, []StoredMessage, error)
	FindGeneration(ctx context.Context, generationUUID string) (StoredGeneration, error)
	ConfirmCreate(ctx context.Context, gen StoredGeneration, authorUUID string) (StoredExpression, error)
	ConfirmUpdate(ctx context.Context, expressionUUID, authorUUID string, expectedVersion uint32, gen StoredGeneration) (StoredExpression, error)
	SoftDelete(ctx context.Context, expressionUUID, authorUUID string) error
	FindExpressionByUUID(ctx context.Context, expressionUUID string) (StoredExpression, error)
	LoadDetailExtras(ctx context.Context, expr StoredExpression) ([]EvidenceActionView, []CitationView, []CitationView, []StoredMessage, error)
	ListByGraph(ctx context.Context, graphUUID, keyword, sort string, offset, limit int) ([]StoredExpression, int64, error)
	ListByAuthor(ctx context.Context, authorUUID, keyword, sort string, offset, limit int) ([]StoredExpression, int64, error)
	ListFeed(ctx context.Context, keyword, sort string, offset, limit int) ([]StoredExpression, int64, error)
	ListHighlights(ctx context.Context, userUUID string) ([]StoredExpression, error)
	ListFollowingExpressions(ctx context.Context, userUUID string, offset, limit int) ([]StoredExpression, int64, error)
	ListFollowingCitations(ctx context.Context, userUUID string, offset, limit int) ([]CitationView, int64, error)
	LoadGraphNetwork(ctx context.Context, graphUUID string) ([]StoredExpression, []CitationView, error)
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

// Generate 校验三个前提并调用平台固定 AI 生成本轮推理回复与候选最终表达。
func (s *Service) Generate(ctx context.Context, userUUID string, input GenerateInput) (GenerateResult, error) {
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
	hasCustomGraphPrompt := strings.TrimSpace(graph.ExpressionPrompt) != ""
	promptMessages := buildPromptMessages(graph, userUUID, actions, citePremises, problemPremise, existing, history, msg)
	completion, err := s.ai.Complete(ctx, promptMessages)
	if err != nil {
		return GenerateResult{}, err
	}
	parsed, err := parseAIOutput(completion.Content, problemPremise != nil, hasCustomGraphPrompt)
	if err != nil {
		return GenerateResult{}, err
	}
	cites = mergeAICitations(cites, citePremises, userUUID, parsed.Citations)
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
		GeneratedTitle:       parsed.Title,
		GeneratedMarkdown:    parsed.Markdown,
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
		Title:                parsed.Title,
		Markdown:             parsed.Markdown,
		Messages:             toMessageViews(updatedMessages),
		ActionUUIDs:          actionIDs,
		Citations:            cites,
		ProblemUUID:          outProblemID,
		ProblemRuleSatisfied: parsed.ProblemRuleSatisfied,
		ProblemRuleFeedback:  parsed.ProblemRuleFeedback,
		GraphPromptFeedback:  parsed.GraphPromptFeedback,
	}, nil
}

// Create 确认一轮成功的 AI 推理结果并正式发布表达。
func (s *Service) Create(ctx context.Context, userUUID string, input CreateInput) (ExpressionView, error) {
	if !id.Valid(userUUID) {
		return ExpressionView{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	if !id.Valid(input.GenerationUUID) {
		return ExpressionView{}, fault.New(fault.Invalid, "生成记录标识无效")
	}
	gen, err := s.repo.FindGeneration(ctx, input.GenerationUUID)
	if err != nil {
		return ExpressionView{}, err
	}
	if gen.RequestedByUUID != userUUID {
		return ExpressionView{}, fault.New(fault.Forbidden, "只能发布本人的推理生成结果")
	}
	if gen.Status != "succeeded" || strings.TrimSpace(gen.GeneratedMarkdown) == "" {
		return ExpressionView{}, fault.New(fault.Conflict, "当前生成尚未完成或不可发布")
	}
	if utf8.RuneCountInString(strings.TrimSpace(gen.GeneratedTitle)) > constants.ExpressionMaxTitleRunes {
		return ExpressionView{}, fault.New(fault.Invalid, fmt.Sprintf("观点标题不能超过 %d 字", constants.ExpressionMaxTitleRunes))
	}
	if utf8.RuneCountInString(strings.TrimSpace(gen.GeneratedMarkdown)) > constants.ExpressionMaxMarkdownRunes {
		return ExpressionView{}, fault.New(fault.Invalid, fmt.Sprintf("观点正文不能超过 %d 字", constants.ExpressionMaxMarkdownRunes))
	}
	if gen.ExpressionUUID != nil && *gen.ExpressionUUID != "" {
		return ExpressionView{}, fault.New(fault.Invalid, "该生成记录用于修改已有观点，请调用更新接口")
	}
	if gen.ProblemUUID != nil && strings.TrimSpace(*gen.ProblemUUID) != "" {
		if !gen.ProblemRuleSatisfied {
			return ExpressionView{}, fault.New(fault.Conflict, "当前观点尚未满足所选问题的规则，请继续在 AI 对话中完善后再发布")
		}
		if _, err := s.repo.FindProblemByUUID(ctx, gen.GraphUUID, *gen.ProblemUUID); err != nil {
			return ExpressionView{}, err
		}
	}
	cleanCites, _, err := s.validateCitations(ctx, gen.GraphUUID, userUUID, nil, gen.Citations, true)
	if err != nil {
		return ExpressionView{}, err
	}
	gen.Citations = cleanCites
	created, err := s.repo.ConfirmCreate(ctx, gen, userUUID)
	if err != nil {
		return ExpressionView{}, err
	}
	return toExpressionView(created), nil
}

// Update 确认继续对话的新一轮 AI 生成结果，更新已有表达的最终文本及前提关联。
func (s *Service) Update(ctx context.Context, userUUID string, input UpdateInput) (ExpressionView, error) {
	if !id.Valid(userUUID) {
		return ExpressionView{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	if !id.Valid(input.ExpressionUUID) || !id.Valid(input.GenerationUUID) || input.Version == 0 {
		return ExpressionView{}, fault.New(fault.Invalid, "观点更新参数无效")
	}
	gen, err := s.repo.FindGeneration(ctx, input.GenerationUUID)
	if err != nil {
		return ExpressionView{}, err
	}
	if gen.RequestedByUUID != userUUID {
		return ExpressionView{}, fault.New(fault.Forbidden, "只能使用本人的推理生成结果")
	}
	if gen.Status != "succeeded" || strings.TrimSpace(gen.GeneratedMarkdown) == "" {
		return ExpressionView{}, fault.New(fault.Conflict, "当前生成尚未完成或不可保存")
	}
	if utf8.RuneCountInString(strings.TrimSpace(gen.GeneratedTitle)) > constants.ExpressionMaxTitleRunes {
		return ExpressionView{}, fault.New(fault.Invalid, fmt.Sprintf("观点标题不能超过 %d 字", constants.ExpressionMaxTitleRunes))
	}
	if utf8.RuneCountInString(strings.TrimSpace(gen.GeneratedMarkdown)) > constants.ExpressionMaxMarkdownRunes {
		return ExpressionView{}, fault.New(fault.Invalid, fmt.Sprintf("观点正文不能超过 %d 字", constants.ExpressionMaxMarkdownRunes))
	}
	existing, err := s.repo.FindExpressionByUUID(ctx, input.ExpressionUUID)
	if err != nil {
		return ExpressionView{}, err
	}
	if existing.AuthorUUID != userUUID {
		return ExpressionView{}, fault.New(fault.Forbidden, "只能修改自己的观点")
	}
	if existing.GraphUUID != gen.GraphUUID {
		return ExpressionView{}, fault.New(fault.Invalid, "生成记录与观点所属引文图不一致")
	}
	if gen.ProblemUUID != nil && strings.TrimSpace(*gen.ProblemUUID) != "" {
		if !gen.ProblemRuleSatisfied {
			return ExpressionView{}, fault.New(fault.Conflict, "当前观点尚未满足所选问题的规则，请继续在 AI 对话中完善后再更新")
		}
		if _, err := s.repo.FindProblemByUUID(ctx, existing.GraphUUID, *gen.ProblemUUID); err != nil {
			return ExpressionView{}, err
		}
	}
	cleanCites, _, err := s.validateCitations(ctx, existing.GraphUUID, userUUID, &existing, gen.Citations, true)
	if err != nil {
		return ExpressionView{}, err
	}
	gen.Citations = cleanCites
	updated, err := s.repo.ConfirmUpdate(ctx, input.ExpressionUUID, userUUID, input.Version, gen)
	if err != nil {
		return ExpressionView{}, err
	}
	return toExpressionView(updated), nil
}

// Delete 逻辑删除作者本人发布的表达。
func (s *Service) Delete(ctx context.Context, userUUID string, input DeleteInput) error {
	if !id.Valid(userUUID) {
		return fault.New(fault.Unauthenticated, "请先登录")
	}
	if !id.Valid(input.ExpressionUUID) {
		return fault.New(fault.Invalid, "观点标识无效")
	}
	return s.repo.SoftDelete(ctx, input.ExpressionUUID, userUUID)
}

func (s *Service) validateActions(ctx context.Context, authorUUID string, raw []string) ([]string, []ActionPremise, error) {
	if len(raw) == 0 {
		return []string{}, nil, nil
	}
	seen := make(map[string]struct{}, len(raw))
	ids := make([]string, 0, len(raw))
	for _, item := range raw {
		v := strings.TrimSpace(item)
		if v == "" {
			continue
		}
		if !id.Valid(v) {
			return nil, nil, fault.New(fault.Invalid, "依据行动标识无效")
		}
		if _, ok := seen[v]; ok {
			continue
		}
		seen[v] = struct{}{}
		ids = append(ids, v)
	}
	if len(ids) > maxEvidenceActions {
		return nil, nil, fault.New(fault.Invalid, "单条观点最多关联 20 条个人行动依据")
	}
	if len(ids) == 0 {
		return []string{}, nil, nil
	}
	found, err := s.repo.FindActionsByUUIDs(ctx, authorUUID, ids)
	if err != nil {
		return nil, nil, err
	}
	if len(found) != len(ids) {
		return nil, nil, fault.New(fault.Invalid, "只能选择本人行动库中未删除的行动作为依据")
	}
	return ids, found, nil
}

func (s *Service) validateCitations(ctx context.Context, graphUUID, authorUUID string, existing *StoredExpression, raw []CitationInput, requireFilled bool) ([]CitationInput, []CitationPremise, error) {
	if len(raw) == 0 {
		return []CitationInput{}, nil, nil
	}
	seen := make(map[string]struct{}, len(raw))
	clean := make([]CitationInput, 0, len(raw))
	sourceIDs := make([]string, 0, len(raw))
	for _, item := range raw {
		src := strings.TrimSpace(item.SourceExpressionUUID)
		if !id.Valid(src) {
			return nil, nil, fault.New(fault.Invalid, "被引用观点标识无效")
		}
		if existing != nil && src == existing.UUID {
			return nil, nil, fault.New(fault.Invalid, "不能引用当前观点自身")
		}
		if _, ok := seen[src]; ok {
			continue
		}
		stance := strings.TrimSpace(item.Stance)
		if stance != "" && stance != "adopt" && stance != "doubt" && stance != "reject" {
			return nil, nil, fault.New(fault.Invalid, "引用立场只能是 adopt、doubt 或 reject")
		}
		opinion := strings.TrimSpace(item.Opinion)
		if utf8.RuneCountInString(opinion) > constants.ExpressionStanceOpinionLimit {
			return nil, nil, fault.New(fault.Invalid, "引用评语不能超过 256 字")
		}
		seen[src] = struct{}{}
		clean = append(clean, CitationInput{SourceExpressionUUID: src, Stance: stance, Opinion: opinion})
		sourceIDs = append(sourceIDs, src)
	}
	if len(clean) > maxExpressionCites {
		return nil, nil, fault.New(fault.Invalid, "单条观点最多引用 20 条观点")
	}
	found, err := s.repo.FindExpressionsByUUIDs(ctx, graphUUID, sourceIDs)
	if err != nil {
		return nil, nil, err
	}
	byID := make(map[string]CitationPremise, len(found))
	for _, f := range found {
		byID[f.UUID] = f
	}
	premises := make([]CitationPremise, 0, len(clean))
	for i := range clean {
		src, ok := byID[clean[i].SourceExpressionUUID]
		if !ok {
			return nil, nil, fault.New(fault.Invalid, "只能引用本引文图内已存在的观点")
		}
		if src.AuthorUUID == authorUUID {
			clean[i].Stance = "adopt"
			clean[i].Opinion = constants.SelfCitationFixedOpinion
		} else if requireFilled && (clean[i].Stance == "" || clean[i].Opinion == "") {
			return nil, nil, fault.New(fault.Conflict, "还有引用观点尚未由 AI 补全态度与理由，请先在 AI 对话中说明你的看法后再发布")
		}
		if existing != nil {
			hasCycle, err := s.repo.HasCitationPath(ctx, graphUUID, existing.UUID, src.UUID)
			if err != nil {
				return nil, nil, err
			}
			if hasCycle {
				return nil, nil, fault.New(fault.Invalid, "引用关系不能形成循环")
			}
		}
		src.Stance = clean[i].Stance
		src.Opinion = clean[i].Opinion
		premises = append(premises, src)
	}
	return clean, premises, nil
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

// ResolveDraft 按草稿中保存的 UUID 指针批量读取实时有效的问题、行动、引文、未发布对话与生成草稿；已删除或无权项自动忽略。
func (s *Service) ResolveDraft(ctx context.Context, userUUID string, input DraftResolveInput) (DraftResolvedView, error) {
	if !id.Valid(userUUID) {
		return DraftResolvedView{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	if !id.Valid(input.GraphUUID) {
		return DraftResolvedView{}, fault.New(fault.Invalid, "图标识无效")
	}
	out := DraftResolvedView{
		Messages:  []MessageView{},
		Actions:   []EvidenceActionView{},
		Citations: []DraftCitationItemView{},
	}

	if convID := strings.TrimSpace(input.ConversationUUID); id.Valid(convID) {
		if msgs, err := s.repo.LoadConversationMessages(ctx, input.GraphUUID, userUUID, convID); err == nil {
			out.ConversationUUID = convID
			out.Messages = toMessageViews(msgs)
		}
	}

	if genID := strings.TrimSpace(input.GenerationUUID); id.Valid(genID) {
		if gen, err := s.repo.FindGeneration(ctx, genID); err == nil &&
			gen.RequestedByUUID == userUUID &&
			gen.GraphUUID == input.GraphUUID &&
			gen.Status == "succeeded" &&
			strings.TrimSpace(gen.GeneratedMarkdown) != "" {
			probID := ""
			if gen.ProblemUUID != nil {
				probID = strings.TrimSpace(*gen.ProblemUUID)
			}
			out.Generation = &DraftGenerationView{
				UUID:                 gen.UUID,
				Model:                gen.Model,
				Title:                gen.GeneratedTitle,
				Markdown:             gen.GeneratedMarkdown,
				ProblemUUID:          probID,
				ProblemRuleSatisfied: gen.ProblemRuleSatisfied,
				ProblemRuleFeedback:  gen.ProblemRuleFeedback,
				GraphPromptFeedback:  gen.GraphPromptFeedback,
			}
		}
	}

	if probID := strings.TrimSpace(input.ProblemUUID); id.Valid(probID) {
		if prob, err := s.repo.FindProblemByUUID(ctx, input.GraphUUID, probID); err == nil {
			out.Problem = &ProblemTagSummary{
				UUID:     prob.UUID,
				Kind:     prob.Kind,
				Title:    prob.Title,
				RuleText: prob.RuleText,
			}
		}
	}

	actionIDs := cleanValidUniqueIDs(input.ActionUUIDs, maxEvidenceActions)
	if len(actionIDs) > 0 {
		found, err := s.repo.FindActionsByUUIDs(ctx, userUUID, actionIDs)
		if err != nil {
			return DraftResolvedView{}, err
		}
		for _, a := range found {
			out.Actions = append(out.Actions, EvidenceActionView{
				UUID:      a.UUID,
				Title:     a.Title,
				Markdown:  a.Markdown,
				CreatedAt: timezone.InChina(a.CreatedAt).Format(time.RFC3339),
			})
		}
	}

	citationIDs := cleanValidUniqueIDs(input.CitationUUIDs, maxExpressionCites)
	if len(citationIDs) > 0 {
		found, err := s.repo.FindExpressionsByUUIDs(ctx, input.GraphUUID, citationIDs)
		if err != nil {
			return DraftResolvedView{}, err
		}
		byID := make(map[string]CitationPremise, len(found))
		for _, item := range found {
			byID[item.UUID] = item
		}
		for _, uid := range citationIDs {
			item, ok := byID[uid]
			if !ok {
				continue
			}
			out.Citations = append(out.Citations, DraftCitationItemView{
				UUID:       item.UUID,
				AuthorUUID: item.AuthorUUID,
				AuthorName: item.AuthorName,
				Title:      item.Title,
				Markdown:   item.Markdown,
			})
		}
	}

	return out, nil
}

func cleanValidUniqueIDs(raw []string, limit int) []string {
	if len(raw) == 0 {
		return nil
	}
	seen := make(map[string]struct{}, len(raw))
	out := make([]string, 0, len(raw))
	for _, item := range raw {
		v := strings.TrimSpace(item)
		if !id.Valid(v) {
			continue
		}
		if _, dup := seen[v]; dup {
			continue
		}
		seen[v] = struct{}{}
		out = append(out, v)
		if len(out) >= limit {
			break
		}
	}
	return out
}

func toMessageViews(items []StoredMessage) []MessageView {
	out := make([]MessageView, 0, len(items))
	for _, m := range items {
		out = append(out, MessageView{
			UUID:           m.UUID,
			SequenceNumber: m.SequenceNumber,
			Speaker:        m.Speaker,
			Body:           m.Body,
			CreatedAt:      timezone.InChina(m.CreatedAt).Format(time.RFC3339),
		})
	}
	return out
}
