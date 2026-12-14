package expression

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	appai "github.com/singaurora/exec-graph/backend/internal/application/ai"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

type fakeAI struct {
	model        string
	lastMessages []appai.Message
	replyJSON    string
}

func (f *fakeAI) Model() string { return f.model }
func (f *fakeAI) Complete(_ context.Context, messages []appai.Message) (appai.Completion, error) {
	f.lastMessages = messages
	return appai.Completion{Content: f.replyJSON, InputTokens: 120, OutputTokens: 80}, nil
}

type fakeExprRepo struct {
	graphs   map[string]GraphMeta
	problems map[string]ProblemPremise
	actions  map[string]ActionPremise
	exprs    map[string]StoredExpression
	gens     map[string]StoredGeneration
	genOrder []string
	msgs     map[string][]StoredMessage
	cycles   map[string]bool
	tags     map[string]map[string][]string // userUUID -> exprUUID -> []tag
}

func newFakeExprRepo() *fakeExprRepo {
	return &fakeExprRepo{
		graphs:   map[string]GraphMeta{},
		problems: map[string]ProblemPremise{},
		actions:  map[string]ActionPremise{},
		exprs:    map[string]StoredExpression{},
		gens:     map[string]StoredGeneration{},
		msgs:     map[string][]StoredMessage{},
		cycles:   map[string]bool{},
		tags:     map[string]map[string][]string{},
	}
}

func (r *fakeExprRepo) FindGraphMeta(_ context.Context, graphUUID string) (GraphMeta, error) {
	g, ok := r.graphs[graphUUID]
	if !ok {
		return GraphMeta{}, fault.New(fault.NotFound, "图不存在")
	}
	return g, nil
}

func (r *fakeExprRepo) FindProblemByUUID(_ context.Context, graphUUID, problemUUID string) (ProblemPremise, error) {
	p, ok := r.problems[problemUUID]
	if !ok || p.GraphUUID != graphUUID {
		return ProblemPremise{}, fault.New(fault.NotFound, "所选问题不存在或不属于当前引文图")
	}
	return p, nil
}

func (r *fakeExprRepo) FindActionsByUUIDs(_ context.Context, authorUUID string, uuids []string) ([]ActionPremise, error) {
	var out []ActionPremise
	for _, u := range uuids {
		if a, ok := r.actions[u]; ok && a.AuthorUUID == authorUUID {
			out = append(out, a)
		}
	}
	return out, nil
}

func (r *fakeExprRepo) FindExpressionsByUUIDs(_ context.Context, uuids []string) ([]CitationPremise, error) {
	var out []CitationPremise
	for _, u := range uuids {
		if e, ok := r.exprs[u]; ok {
			gTitle := e.GraphTitle
			if gTitle == "" {
				gTitle = r.graphs[e.GraphUUID].Title
			}
			out = append(out, CitationPremise{UUID: e.UUID, GraphUUID: e.GraphUUID, GraphTitle: gTitle, AuthorUUID: e.AuthorUUID, AuthorName: "他人作者", Title: e.Title, Markdown: e.Markdown})
		}
	}
	return out, nil
}

func (r *fakeExprRepo) HasCitationPath(_ context.Context, fromUUID, toUUID string) (bool, error) {
	return r.cycles[fromUUID+"->"+toUUID], nil
}

func (r *fakeExprRepo) EnsureConversation(_ context.Context, _, _, convUUID string, _ *string) (string, []StoredMessage, error) {
	if convUUID == "" {
		convUUID = id.New()
	}
	return convUUID, r.msgs[convUUID], nil
}

func (r *fakeExprRepo) LoadConversationMessages(_ context.Context, _, _, convUUID string) ([]StoredMessage, error) {
	msgs, ok := r.msgs[convUUID]
	if !ok {
		return nil, fault.New(fault.NotFound, "推理对话不存在")
	}
	return msgs, nil
}

func (r *fakeExprRepo) RecordGeneration(_ context.Context, p RecordGenerationParams) (StoredGeneration, []StoredMessage, error) {
	seq := uint32(len(r.msgs[p.ConversationUUID]))
	now := time.Now()
	u := p.AuthorUUID
	r.msgs[p.ConversationUUID] = append(r.msgs[p.ConversationUUID],
		StoredMessage{UUID: id.New(), SequenceNumber: seq + 1, Speaker: "user", AuthorUUID: &u, Body: p.UserMessage, CreatedAt: now},
		StoredMessage{UUID: id.New(), SequenceNumber: seq + 2, Speaker: "ai", Body: p.AIReply, CreatedAt: now},
	)
	g := StoredGeneration{
		UUID:                 id.New(),
		ConversationUUID:     p.ConversationUUID,
		GraphUUID:            p.GraphUUID,
		ExpressionUUID:       p.ExpressionUUID,
		RequestedByUUID:      p.AuthorUUID,
		RequestKey:           p.RequestKey,
		Status:               "succeeded",
		InputThroughSequence: seq + 1,
		ActionUUIDs:          p.ActionUUIDs,
		Citations:            p.Citations,
		ProblemUUID:          p.ProblemUUID,
		ProblemRuleSatisfied: p.ProblemRuleSatisfied,
		ProblemRuleFeedback:  p.ProblemRuleFeedback,
		GraphPromptFeedback:  p.GraphPromptFeedback,
		Model:                p.Model,
		GeneratedTitle:       p.GeneratedTitle,
		GeneratedMarkdown:    p.GeneratedMarkdown,
	}
	r.gens[g.UUID] = g
	r.genOrder = append(r.genOrder, g.UUID)
	return g, r.msgs[p.ConversationUUID], nil
}

func (r *fakeExprRepo) FindGeneration(_ context.Context, generationUUID string) (StoredGeneration, error) {
	g, ok := r.gens[generationUUID]
	if !ok {
		return StoredGeneration{}, fault.New(fault.NotFound, "生成记录不存在")
	}
	return g, nil
}

func (r *fakeExprRepo) FindLatestDraftGeneration(_ context.Context, conversationUUID string) (*StoredGeneration, error) {
	for i := len(r.genOrder) - 1; i >= 0; i-- {
		g := r.gens[r.genOrder[i]]
		if g.ConversationUUID == conversationUUID && g.Status == "succeeded" && strings.TrimSpace(g.GeneratedMarkdown) != "" && g.ConfirmedAt == nil {
			copyGen := g
			return &copyGen, nil
		}
	}
	return nil, nil
}

func (r *fakeExprRepo) ConfirmCreate(_ context.Context, gen StoredGeneration, authorUUID string) (StoredExpression, error) {
	now := time.Now()
	if stored, ok := r.gens[gen.UUID]; ok {
		stored.ConfirmedAt = &now
		r.gens[gen.UUID] = stored
	}
	e := StoredExpression{
		UUID:             id.New(),
		GraphUUID:        gen.GraphUUID,
		AuthorUUID:       authorUUID,
		Title:            gen.GeneratedTitle,
		Markdown:         gen.GeneratedMarkdown,
		Model:            gen.Model,
		ConversationUUID: gen.ConversationUUID,
		EvidenceCount:    len(gen.ActionUUIDs),
		Version:          1,
		CreatedAt:        now,
		UpdatedAt:        now,
	}
	r.exprs[e.UUID] = e
	return e, nil
}

func (r *fakeExprRepo) ConfirmUpdate(_ context.Context, expressionUUID, authorUUID string, expectedVersion uint32, gen StoredGeneration) (StoredExpression, error) {
	e := r.exprs[expressionUUID]
	if e.Version != expectedVersion {
		return StoredExpression{}, fault.New(fault.Conflict, "版本冲突")
	}
	now := time.Now()
	if stored, ok := r.gens[gen.UUID]; ok {
		stored.ConfirmedAt = &now
		r.gens[gen.UUID] = stored
	}
	e.Title = gen.GeneratedTitle
	e.Markdown = gen.GeneratedMarkdown
	e.Version++
	e.UpdatedAt = now
	r.exprs[expressionUUID] = e
	return e, nil
}

func (r *fakeExprRepo) SoftDelete(_ context.Context, expressionUUID, authorUUID string) error {
	e, ok := r.exprs[expressionUUID]
	if !ok {
		return fault.New(fault.NotFound, "表达不存在")
	}
	if e.AuthorUUID != authorUUID {
		return fault.New(fault.Forbidden, "只能删除自己的表达")
	}
	delete(r.exprs, expressionUUID)
	return nil
}

func (r *fakeExprRepo) FindExpressionByUUID(_ context.Context, expressionUUID string) (StoredExpression, error) {
	e, ok := r.exprs[expressionUUID]
	if !ok {
		return StoredExpression{}, fault.New(fault.NotFound, "表达不存在")
	}
	return e, nil
}

func (r *fakeExprRepo) LoadDetailExtras(_ context.Context, expr StoredExpression) ([]EvidenceActionView, []CitationView, []CitationView, []StoredMessage, error) {
	return nil, nil, nil, r.msgs[expr.ConversationUUID], nil
}
func (r *fakeExprRepo) ListByGraph(_ context.Context, viewerUUID, graphUUID, keyword, tag, tagPrefix string, onlyTagged bool, _ string, _, _ int) ([]StoredExpression, int64, error) {
	var out []StoredExpression
	for _, e := range r.exprs {
		if graphUUID != "" && e.GraphUUID != graphUUID {
			continue
		}
		userTags := r.tags[viewerUUID][e.UUID]
		if tag != "" {
			matched := false
			for _, t := range userTags {
				if t == tag {
					matched = true
					break
				}
			}
			if !matched {
				continue
			}
		} else if tagPrefix != "" {
			matched := false
			tp := strings.ToLower(tagPrefix)
			for _, t := range userTags {
				if strings.Contains(strings.ToLower(t), tp) {
					matched = true
					break
				}
			}
			if !matched {
				continue
			}
		} else if onlyTagged && len(userTags) == 0 {
			continue
		}
		if keyword != "" {
			kw := strings.ToLower(keyword)
			if !strings.Contains(strings.ToLower(e.Title), kw) && !strings.Contains(strings.ToLower(e.Markdown), kw) {
				continue
			}
		}
		out = append(out, e)
	}
	return out, int64(len(out)), nil
}
func (r *fakeExprRepo) ReplaceUserTags(_ context.Context, userUUID, _, expressionUUID string, tags []string) ([]string, error) {
	if r.tags[userUUID] == nil {
		r.tags[userUUID] = map[string][]string{}
	}
	cp := append([]string(nil), tags...)
	if len(cp) == 0 {
		delete(r.tags[userUUID], expressionUUID)
	} else {
		r.tags[userUUID][expressionUUID] = cp
	}
	return cp, nil
}
func (r *fakeExprRepo) LoadUserTagsForExpressions(_ context.Context, userUUID string, exprUUIDs []string) (map[string][]string, error) {
	out := map[string][]string{}
	for _, uid := range exprUUIDs {
		if list := r.tags[userUUID][uid]; len(list) > 0 {
			out[uid] = append([]string(nil), list...)
		}
	}
	return out, nil
}
func (r *fakeExprRepo) ListUserTags(_ context.Context, userUUID, graphUUID string) ([]TagSummaryView, []string, error) {
	counts := map[string]int64{}
	allSeen := map[string]struct{}{}
	var allTags []string
	for exprID, list := range r.tags[userUUID] {
		expr, ok := r.exprs[exprID]
		if !ok {
			continue
		}
		for _, tag := range list {
			if _, dup := allSeen[tag]; !dup {
				allSeen[tag] = struct{}{}
				allTags = append(allTags, tag)
			}
			if graphUUID == "" || expr.GraphUUID == graphUUID {
				counts[tag]++
			}
		}
	}
	items := make([]TagSummaryView, 0, len(counts))
	for tag, cnt := range counts {
		items = append(items, TagSummaryView{Tag: tag, Count: cnt})
	}
	return items, allTags, nil
}
func (r *fakeExprRepo) ListByAuthor(_ context.Context, _, _, _ string, _, _ int) ([]StoredExpression, int64, error) {
	return nil, 0, nil
}
func (r *fakeExprRepo) ListHighlights(_ context.Context, _ string) ([]StoredExpression, error) {
	return nil, nil
}
func (r *fakeExprRepo) ListFollowingExpressions(_ context.Context, _ string, _, _ int) ([]StoredExpression, int64, error) {
	return nil, 0, nil
}
func (r *fakeExprRepo) ListFollowingCitations(_ context.Context, _ string, _, _ int) ([]CitationView, int64, error) {
	return nil, 0, nil
}
func (r *fakeExprRepo) LoadGraphNetwork(_ context.Context, _ string) ([]StoredExpression, []CitationView, error) {
	return nil, nil, nil
}

func TestExpressionGenerateCreateUpdateAndSelfCitation(t *testing.T) {
	repo := newFakeExprRepo()
	ai := &fakeAI{
		model:     "deepseek-flash",
		replyJSON: `{"reply":"已结合你的晨跑实测和既有观点整理新结论。","title":"热身延长 5 分钟可稳定前程心率","markdown":"结合实测数据，将动态热身从 3 分钟延长至 8 分钟后，前两公里心率波动下降明显。"}`,
	}
	svc := New(repo, ai)

	graphID := id.New()
	alice := id.New()
	bob := id.New()
	actID := id.New()
	bobExprID := id.New()
	aliceOwnExprID := id.New()

	repo.graphs[graphID] = GraphMeta{UUID: graphID, Title: "跑步训练期刊", ExpressionPrompt: "必须给出具体配速或心率变量。"}
	repo.actions[actID] = ActionPremise{UUID: actID, AuthorUUID: alice, Title: "周二晨跑 5 公里", Markdown: "热身 8 分钟后前 2 公里心率稳定在 145。"}
	repo.exprs[bobExprID] = StoredExpression{UUID: bobExprID, GraphUUID: graphID, AuthorUUID: bob, Title: "前程压配速比热身更关键", Markdown: "直接慢跑起速即可。"}
	repo.exprs[aliceOwnExprID] = StoredExpression{UUID: aliceOwnExprID, GraphUUID: graphID, AuthorUUID: alice, Title: "我自己的旧表达", Markdown: "旧内容"}

	// 允许引用自己的既有观点，但立场强制固定为 adopt 且理由固定为 SelfCitationFixedOpinion
	selfGen, err := svc.Generate(context.Background(), alice, GenerateInput{
		GraphUUID: graphID,
		Citations: []CitationInput{{
			SourceExpressionUUID: aliceOwnExprID,
			Stance:               "reject",
			Opinion:              "前端试图自定义自引理由",
		}},
		Message: "延续我之前的旧观点继续补充",
	})
	if err != nil {
		t.Fatalf("expected self-citation to succeed, got %v", err)
	}
	if len(selfGen.Citations) != 1 || selfGen.Citations[0].Stance != "adopt" || selfGen.Citations[0].Opinion != constants.SelfCitationFixedOpinion {
		t.Fatalf("expected self-citation to lock stance=adopt and fixed opinion, got %+v", selfGen.Citations)
	}
	if !strings.Contains(ai.lastMessages[0].Content, "引用自己的既有观点") {
		t.Fatalf("expected AI prompt to mark self-citation clearly")
	}

	// 引用他人观点时，允许前端仅传 sourceExpressionUuid 进入 AI 对话；若 AI 尚未补全态度和理由，发布阶段必须拦截
	unfilledGen, err := svc.Generate(context.Background(), alice, GenerateInput{
		GraphUUID: graphID,
		Citations: []CitationInput{{
			SourceExpressionUUID: bobExprID,
		}},
		Message: "先聊聊我的初步想法，还没说明对他的看法",
	})
	if err != nil {
		t.Fatalf("generate with unfilled citation should succeed so AI can guide user, got %v", err)
	}
	if len(unfilledGen.Citations) != 1 || unfilledGen.Citations[0].Opinion != "" {
		t.Fatalf("expected citation opinion to remain empty when AI did not fill it, got %+v", unfilledGen.Citations)
	}
	if _, err := svc.Create(context.Background(), alice, CreateInput{GenerationUUID: unfilledGen.GenerationUUID}); err == nil {
		t.Fatalf("expected Create to reject unfilled citation opinion")
	} else {
		var fe *fault.Error
		if !errors.As(err, &fe) || fe.Code != fault.Conflict {
			t.Fatalf("expected conflict fault for unfilled citation opinion, got %v", err)
		}
	}

	// AI 依据对话通过短代号 C1 回填他人引用态度与理由 + 图提示词贴合说明后，允许正式发布
	ai.replyJSON = `{"reply":"已按你的反驳意见回填引用态度，并整理好观点。","title":"热身延长 5 分钟可稳定前程心率","markdown":"结合实测数据，将动态热身从 3 分钟延长至 8 分钟后，前两公里心率波动下降明显。","citations":[{"ref":"C1","stance":"doubt","opinion":"单纯慢跑起速心率仍会陡升，热身时长才是关键变量"}],"graphPromptFeedback":"正文中给出了 3 分钟与 8 分钟热身时长及 145 心率定量变量，符合本图提示词要求。"}`
	gen, err := svc.Generate(context.Background(), alice, GenerateInput{
		GraphUUID:   graphID,
		ActionUUIDs: []string{actID},
		Citations:   []CitationInput{{SourceExpressionUUID: bobExprID}},
		Message:     "帮我反驳单纯压配速的说法，强调热身时长变量",
	})
	if err != nil {
		t.Fatalf("generate failed: %v", err)
	}
	if len(gen.Citations) != 1 || gen.Citations[0].Stance != "doubt" || !strings.Contains(gen.Citations[0].Opinion, "热身时长") {
		t.Fatalf("expected AI to auto-fill citation stance and opinion, got %+v", gen.Citations)
	}
	if !strings.Contains(gen.GraphPromptFeedback, "心率定量变量") {
		t.Fatalf("expected graphPromptFeedback to be populated, got %q", gen.GraphPromptFeedback)
	}
	if !strings.Contains(ai.lastMessages[0].Content, "必须给出具体配速或心率变量") ||
		!strings.Contains(ai.lastMessages[0].Content, "周二晨跑 5 公里") ||
		!strings.Contains(ai.lastMessages[0].Content, "前程压配速比热身更关键") {
		t.Fatalf("expected system prompt to include all 3 premises")
	}
	created, err := svc.Create(context.Background(), alice, CreateInput{GenerationUUID: gen.GenerationUUID})
	if err != nil || created.Version != 1 || created.Title != "热身延长 5 分钟可稳定前程心率" {
		t.Fatalf("create failed: %+v, %v", created, err)
	}

	// 仍禁止引用当前正在修改的观点自身
	if _, err := svc.Generate(context.Background(), alice, GenerateInput{
		GraphUUID:      graphID,
		ExpressionUUID: created.UUID,
		Citations:      []CitationInput{{SourceExpressionUUID: created.UUID, Stance: "adopt"}},
		Message:        "试图引用自身",
	}); err == nil {
		t.Fatalf("expected citing current expression itself to be rejected")
	} else {
		var fe *fault.Error
		if !errors.As(err, &fe) || fe.Code != fault.Invalid {
			t.Fatalf("expected invalid fault, got %v", err)
		}
	}

	// 继续对话修改
	ai.replyJSON = `{"reply":"已按要求补充结论边界。","title":"热身延长 5 分钟可稳定前程心率（修正版）","markdown":"在低温天气下，8 分钟动态热身对稳定前两公里心率尤为明显。"}`
	gen2, err := svc.Generate(context.Background(), alice, GenerateInput{
		GraphUUID:        graphID,
		ExpressionUUID:   created.UUID,
		ConversationUUID: gen.ConversationUUID,
		ActionUUIDs:      []string{actID},
		Citations:        []CitationInput{{SourceExpressionUUID: bobExprID, Stance: "doubt", Opinion: "补充温度变量"}},
		Message:          "加上低温天气这个前提边界",
	})
	if err != nil {
		t.Fatalf("follow-up generate failed: %v", err)
	}
	updated, err := svc.Update(context.Background(), alice, UpdateInput{
		ExpressionUUID: created.UUID,
		GenerationUUID: gen2.GenerationUUID,
		Version:        1,
	})
	if err != nil || updated.Version != 2 || !strings.Contains(updated.Title, "修正版") {
		t.Fatalf("update failed: %+v, %v", updated, err)
	}
}

func TestExpressionProblemRuleGate(t *testing.T) {
	repo := newFakeExprRepo()
	ai := &fakeAI{
		model:     "deepseek-flash",
		replyJSON: `{"reply":"当前缺少对照组数据，暂未满足规则。","title":"初步草稿","markdown":"目前只有单次尝试结果。","problemRuleSatisfied":false,"problemRuleFeedback":"缺少对照组数据，暂不满足问题规则。"}`,
	}
	svc := New(repo, ai)

	graphID := id.New()
	alice := id.New()
	problemID := id.New()
	repo.graphs[graphID] = GraphMeta{UUID: graphID, Title: "煮面实验"}
	repo.problems[problemID] = ProblemPremise{
		UUID:      problemID,
		GraphUUID: graphID,
		Title:     "如何让汤底稳定出沙",
		RuleText:  "必须提供至少两组对照火候实测数据。",
	}

	// 未满足问题规则时，允许返回草稿和反馈，但服务端拦截发布
	gen1, err := svc.Generate(context.Background(), alice, GenerateInput{
		GraphUUID:   graphID,
		ProblemUUID: problemID,
		Message:     "先写一版单次尝试的记录",
	})
	if err != nil {
		t.Fatalf("generate with problem failed: %v", err)
	}
	if gen1.ProblemUUID != problemID || gen1.ProblemRuleSatisfied {
		t.Fatalf("expected problemRuleSatisfied=false, got %+v", gen1)
	}
	if !strings.Contains(ai.lastMessages[0].Content, "如何让汤底稳定出沙") || !strings.Contains(ai.lastMessages[0].Content, "至少两组对照火候") {
		t.Fatalf("expected system prompt to include selected problem title and rule")
	}
	if _, err := svc.Create(context.Background(), alice, CreateInput{GenerationUUID: gen1.GenerationUUID}); err == nil {
		t.Fatalf("expected Create to reject generation that fails problem rule")
	} else {
		var fe *fault.Error
		if !errors.As(err, &fe) || fe.Code != fault.Conflict {
			t.Fatalf("expected conflict fault, got %v", err)
		}
	}

	// 补充对话满足问题规则后，允许正式发布
	ai.replyJSON = `{"reply":"已补齐两组对照，满足问题规则。","title":"中小火 12 分钟对照组出沙更稳定","markdown":"对比大火 5 分钟与中小火 12 分钟两组实测，后者稳定出沙。","problemRuleSatisfied":true,"problemRuleFeedback":"已包含两组火候对照数据，满足问题规则。"}`
	gen2, err := svc.Generate(context.Background(), alice, GenerateInput{
		GraphUUID:        graphID,
		ConversationUUID: gen1.ConversationUUID,
		ProblemUUID:      problemID,
		Message:          "补充大火 5 分钟与中小火 12 分钟两组对照数据",
	})
	if err != nil || !gen2.ProblemRuleSatisfied {
		t.Fatalf("expected second generate to satisfy rule, got %+v, err=%v", gen2, err)
	}
	if _, err := svc.Create(context.Background(), alice, CreateInput{GenerationUUID: gen2.GenerationUUID}); err != nil {
		t.Fatalf("expected Create to succeed once problem rule is satisfied, got %v", err)
	}
}

func TestExpressionTitleAndMarkdownLimits(t *testing.T) {
	parsed, err := parseAIOutput(`{"reply":"ok","title":"`+strings.Repeat("标", 80)+`","markdown":"`+strings.Repeat("文", 9000)+`"}`, nil, false, false, false)
	if err != nil {
		t.Fatalf("parseAIOutput failed: %v", err)
	}
	if len([]rune(parsed.Title)) != 64 {
		t.Fatalf("expected title trimmed to 64 runes, got %d", len([]rune(parsed.Title)))
	}
	if len([]rune(parsed.Markdown)) != 8192 {
		t.Fatalf("expected markdown trimmed to 8192 runes, got %d", len([]rune(parsed.Markdown)))
	}

	// 验证裸换行容错与去除正文首行重复标题
	rawWithNewline := "{\n\"reply\":\"第一行\n第二行\",\n\"title\":\"午休提效\",\n\"markdown\":\"# 午休提效\n\n午休 30 分钟更稳。\"\n}"
	parsed2, err := parseAIOutput(rawWithNewline, nil, false, false, false)
	if err != nil {
		t.Fatalf("parseAIOutput with raw newline failed: %v", err)
	}
	if parsed2.Markdown != "午休 30 分钟更稳。" {
		t.Fatalf("expected duplicate leading # title stripped, got %q", parsed2.Markdown)
	}
}

func TestExpressionEvidenceAndCitationCountLimits(t *testing.T) {
	repo := newFakeExprRepo()
	ai := &fakeAI{
		model:     "deepseek-flash",
		replyJSON: `{"reply":"ok","title":"","markdown":""}`,
	}
	svc := New(repo, ai)

	graphID := id.New()
	alice := id.New()
	bob := id.New()
	repo.graphs[graphID] = GraphMeta{UUID: graphID, Title: "上限校验图"}

	actionIDs := make([]string, 0, constants.ExpressionMaxEvidenceActions+1)
	for i := 0; i < constants.ExpressionMaxEvidenceActions+1; i++ {
		uid := id.New()
		repo.actions[uid] = ActionPremise{UUID: uid, AuthorUUID: alice, Title: "行动", Markdown: "记录"}
		actionIDs = append(actionIDs, uid)
	}
	if _, err := svc.Generate(context.Background(), alice, GenerateInput{
		GraphUUID:   graphID,
		ActionUUIDs: actionIDs,
		Message:     "测试超出行动数量上限",
	}); err == nil {
		t.Fatalf("expected more than %d evidence actions to be rejected", constants.ExpressionMaxEvidenceActions)
	} else {
		var fe *fault.Error
		if !errors.As(err, &fe) || fe.Code != fault.Invalid {
			t.Fatalf("expected invalid fault for too many actions, got %v", err)
		}
	}

	cites := make([]CitationInput, 0, constants.ExpressionMaxCitations+1)
	for i := 0; i < constants.ExpressionMaxCitations+1; i++ {
		uid := id.New()
		repo.exprs[uid] = StoredExpression{UUID: uid, GraphUUID: graphID, AuthorUUID: bob, Title: "观点", Markdown: "正文"}
		cites = append(cites, CitationInput{SourceExpressionUUID: uid})
	}
	if _, err := svc.Generate(context.Background(), alice, GenerateInput{
		GraphUUID: graphID,
		Citations: cites,
		Message:   "测试超出引用数量上限",
	}); err == nil {
		t.Fatalf("expected more than %d citations to be rejected", constants.ExpressionMaxCitations)
	} else {
		var fe *fault.Error
		if !errors.As(err, &fe) || fe.Code != fault.Invalid {
			t.Fatalf("expected invalid fault for too many citations, got %v", err)
		}
	}

	// 恰好 10 条行动 + 10 条引用允许通过
	if _, err := svc.Generate(context.Background(), alice, GenerateInput{
		GraphUUID:   graphID,
		ActionUUIDs: actionIDs[:constants.ExpressionMaxEvidenceActions],
		Citations:   cites[:constants.ExpressionMaxCitations],
		Message:     "恰好达到上限",
	}); err != nil {
		t.Fatalf("expected exact limit (%d) to succeed, got %v", constants.ExpressionMaxEvidenceActions, err)
	}
}

func TestExpressionPrivateUserTagsLifecycleAndIsolation(t *testing.T) {
	repo := newFakeExprRepo()
	svc := New(repo, nil)

	graphID := id.New()
	alice := id.New()
	bob := id.New()
	exprID := id.New()
	exprOtherID := id.New()

	repo.graphs[graphID] = GraphMeta{UUID: graphID, Title: "番茄面复盘"}
	repo.exprs[exprID] = StoredExpression{UUID: exprID, GraphUUID: graphID, AuthorUUID: bob, Title: "中小火出沙更稳", Markdown: "正文"}
	repo.exprs[exprOtherID] = StoredExpression{UUID: exprOtherID, GraphUUID: graphID, AuthorUUID: bob, Title: "大火快炒省时间", Markdown: "正文"}

	// 设置私有标签：自动去掉前导 #、去重、保留原序
	saved, err := svc.SetTags(context.Background(), alice, SetTagsInput{
		ExpressionUUID: exprID,
		Tags:           []string{" #火候 ", "待反驳", "火候", ""},
	})
	if err != nil {
		t.Fatalf("SetTags failed: %v", err)
	}
	if len(saved.Tags) != 2 || saved.Tags[0] != "火候" || saved.Tags[1] != "待反驳" {
		t.Fatalf("expected normalized tags [火候 待反驳], got %+v", saved.Tags)
	}

	// 超出 5 个标签或单个超 16 字应拒绝
	if _, err := svc.SetTags(context.Background(), alice, SetTagsInput{
		ExpressionUUID: exprID,
		Tags:           []string{"1", "2", "3", "4", "5", "6"},
	}); err == nil {
		t.Fatalf("expected >5 tags to be rejected")
	}
	if _, err := svc.SetTags(context.Background(), alice, SetTagsInput{
		ExpressionUUID: exprID,
		Tags:           []string{strings.Repeat("标", 17)},
	}); err == nil {
		t.Fatalf("expected >16 rune tag to be rejected")
	}

	// 私有隔离：alice 详情与列表可见 myTags，bob 与匿名用户不可见
	aliceDetail, err := svc.GetInfo(context.Background(), alice, exprID)
	if err != nil || len(aliceDetail.MyTags) != 2 {
		t.Fatalf("expected alice to see 2 myTags, got %+v err=%v", aliceDetail.MyTags, err)
	}
	bobDetail, err := svc.GetInfo(context.Background(), bob, exprID)
	if err != nil || len(bobDetail.MyTags) != 0 {
		t.Fatalf("expected bob not to see alice's private tags, got %+v err=%v", bobDetail.MyTags, err)
	}
	anonDetail, err := svc.GetInfo(context.Background(), "", exprID)
	if err != nil || len(anonDetail.MyTags) != 0 {
		t.Fatalf("expected anonymous viewer not to see private tags, got %+v err=%v", anonDetail.MyTags, err)
	}

	// 按标签精确筛选、按 #tagPrefix 模糊匹配、以及跨图检索（graphUUID 为空）
	byTag, err := svc.ListByGraph(context.Background(), alice, graphID, "", "待反驳", "", false, "citations", 1, 20)
	if err != nil || len(byTag.Items) != 1 || byTag.Items[0].UUID != exprID || len(byTag.Items[0].MyTags) != 2 {
		t.Fatalf("expected exact tag filter to match exprID, got %+v err=%v", byTag, err)
	}
	byPrefix, err := svc.ListByGraph(context.Background(), alice, "", "", "", "#反驳", false, "citations", 1, 20)
	if err != nil || len(byPrefix.Items) != 1 || byPrefix.Items[0].UUID != exprID {
		t.Fatalf("expected cross-graph tagPrefix search to match private tag, got %+v err=%v", byPrefix, err)
	}
	// 普通关键词不混搜私有标签，避免正文与标签互相干扰
	byPlainKeyword, err := svc.ListByGraph(context.Background(), alice, graphID, "反驳", "", "", false, "citations", 1, 20)
	if err != nil || len(byPlainKeyword.Items) != 0 {
		t.Fatalf("expected plain keyword not to match private tags, got %+v err=%v", byPlainKeyword, err)
	}
	// 匿名请求按标签筛选应返回未登录错误
	if _, err := svc.ListByGraph(context.Background(), "", graphID, "", "待反驳", "", false, "citations", 1, 20); err == nil {
		t.Fatalf("expected unauthenticated tag filter to fail")
	}

	// 标签列表汇总
	tagList, err := svc.ListUserTags(context.Background(), alice, graphID)
	if err != nil || len(tagList.Items) != 2 || len(tagList.AllTags) != 2 {
		t.Fatalf("expected 2 graph tags and 2 global tags, got %+v err=%v", tagList, err)
	}
}

func TestExpressionDraftCarryForwardAndReadinessContext(t *testing.T) {
	repo := newFakeExprRepo()
	ai := &fakeAI{
		model:     "deepseek-flash",
		replyJSON: `{"reply":"已整理出一版观点，另外 [C1] 还没听到你的态度。","title":"小明晚上大概率会早睡","markdown":"结合早上 7 点吃早饭与下午在图书馆学习，小明晚上大概率早睡。"}`,
	}
	svc := New(repo, ai)

	graphID := id.New()
	alice := id.New()
	bob := id.New()
	bobExprID := id.New()
	repo.graphs[graphID] = GraphMeta{UUID: graphID, Title: "小明日常逻辑", Description: "用简单日常推断练习推理链"}
	repo.exprs[bobExprID] = StoredExpression{UUID: bobExprID, GraphUUID: graphID, AuthorUUID: bob, Title: "小明晚上一定去夜跑", Markdown: "我觉得小明晚上会夜跑。"}

	// 第 1 轮生成草稿，但 C1 仍未表态，此时不能发布
	gen1, err := svc.Generate(context.Background(), alice, GenerateInput{
		GraphUUID: graphID,
		Citations: []CitationInput{{SourceExpressionUUID: bobExprID}},
		Message:   "先帮我生成一版草稿",
	})
	if err != nil {
		t.Fatalf("turn 1 failed: %v", err)
	}
	if !strings.Contains(ai.lastMessages[0].Content, "用简单日常推断练习推理链") || !strings.Contains(ai.lastMessages[0].Content, "尚缺 1 条未表态：[C1]") {
		t.Fatalf("expected prompt to include graph description and live missing citation status")
	}
	if _, err := svc.Create(context.Background(), alice, CreateInput{GenerationUUID: gen1.GenerationUUID}); err == nil {
		t.Fatalf("expected Create to fail while C1 is unfilled")
	}

	// 第 2 轮仅补全 C1 态度，不重写草稿；后端应把第 1 轮草稿送进上下文并自动沿用，补全后立刻可发布
	ai.replyJSON = `{"reply":"收到，已按你的看法把 [C1] 标记为反对，当前草稿已可发布。","title":"","markdown":"","citations":[{"ref":"C1","stance":"reject","opinion":"小明下午在图书馆待太久累了，晚上不会夜跑"}]}`
	gen2, err := svc.Generate(context.Background(), alice, GenerateInput{
		GraphUUID:        graphID,
		ConversationUUID: gen1.ConversationUUID,
		Citations:        gen1.Citations,
		Message:          "对 C1 我反对，因为小明下午在图书馆待太久累了，晚上不会夜跑",
	})
	if err != nil {
		t.Fatalf("turn 2 failed: %v", err)
	}
	if !strings.Contains(ai.lastMessages[0].Content, "小明晚上大概率会早睡") {
		t.Fatalf("expected turn 2 system prompt to include turn 1 draft")
	}
	if gen2.Title != "小明晚上大概率会早睡" || !strings.Contains(gen2.Markdown, "大概率早睡") {
		t.Fatalf("expected turn 2 to carry forward existing draft, got title=%q markdown=%q", gen2.Title, gen2.Markdown)
	}
	if len(gen2.Citations) != 1 || gen2.Citations[0].Stance != "reject" {
		t.Fatalf("expected C1 to be filled as reject, got %+v", gen2.Citations)
	}
	if _, err := svc.Create(context.Background(), alice, CreateInput{GenerationUUID: gen2.GenerationUUID}); err != nil {
		t.Fatalf("expected Create to succeed immediately after turn 2 carried forward draft and filled C1, got %v", err)
	}
}

func TestExpressionDiscussionTurnAllowsEmptyDraft(t *testing.T) {
	repo := newFakeExprRepo()
	ai := &fakeAI{
		model:     "deepseek-flash",
		replyJSON: `{"reply":"你先说说最想对比哪两个变量？准备好了再告诉我帮你生成观点。","title":"","markdown":"","problemRuleSatisfied":true}`,
	}
	svc := New(repo, ai)

	graphID := id.New()
	alice := id.New()
	problemID := id.New()
	repo.graphs[graphID] = GraphMeta{UUID: graphID, Title: "煮面实验"}
	repo.problems[problemID] = ProblemPremise{
		UUID:      problemID,
		GraphUUID: graphID,
		Title:     "如何让汤底稳定出沙",
		RuleText:  "需要给出具体实测变量。",
	}

	// 纯讨论轮次不生成正文时，对话应正常成功且保留对话记录，但不可发布且问题规则不标记为通过
	gen, err := svc.Generate(context.Background(), alice, GenerateInput{
		GraphUUID:   graphID,
		ProblemUUID: problemID,
		Message:     "先帮我理一下思路，还不急着写观点",
	})
	if err != nil {
		t.Fatalf("discussion-only generate should succeed, got %v", err)
	}
	if gen.Markdown != "" || gen.Title != "" {
		t.Fatalf("expected empty draft on discussion-only turn, got title=%q markdown=%q", gen.Title, gen.Markdown)
	}
	if gen.ProblemRuleSatisfied {
		t.Fatalf("expected problemRuleSatisfied=false when draft markdown is empty")
	}
	if !strings.Contains(ai.lastMessages[0].Content, "只有作者明确提出生成") {
		t.Fatalf("expected system prompt to instruct AI not to generate draft unsolicited")
	}
	if _, err := svc.Create(context.Background(), alice, CreateInput{GenerationUUID: gen.GenerationUUID}); err == nil {
		t.Fatalf("expected Create to reject discussion-only generation without markdown")
	}
}

func TestResolveDraftFiltersDeletedAndRestoresLiveState(t *testing.T) {
	repo := newFakeExprRepo()
	ai := &fakeAI{
		model:     "deepseek-flash",
		replyJSON: `{"reply":"已按要求生成草稿。","title":"实测观点","markdown":"实测结论正文。","problemRuleSatisfied":true,"problemRuleFeedback":"具备实测变量。"}`,
	}
	svc := New(repo, ai)

	graphID := id.New()
	alice := id.New()
	bob := id.New()
	probID := id.New()
	actKeep := id.New()
	actDeleted := id.New()
	citeKeep := id.New()
	citeDeleted := id.New()

	repo.graphs[graphID] = GraphMeta{UUID: graphID, Title: "番茄面复盘"}
	repo.problems[probID] = ProblemPremise{UUID: probID, GraphUUID: graphID, Kind: "discuss", Title: "提香技巧", RuleText: "写清用量"}
	repo.actions[actKeep] = ActionPremise{UUID: actKeep, AuthorUUID: alice, Title: "周二实测", Markdown: "放了半勺番茄膏", CreatedAt: time.Now()}
	repo.exprs[citeKeep] = StoredExpression{UUID: citeKeep, GraphUUID: graphID, AuthorUUID: bob, Title: "他人观点", Markdown: "先炒蛋"}

	gen, err := svc.Generate(context.Background(), alice, GenerateInput{
		GraphUUID:   graphID,
		ProblemUUID: probID,
		ActionUUIDs: []string{actKeep},
		Message:     "帮我生成观点",
	})
	if err != nil {
		t.Fatalf("generate failed: %v", err)
	}

	resolved, err := svc.ResolveDraft(context.Background(), alice, DraftResolveInput{
		GraphUUID:        graphID,
		ConversationUUID: gen.ConversationUUID,
		GenerationUUID:   gen.GenerationUUID,
		ProblemUUID:      probID,
		ActionUUIDs:      []string{actKeep, actDeleted},
		CitationUUIDs:    []string{citeKeep, citeDeleted},
	})
	if err != nil {
		t.Fatalf("ResolveDraft failed: %v", err)
	}
	if resolved.ConversationUUID != gen.ConversationUUID || len(resolved.Messages) != 2 {
		t.Fatalf("expected conversation and 2 messages restored, got %+v", resolved)
	}
	if resolved.Generation == nil || resolved.Generation.UUID != gen.GenerationUUID || resolved.Generation.Title != "实测观点" {
		t.Fatalf("expected generation restored, got %+v", resolved.Generation)
	}
	if resolved.Problem == nil || resolved.Problem.Kind != "discuss" || resolved.Problem.Title != "提香技巧" {
		t.Fatalf("expected live problem restored, got %+v", resolved.Problem)
	}
	if len(resolved.Actions) != 1 || resolved.Actions[0].UUID != actKeep {
		t.Fatalf("expected deleted action filtered out, got %+v", resolved.Actions)
	}
	if len(resolved.Citations) != 1 || resolved.Citations[0].UUID != citeKeep {
		t.Fatalf("expected deleted citation filtered out, got %+v", resolved.Citations)
	}
}

func TestCrossGraphCitationGenerateAndGlobalCycleCheck(t *testing.T) {
	repo := newFakeExprRepo()
	ai := &fakeAI{
		model:     "deepseek-flash",
		replyJSON: `{"reply":"已参考跨图观点整理结论。","title":"跨图借鉴结论","markdown":"结合咖啡萃取思路优化汤底浓稠度。","citations":[{"ref":"C1","stance":"adopt","opinion":"跨图的控温原理同样适用于番茄汤底"}]}`,
	}
	svc := New(repo, ai)

	graphA := id.New()
	graphB := id.New()
	alice := id.New()
	bob := id.New()
	extExprID := id.New()
	existingID := id.New()

	repo.graphs[graphA] = GraphMeta{UUID: graphA, Title: "番茄面复盘"}
	repo.graphs[graphB] = GraphMeta{UUID: graphB, Title: "手冲咖啡实验"}
	repo.exprs[extExprID] = StoredExpression{
		UUID:       extExprID,
		GraphUUID:  graphB,
		GraphTitle: "手冲咖啡实验",
		AuthorUUID: bob,
		Title:      "分段控温提升萃取甜感",
		Markdown:   "前段高温后段降温可避免过度焦苦。",
	}
	repo.exprs[existingID] = StoredExpression{
		UUID:       existingID,
		GraphUUID:  graphA,
		GraphTitle: "番茄面复盘",
		AuthorUUID: alice,
		Title:      "旧观点",
		Markdown:   "旧正文",
		Version:    1,
	}

	gen, err := svc.Generate(context.Background(), alice, GenerateInput{
		GraphUUID: graphA,
		Citations: []CitationInput{{SourceExpressionUUID: extExprID}},
		Message:   "帮我结合控温观点生成一版结论",
	})
	if err != nil {
		t.Fatalf("cross-graph generate should succeed, got %v", err)
	}
	if !strings.Contains(ai.lastMessages[0].Content, "跨图来源：《手冲咖啡实验》") {
		t.Fatalf("expected prompt to annotate cross-graph source title, got %s", ai.lastMessages[0].Content)
	}
	if _, err := svc.Create(context.Background(), alice, CreateInput{GenerationUUID: gen.GenerationUUID}); err != nil {
		t.Fatalf("cross-graph create should succeed without requiring in-graph citation, got %v", err)
	}

	// 全局判环：若外部观点已反向引用 existingID，则修改 existingID 时不得再引用 extExprID
	repo.cycles[existingID+"->"+extExprID] = true
	if _, err := svc.Generate(context.Background(), alice, GenerateInput{
		GraphUUID:      graphA,
		ExpressionUUID: existingID,
		Citations:      []CitationInput{{SourceExpressionUUID: extExprID}},
		Message:        "尝试形成跨图闭环",
	}); err == nil {
		t.Fatalf("expected global cycle check to reject cross-graph citation loop")
	}
}
