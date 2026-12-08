package action

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/application/submission"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
)

type updateMemoryStore struct {
	graph         Graph
	node          Node
	views         map[string]catalogue.ActionView
	revisions     []Revision
	citations     int
	extrasCleared bool
}

func (m *updateMemoryStore) Within(_ context.Context, _ identity.Actor, run func(Transaction) error) error {
	return run(&updateMemoryTx{store: m})
}

type updateMemoryTx struct{ store *updateMemoryStore }

func (t *updateMemoryTx) Receipt(string, string) (*submission.Receipt, error) {
	return nil, nil
}
func (t *updateMemoryTx) Record(string, string, submission.Receipt, time.Time) error { return nil }
func (t *updateMemoryTx) Graph(string) (Graph, error)                                { return t.store.graph, nil }
func (t *updateMemoryTx) NodeGraph(nodeID string) (string, error) {
	if nodeID != t.store.node.ID {
		return "", fault.New(fault.NotFound, "节点不存在")
	}
	return t.store.graph.ID, nil
}
func (t *updateMemoryTx) Generation(string) (Generation, error) { return Generation{}, nil }
func (t *updateMemoryTx) CheckAssets(...*string) error          { return nil }
func (t *updateMemoryTx) Publish(Publication) error             { return nil }
func (t *updateMemoryTx) DocumentHistory(string) ([]DocumentVersionView, error) {
	return nil, nil
}
func (t *updateMemoryTx) DeleteNode(string, string) error { return nil }
func (t *updateMemoryTx) UpdateObjective(graphID, nodeID, title, markdown string, expectedVersion uint32, now time.Time) error {
	if graphID != t.store.graph.ID || nodeID != t.store.node.ID || t.store.node.Version != expectedVersion {
		return fault.New(fault.Conflict, "节点状态已变化，请刷新后重试")
	}
	t.store.node.Title = title
	t.store.node.Objective = markdown
	t.store.node.Version++
	t.store.graph.Nodes[0] = t.store.node
	view := t.store.views[nodeID]
	view.Title = title
	view.ObjectiveMarkdown = markdown
	view.Version = t.store.node.Version
	_ = now
	t.store.views[nodeID] = view
	return nil
}
func (t *updateMemoryTx) Revise(r Revision) error {
	t.store.revisions = append(t.store.revisions, r)
	if r.Kind == "expression" {
		t.store.node.Version++
		if r.Document.Mode == "clear" {
			t.store.node.Expression = Document{ID: "clear-ver", NodeID: t.store.node.ID, Mode: "clear", Revision: r.Number}
			view := t.store.views[t.store.node.ID]
			view.Version = t.store.node.Version
			view.ExpressionMarkdown = nil
			view.ExpressionTitle = ""
			t.store.views[t.store.node.ID] = view
		}
		t.store.graph.Nodes[0] = t.store.node
	}
	return nil
}
func (t *updateMemoryTx) ReplaceCitations(_ string, _ string, sources []GenerationSource) error {
	t.store.citations = len(sources)
	return nil
}
func (t *updateMemoryTx) ClearExpressionExtras(string, string) error {
	t.store.extrasCleared = true
	return nil
}
func (t *updateMemoryTx) NotifyExpressionPublished(string) error { return nil }
func (t *updateMemoryTx) NotifyCitationsPublished(string) error  { return nil }
func (t *updateMemoryTx) Confirm(string, string, bool) error     { return nil }
func (t *updateMemoryTx) View(nodeID string) (catalogue.ActionView, error) {
	return t.store.views[nodeID], nil
}

func TestUpdateActionObjectiveIsolationAndValidation(t *testing.T) {
	const (
		graphID = "00000000-0000-4000-8000-000000000010"
		nodeID  = "00000000-0000-4000-8000-000000000011"
		childID = "00000000-0000-4000-8000-000000000012"
		aliceID = "00000000-0000-4000-8000-0000000000a1"
		bobID   = "00000000-0000-4000-8000-0000000000b1"
	)
	node := Node{
		ID:         nodeID,
		AuthorID:   aliceID,
		Version:    2,
		Number:     1,
		Level:      1,
		Title:      "原行动",
		Objective:  "先炒蛋再下番茄",
		Expression: Document{ID: "expr-1", Markdown: "既有表达结论"},
	}
	store := &updateMemoryStore{
		graph: Graph{
			ID:    graphID,
			Nodes: []Node{node, {ID: childID, AuthorID: bobID, Version: 1, Number: 2, Level: 2}},
			Edges: []Edge{{SourceID: nodeID, TargetID: childID, Kind: "primary"}},
		},
		node: node,
		views: map[string]catalogue.ActionView{
			nodeID: func() catalogue.ActionView {
				expr := "既有表达结论"
				return catalogue.ActionView{
					ID:                 nodeID,
					GraphID:            graphID,
					Version:            2,
					Title:              "原行动",
					ObjectiveMarkdown:  "先炒蛋再下番茄",
					ExpressionMarkdown: &expr,
					ExpressionTitle:    "先炒蛋的结论",
				}
			}(),
		},
	}
	svc := New(store)
	ctx := context.Background()

	// 参数非法、空正文、超限或无变化拒绝
	for _, tc := range []UpdateActionInput{
		{NodeID: "bad", ExpectedVersion: 2, ActionMarkdown: "更新"},
		{NodeID: nodeID, ExpectedVersion: 0, ActionMarkdown: "更新"},
		{NodeID: nodeID, ExpectedVersion: 2, ActionMarkdown: "   "},
		{NodeID: nodeID, ExpectedVersion: 2, ActionMarkdown: strings.Repeat("试", constants.ActionContentLimit+1)},
		{NodeID: nodeID, ExpectedVersion: 2, ActionMarkdown: " 先炒蛋再下番茄 "},
	} {
		if _, err := svc.Update(ctx, identity.Actor{UserID: aliceID}, tc); err == nil {
			t.Fatalf("expected invalid error for %+v", tc)
		}
	}

	// 非作者禁止修改
	if _, err := svc.Update(ctx, identity.Actor{UserID: bobID}, UpdateActionInput{
		NodeID: nodeID, ExpectedVersion: 2, ActionMarkdown: "别人想改",
	}); err == nil {
		t.Fatal("non-author should fail")
	} else if fe := (*fault.Error)(nil); !errors.As(err, &fe) || fe.Code != fault.Forbidden {
		t.Fatalf("non-author should get forbidden, got %v", err)
	}

	// 过期版本冲突
	if _, err := svc.Update(ctx, identity.Actor{UserID: aliceID}, UpdateActionInput{
		NodeID: nodeID, ExpectedVersion: 1, ActionMarkdown: "过期修改",
	}); err == nil {
		t.Fatal("stale version should fail")
	} else if fe := (*fault.Error)(nil); !errors.As(err, &fe) || fe.Code != fault.Conflict {
		t.Fatalf("stale version should get conflict, got %v", err)
	}

	// 已被接续节点仍可修改行动，且保留既有表达完全不变，版本号递增
	view, err := svc.Update(ctx, identity.Actor{UserID: aliceID}, UpdateActionInput{
		NodeID: nodeID, ExpectedVersion: 2, ActionMarkdown: "  先炒蛋再下番茄\n补充记录：中小火 90 秒  ",
	})
	if err != nil {
		t.Fatalf("author update failed: %v", err)
	}
	if view.Version != 3 || !strings.Contains(view.ObjectiveMarkdown, "中小火 90 秒") {
		t.Fatalf("unexpected updated view: %+v", view)
	}
	if view.ExpressionMarkdown == nil || *view.ExpressionMarkdown != "既有表达结论" || view.ExpressionTitle != "先炒蛋的结论" {
		t.Fatalf("updating action must keep expression untouched: %+v", view)
	}
}

func TestClearExpressionIsolationAndValidation(t *testing.T) {
	const (
		graphID = "00000000-0000-4000-8000-000000000010"
		nodeID  = "00000000-0000-4000-8000-000000000011"
		childID = "00000000-0000-4000-8000-000000000012"
		aliceID = "00000000-0000-4000-8000-0000000000a1"
		bobID   = "00000000-0000-4000-8000-0000000000b1"
	)
	node := Node{
		ID:         nodeID,
		AuthorID:   aliceID,
		Version:    2,
		Number:     1,
		Level:      1,
		Title:      "原行动",
		Objective:  "先炒蛋再下番茄",
		Expression: Document{ID: "expr-1", NodeID: nodeID, Mode: "update", Revision: 1, Markdown: "既有表达结论"},
	}
	expr := "既有表达结论"
	store := &updateMemoryStore{
		graph: Graph{
			ID:    graphID,
			Nodes: []Node{node, {ID: childID, AuthorID: bobID, Version: 1, Number: 2, Level: 2}},
			Edges: []Edge{{SourceID: nodeID, TargetID: childID, Kind: "primary"}},
		},
		node:      node,
		citations: 2,
		views: map[string]catalogue.ActionView{
			nodeID: {
				ID:                 nodeID,
				GraphID:            graphID,
				Version:            2,
				Title:              "原行动",
				ObjectiveMarkdown:  "先炒蛋再下番茄",
				ExpressionMarkdown: &expr,
				ExpressionTitle:    "先炒蛋的结论",
			},
		},
	}
	svc := New(store)
	ctx := context.Background()

	// 非法参数、非作者、过期版本均拒绝
	if _, err := svc.ClearExpression(ctx, identity.Actor{UserID: aliceID}, ClearExpressionInput{NodeID: "bad", ExpectedVersion: 2}); err == nil {
		t.Fatal("invalid node id should fail")
	}
	if _, err := svc.ClearExpression(ctx, identity.Actor{UserID: bobID}, ClearExpressionInput{NodeID: nodeID, ExpectedVersion: 2}); err == nil {
		t.Fatal("non-author should fail")
	} else if fe := (*fault.Error)(nil); !errors.As(err, &fe) || fe.Code != fault.Forbidden {
		t.Fatalf("non-author should get forbidden, got %v", err)
	}
	if _, err := svc.ClearExpression(ctx, identity.Actor{UserID: aliceID}, ClearExpressionInput{NodeID: nodeID, ExpectedVersion: 1}); err == nil {
		t.Fatal("stale version should fail")
	} else if fe := (*fault.Error)(nil); !errors.As(err, &fe) || fe.Code != fault.Conflict {
		t.Fatalf("stale version should get conflict, got %v", err)
	}

	// 作者清空已被接续节点的表达：追加 clear 版本、清空标题与发出引用、清理表态与精选，同时保持行动正文不变
	view, err := svc.ClearExpression(ctx, identity.Actor{UserID: aliceID}, ClearExpressionInput{NodeID: nodeID, ExpectedVersion: 2})
	if err != nil {
		t.Fatalf("clear expression failed: %v", err)
	}
	if view.Version != 3 || view.ExpressionMarkdown != nil || view.ExpressionTitle != "" {
		t.Fatalf("expected cleared expression, got %+v", view)
	}
	if view.ObjectiveMarkdown != "先炒蛋再下番茄" {
		t.Fatalf("objective must stay intact after clearing expression: %+v", view)
	}
	if len(store.revisions) != 1 || store.revisions[0].Document.Mode != "clear" || store.revisions[0].GenerationID != "" {
		t.Fatalf("unexpected revision recorded: %+v", store.revisions)
	}
	if store.citations != 0 || !store.extrasCleared {
		t.Fatalf("expected citations=0 and extrasCleared=true, got citations=%d cleared=%v", store.citations, store.extrasCleared)
	}

	// 已为空的表达再次清空返回冲突
	if _, err := svc.ClearExpression(ctx, identity.Actor{UserID: aliceID}, ClearExpressionInput{NodeID: nodeID, ExpectedVersion: 3}); err == nil {
		t.Fatal("clearing empty expression should fail")
	} else if fe := (*fault.Error)(nil); !errors.As(err, &fe) || fe.Code != fault.Conflict {
		t.Fatalf("empty expression should return conflict, got %v", err)
	}
}
