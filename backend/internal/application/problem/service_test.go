package problem

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/application/submission"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
)

type memoryProblemStore struct {
	graphID   string
	problems  map[string]*ProblemView
	answers   map[string]*AnswerView
	order     []string
	nodes     map[string]CandidateNode
	citations map[string][]CitationSummary
	receipts  map[string]submission.Receipt
}

func newMemoryProblemStore(graphID string) *memoryProblemStore {
	return &memoryProblemStore{
		graphID:   graphID,
		problems:  map[string]*ProblemView{},
		answers:   map[string]*AnswerView{},
		nodes:     map[string]CandidateNode{},
		citations: map[string][]CitationSummary{},
		receipts:  map[string]submission.Receipt{},
	}
}

func (m *memoryProblemStore) Within(_ context.Context, _ identity.Actor, run func(Transaction) error) error {
	return run(&memoryProblemTx{store: m})
}

func (m *memoryProblemStore) ListProblems(_ context.Context, graphID string, page, size int) (ProblemPage, error) {
	if graphID != m.graphID {
		return ProblemPage{}, fault.New(fault.NotFound, "行动图不存在")
	}
	var items []ProblemView
	for _, p := range m.problems {
		if p.GraphUUID == graphID {
			items = append(items, m.hydrateView(p))
		}
	}
	return ProblemPage{Items: items, Total: int64(len(items)), Page: page, PageSize: size}, nil
}

func (m *memoryProblemStore) ListFeed(_ context.Context, keyword, sort string, page, size int) (ProblemPage, error) {
	var items []ProblemView
	for _, p := range m.problems {
		if keyword != "" && !strings.Contains(p.Title+p.RuleText, keyword) {
			continue
		}
		items = append(items, m.hydrateView(p))
	}
	return ProblemPage{Items: items, Total: int64(len(items)), Page: page, PageSize: size}, nil
}

func (m *memoryProblemStore) ListFollowed(context.Context, string, int, int) (FollowedProblemPage, error) {
	return FollowedProblemPage{}, nil
}

func (m *memoryProblemStore) GetProblem(_ context.Context, problemID string) (ProblemView, error) {
	p, ok := m.problems[problemID]
	if !ok {
		return ProblemView{}, fault.New(fault.NotFound, "问题不存在")
	}
	return m.hydrateView(p), nil
}

func (m *memoryProblemStore) ListAnswers(_ context.Context, problemID, viewerID string, page, size int) (AnswerPage, error) {
	if _, ok := m.problems[problemID]; !ok {
		return AnswerPage{}, fault.New(fault.NotFound, "问题不存在")
	}
	var items []AnswerView
	var rejected *AnswerView
	for i := len(m.order) - 1; i >= 0; i-- {
		ans := m.answers[m.order[i]]
		if ans.ProblemUUID != problemID {
			continue
		}
		if ans.ReviewStatus == ReviewStatusAccepted {
			copyAns := *ans
			copyAns.IsCurrentBest = m.problems[problemID].BestAnswerUUID == ans.UUID
			items = append(items, copyAns)
		} else if rejected == nil && viewerID != "" && ans.AuthorUUID == viewerID {
			copyRejected := *ans
			rejected = &copyRejected
		}
	}
	return AnswerPage{Items: items, Total: int64(len(items)), Page: page, PageSize: size, MyRejected: rejected}, nil
}

func (m *memoryProblemStore) hydrateView(p *ProblemView) ProblemView {
	out := *p
	if out.BestAnswerUUID != "" {
		if best, ok := m.answers[out.BestAnswerUUID]; ok {
			copyBest := *best
			copyBest.IsCurrentBest = true
			out.BestAnswer = &copyBest
		}
	}
	if out.AnswerCount > 0 {
		switch out.CitationRule {
		case CitationRuleCiteBest:
			out.RequiredCitationNodeUUID = out.BestNodeUUID
		case CitationRuleCiteLatest:
			for i := len(m.order) - 1; i >= 0; i-- {
				ans := m.answers[m.order[i]]
				if ans.ProblemUUID == out.UUID && ans.ReviewStatus == ReviewStatusAccepted {
					out.RequiredCitationNodeUUID = ans.NodeUUID
					break
				}
			}
		}
	}
	return out
}

type memoryProblemTx struct{ store *memoryProblemStore }

func (t *memoryProblemTx) Receipt(command, key string) (*submission.Receipt, error) {
	r, ok := t.store.receipts[command+":"+key]
	if !ok {
		return nil, nil
	}
	return &r, nil
}
func (t *memoryProblemTx) Record(command, key string, receipt submission.Receipt, _ time.Time) error {
	t.store.receipts[command+":"+key] = receipt
	return nil
}
func (t *memoryProblemTx) CheckGraphExists(graphID string) error {
	if graphID != t.store.graphID {
		return fault.New(fault.NotFound, "行动图不存在")
	}
	return nil
}
func (t *memoryProblemTx) CreateProblem(r CreateRecord) error {
	t.store.problems[r.ID] = &ProblemView{
		UUID:           r.ID,
		GraphUUID:      r.GraphID,
		AuthorUUID:     r.ActorID,
		Title:          r.Title,
		CitationRule:   r.CitationRule,
		RuleText:       r.RuleText,
		Version:        1,
		LastActivityAt: r.Now,
		CreatedAt:      r.Now,
		UpdatedAt:      r.Now,
	}
	return nil
}
func (t *memoryProblemTx) UpdateProblem(r UpdateRecord) error {
	p, ok := t.store.problems[r.ProblemID]
	if !ok {
		return fault.New(fault.NotFound, "问题不存在")
	}
	if p.AuthorUUID != r.ActorID {
		return fault.New(fault.Forbidden, "只有问题发起人才能修改问题规则")
	}
	if p.Version != r.ExpectedVersion {
		return fault.New(fault.Conflict, "问题内容已变化，请刷新后重试")
	}
	p.Title = r.Title
	p.CitationRule = r.CitationRule
	p.RuleText = r.RuleText
	p.Version++
	p.UpdatedAt = r.Now
	return nil
}
func (t *memoryProblemTx) ProblemView(problemID string) (ProblemView, error) {
	return t.store.GetProblem(context.Background(), problemID)
}
func (t *memoryProblemTx) LoadSubmissionCandidate(actorID, problemID, nodeID string) (SubmissionCandidate, error) {
	prob, err := t.store.GetProblem(context.Background(), problemID)
	if err != nil {
		return SubmissionCandidate{}, err
	}
	node, ok := t.store.nodes[nodeID]
	if !ok {
		return SubmissionCandidate{}, fault.New(fault.NotFound, "行动节点不存在")
	}
	if node.AuthorID != actorID {
		return SubmissionCandidate{}, fault.New(fault.Forbidden, "只能提交自己的节点参与问题回应")
	}
	if strings.TrimSpace(node.ExpressionMarkdown) == "" {
		return SubmissionCandidate{}, fault.New(fault.Invalid, "请先为该节点生成非空表达")
	}
	for _, ans := range t.store.answers {
		if ans.ProblemUUID == problemID && ans.NodeUUID == nodeID && ans.ReviewStatus == ReviewStatusAccepted {
			return SubmissionCandidate{}, fault.New(fault.Conflict, "该节点已作为有效回答提交过此问题")
		}
	}
	var bestNode *CandidateNode
	bestCode := ""
	if prob.BestNodeUUID != "" {
		bn := t.store.nodes[prob.BestNodeUUID]
		bestNode = &bn
		bestCode = bn.NodeCode
	}
	latestID, latestCode := "", ""
	for i := len(t.store.order) - 1; i >= 0; i-- {
		ans := t.store.answers[t.store.order[i]]
		if ans.ProblemUUID == problemID && ans.ReviewStatus == ReviewStatusAccepted {
			latestID = ans.NodeUUID
			latestCode = t.store.nodes[ans.NodeUUID].NodeCode
			break
		}
	}
	return SubmissionCandidate{
		Problem:        prob,
		BestNodeCode:   bestCode,
		BestNode:       bestNode,
		LatestNodeID:   latestID,
		LatestNodeCode: latestCode,
		Candidate:      node,
		Citations:      t.store.citations[nodeID],
	}, nil
}
func (t *memoryProblemTx) CommitAnswer(r SaveAnswerRecord) (AnswerView, error) {
	p := t.store.problems[r.ProblemID]
	status := ReviewStatusRejected
	bestGen := uint32(0)
	becomesBest := false
	if r.Decision.Compliant {
		status = ReviewStatusAccepted
		becomesBest = p.AnswerCount == 0 || p.BestAnswerUUID == "" || r.Decision.BetterThanBest
		if becomesBest {
			bestGen = p.BestGeneration + 1
		}
	}
	node := t.store.nodes[r.NodeID]
	cites := t.store.citations[r.NodeID]
	if cites == nil {
		cites = []CitationSummary{}
	}
	ans := &AnswerView{
		UUID:                    r.AnswerID,
		ProblemUUID:             r.ProblemID,
		GraphUUID:               r.GraphID,
		NodeUUID:                r.NodeID,
		NodeCode:                node.NodeCode,
		NodeNumber:              node.NodeNumber,
		AuthorUUID:              r.ActorID,
		ExpressionTitle:         node.ExpressionTitle,
		ExpressionSnapshot:      r.ExpressionSnapshot,
		Citations:               cites,
		ReviewStatus:            status,
		ReviewSummary:           r.Decision.Summary,
		ReviewReasoningMarkdown: r.Decision.ReasoningMarkdown,
		ReviewModel:             r.Decision.Model,
		ComparedBestAnswerUUID:  r.ComparedBestAnswerUUID,
		BestGeneration:          bestGen,
		IsCurrentBest:           becomesBest,
		CreatedAt:               r.Now,
	}
	t.store.answers[r.AnswerID] = ans
	t.store.order = append(t.store.order, r.AnswerID)
	if status == ReviewStatusAccepted {
		p.AnswerCount++
		p.LastActivityAt = r.Now
		if becomesBest {
			p.BestAnswerUUID = r.AnswerID
			p.BestNodeUUID = r.NodeID
			p.BestGeneration = bestGen
		}
	}
	return *ans, nil
}

type fakeAIClient struct {
	model    string
	calls    int
	reply    string
	err      error
	messages []ReviewMessage
}

func (f *fakeAIClient) Model() string { return f.model }
func (f *fakeAIClient) Complete(_ context.Context, messages []ReviewMessage) (string, error) {
	f.calls++
	f.messages = messages
	return f.reply, f.err
}

func TestAIReviewerReadsRuleWithoutImages(t *testing.T) {
	client := &fakeAIClient{model: "test-model", reply: `{"compliant": true, "betterThanBest": true, "summary": "合规", "reasoningMarkdown": "符合文字要求"}`}
	rule := "### 需要记录\n\n- **时长** ![行内标注](https://example.com/inline(1).png) 和温度\n- [参数表](https://example.com/parameters)\n\n" +
		"![引用式标注][photo]\n\n[photo]: https://example.com/reference.png\n\n" +
		"[![带链接标注](https://example.com/thumb.png)](https://example.com/full.png)\n\n" +
		`<img src="https://example.com/raw.png" alt="HTML 标注">`
	_, err := NewAIReviewer(client).Review(context.Background(), SubmissionCandidate{
		Problem: ProblemView{Title: "计时实验", CitationRule: CitationRuleOpen, RuleText: rule},
	})
	if err != nil {
		t.Fatal(err)
	}
	prompt := client.messages[1].Content
	for _, expected := range []string{"<h3>需要记录</h3>", "<strong>时长</strong>", "和温度", `<a href="https://example.com/parameters">参数表</a>`} {
		if !strings.Contains(prompt, expected) {
			t.Errorf("评审提示应保留 %q", expected)
		}
	}
	for _, omitted := range []string{"<img", ".png", "行内标注", "引用式标注", "带链接标注", "HTML 标注", "背景说明"} {
		if strings.Contains(prompt, omitted) {
			t.Errorf("评审提示中不应包含 %q", omitted)
		}
	}
}

func TestAIReviewerParsesFenceAndEnforcesConsistency(t *testing.T) {
	client := &fakeAIClient{
		model: "deepseek-reasoner",
		reply: "```json\n{\"compliant\": false, \"betterThanBest\": true, \"summary\": \"缺少对照实验\", \"reasoningMarkdown\": \"### 规则核验\\n- 未包含对照组数据\"}\n```",
	}
	reviewer := NewAIReviewer(client)
	decision, err := reviewer.Review(context.Background(), SubmissionCandidate{
		Problem:   ProblemView{Title: "测试命题", CitationRule: CitationRuleOpen, RuleText: "必须含对照组"},
		Candidate: CandidateNode{NodeCode: "Abc123", NodeNumber: 1, AuthorName: "甲", ActionMarkdown: "做了单组", ExpressionMarkdown: "结论"},
	})
	if err != nil {
		t.Fatalf("unexpected review error: %v", err)
	}
	if decision.Compliant || decision.BetterThanBest {
		t.Fatalf("non-compliant review must force BetterThanBest=false: %+v", decision)
	}
	if decision.Model != "deepseek-reasoner" || !strings.Contains(decision.ReasoningMarkdown, "规则核验") {
		t.Fatalf("unexpected review metadata: %+v", decision)
	}

	// 首答合规必成第 1 代最佳（即使模型返回 betterThanBest=false）
	client.reply = `{"compliant": true, "betterThanBest": false, "summary": "满足规则", "reasoningMarkdown": "全部符合"}`
	first, err := reviewer.Review(context.Background(), SubmissionCandidate{
		Problem:   ProblemView{Title: "测试命题", CitationRule: CitationRuleOpen, RuleText: "说明清楚即可"},
		Candidate: CandidateNode{NodeCode: "Abc123", NodeNumber: 1, AuthorName: "甲", ActionMarkdown: "记录", ExpressionMarkdown: "表达"},
	})
	if err != nil || !first.Compliant || !first.BetterThanBest {
		t.Fatalf("first compliant answer must be marked BetterThanBest=true: %+v err=%v", first, err)
	}
}

func TestProblemLifecycleCitationRulesAndArenaProgression(t *testing.T) {
	const (
		graphID = "00000000-0000-4000-8000-000000000010"
		aliceID = "00000000-0000-4000-8000-0000000000a1"
		bobID   = "00000000-0000-4000-8000-0000000000b1"
		node1ID = "00000000-0000-4000-8000-000000000101"
		node2ID = "00000000-0000-4000-8000-000000000102"
		node3ID = "00000000-0000-4000-8000-000000000103"
	)
	store := newMemoryProblemStore(graphID)
	store.nodes[node1ID] = CandidateNode{NodeID: node1ID, NodeCode: "N1a001", NodeNumber: 1, AuthorID: aliceID, AuthorName: "甲", ActionMarkdown: "初版做法", ExpressionTitle: "初版", ExpressionMarkdown: "先用 3 分钟"}
	store.nodes[node2ID] = CandidateNode{NodeID: node2ID, NodeCode: "N2b002", NodeNumber: 2, AuthorID: bobID, AuthorName: "乙", ActionMarkdown: "缺记录", ExpressionTitle: "次版", ExpressionMarkdown: "直接猜的"}
	store.nodes[node3ID] = CandidateNode{NodeID: node3ID, NodeCode: "N3c003", NodeNumber: 3, AuthorID: aliceID, AuthorName: "甲", ActionMarkdown: "精密控温", ExpressionTitle: "第三版", ExpressionMarkdown: "改用 90 秒显著更好"}

	aiClient := &fakeAIClient{model: "test-model"}
	svc := New(store, NewAIReviewer(aiClient))
	ctx := context.Background()

	// 1. 发起问题
	prob, err := svc.Create(ctx, identity.Actor{UserID: aliceID}, "00000000-0000-4000-8000-000000000801", CreateInput{
		GraphID: graphID, Title: "最佳煮蛋时间探索", CitationRule: CitationRuleCiteBest, RuleText: "需给出准确时长和切开照片说明，对比后确定更稳妥做法",
	})
	if err != nil || prob.Version != 1 || prob.BestGeneration != 0 {
		t.Fatalf("create problem failed: %+v err=%v", prob, err)
	}

	// 非发起人不能更新问题规则
	if _, err := svc.Update(ctx, identity.Actor{UserID: bobID}, UpdateInput{
		ProblemID: prob.UUID, ExpectedVersion: 1, Title: "篡改", CitationRule: CitationRuleOpen, RuleText: "任意",
	}); err == nil {
		t.Fatal("non-author update should fail")
	} else if fe := (*fault.Error)(nil); !errors.As(err, &fe) || fe.Code != fault.Forbidden {
		t.Fatalf("expected forbidden, got %v", err)
	}

	// 2. 第 1 条合规回答自动成为第 1 代最佳（无需前置引用）
	aiClient.reply = `{"compliant": true, "betterThanBest": true, "summary": "给出完整实测时长，成为首位基准", "reasoningMarkdown": "1. 有完整操作步骤\n2. 成为第 1 代基准"}`
	ans1, err := svc.SubmitAnswer(ctx, identity.Actor{UserID: aliceID}, "00000000-0000-4000-8000-000000000802", SubmitAnswerInput{
		ProblemID: prob.UUID, NodeID: node1ID,
	})
	if err != nil || ans1.BestGeneration != 1 || !ans1.IsCurrentBest || ans1.ReviewStatus != ReviewStatusAccepted {
		t.Fatalf("first answer should become gen 1 best: %+v err=%v", ans1, err)
	}

	// 同一幂等键重放不重复调用 AI
	callsBeforeReplay := aiClient.calls
	replayed, err := svc.SubmitAnswer(ctx, identity.Actor{UserID: aliceID}, "00000000-0000-4000-8000-000000000802", SubmitAnswerInput{
		ProblemID: prob.UUID, NodeID: node1ID,
	})
	if err != nil || replayed.UUID != ans1.UUID || aiClient.calls != callsBeforeReplay {
		t.Fatalf("replay should return cached answer without calling AI: replayed=%+v calls=%d/%d err=%v", replayed, aiClient.calls, callsBeforeReplay, err)
	}

	// 3. cite_best 规则拦截未引用最佳节点的回答
	if _, err := svc.SubmitAnswer(ctx, identity.Actor{UserID: bobID}, "00000000-0000-4000-8000-000000000803", SubmitAnswerInput{
		ProblemID: prob.UUID, NodeID: node2ID,
	}); err == nil || !strings.Contains(err.Error(), "必须引用当前最佳回答") {
		t.Fatalf("expected cite_best rejection, got %v", err)
	}

	// 4. 补上引用后通过前置结构化校验，但 AI 判定不合规 -> rejected 且不增加回答数
	store.citations[node2ID] = []CitationSummary{{SourceNodeUUID: node1ID, SourceNodeCode: "N1a001", Stance: "doubt", Opinion: "我觉得 3 分钟不够精准"}}
	aiClient.reply = `{"compliant": false, "betterThanBest": false, "summary": "缺少实操时长和验证结果", "reasoningMarkdown": "仅主观猜测，不符合行动事实要求"}`
	ans2, err := svc.SubmitAnswer(ctx, identity.Actor{UserID: bobID}, "00000000-0000-4000-8000-000000000804", SubmitAnswerInput{
		ProblemID: prob.UUID, NodeID: node2ID,
	})
	if err != nil || ans2.ReviewStatus != ReviewStatusRejected || ans2.BestGeneration != 0 {
		t.Fatalf("expected rejected answer, got %+v err=%v", ans2, err)
	}

	// ListAnswers 对作者展示 MyRejected，演进列表仍只有 1 条 accepted
	pageForBob, err := svc.ListAnswers(ctx, prob.UUID, bobID, 1, 20)
	if err != nil || len(pageForBob.Items) != 1 || pageForBob.MyRejected == nil || pageForBob.MyRejected.NodeUUID != node2ID {
		t.Fatalf("unexpected answer page for bob: %+v err=%v", pageForBob, err)
	}

	// 5. 甲用自己的新节点引用自己先前的第 1 代最佳，AI 判定超越 -> 刷新第 2 代最佳
	store.citations[node3ID] = []CitationSummary{{SourceNodeUUID: node1ID, SourceNodeCode: "N1a001", Stance: "adopt", Opinion: "在初版基础上缩短并细化温控"}}
	aiClient.reply = `{"compliant": true, "betterThanBest": true, "summary": "90 秒精准控温明显更稳定", "reasoningMarkdown": "对比第 1 代误差更小，升级为第 2 代最佳"}`
	ans3, err := svc.SubmitAnswer(ctx, identity.Actor{UserID: aliceID}, "00000000-0000-4000-8000-000000000805", SubmitAnswerInput{
		ProblemID: prob.UUID, NodeID: node3ID,
	})
	if err != nil || ans3.BestGeneration != 2 || !ans3.IsCurrentBest || ans3.ComparedBestAnswerUUID != ans1.UUID {
		t.Fatalf("expected gen 2 best, got %+v err=%v", ans3, err)
	}

	// 检查问题最新视图：answerCount=2，bestGeneration=2，requiredCitationNodeUuid=node3ID
	latestProb, err := svc.Get(ctx, prob.UUID)
	if err != nil || latestProb.AnswerCount != 2 || latestProb.BestGeneration != 2 || latestProb.RequiredCitationNodeUUID != node3ID {
		t.Fatalf("unexpected problem view after gen 2: %+v err=%v", latestProb, err)
	}

	// 同一个 accepted 节点不能重复提交同一问题
	if _, err := svc.SubmitAnswer(ctx, identity.Actor{UserID: aliceID}, fmt.Sprintf("00000000-0000-4000-8000-000000000%d", 899), SubmitAnswerInput{
		ProblemID: prob.UUID, NodeID: node3ID,
	}); err == nil {
		t.Fatal("duplicate accepted node submission should fail")
	}
}

func TestServiceListFeedSortValidation(t *testing.T) {
	store := newMemoryProblemStore("00000000-0000-4000-8000-000000000101")
	svc := New(store, NewAIReviewer(&fakeAIClient{model: "test-model"}))
	ctx := context.Background()

	if _, err := svc.ListFeed(ctx, "", "", 1, 20); err != nil {
		t.Fatalf("empty sort should default to recent, got %v", err)
	}
	for _, sort := range []string{FeedSortRecent, FeedSortAnswers, FeedSortLatest} {
		if _, err := svc.ListFeed(ctx, "番茄面", sort, 1, 20); err != nil {
			t.Fatalf("expected valid sort %q to pass, got %v", sort, err)
		}
	}
	_, err := svc.ListFeed(ctx, "", "invalid-sort", 1, 20)
	var fe *fault.Error
	if !errors.As(err, &fe) || fe.Code != fault.Invalid {
		t.Fatalf("expected fault.Invalid for invalid sort, got %v", err)
	}
}
