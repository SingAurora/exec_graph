package stance

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
)

type memoryStore struct {
	targets   map[string]Target
	rows      map[string]View
	citations map[string]bool
}

func (m *memoryStore) Read(_ context.Context, run func(Transaction) error) error {
	return run(&memoryTx{store: m})
}

func (m *memoryStore) Within(_ context.Context, _ identity.Actor, run func(Transaction) error) error {
	return run(&memoryTx{store: m})
}

type memoryTx struct{ store *memoryStore }

func (t *memoryTx) Target(nodeID string) (Target, error) {
	target, ok := t.store.targets[nodeID]
	if !ok {
		return Target{}, fault.New(fault.NotFound, "节点不存在")
	}
	return target, nil
}

func (t *memoryTx) List(nodeID string) (ListView, error) {
	out := ListView{Items: []View{}}
	for _, item := range t.store.rows {
		if item.NodeID != nodeID {
			continue
		}
		out.Items = append(out.Items, item)
		switch item.Stance {
		case "adopt":
			out.Counts.Adopt++
		case "doubt":
			out.Counts.Doubt++
		case "reject":
			out.Counts.Reject++
		}
	}
	return out, nil
}

func (t *memoryTx) Upsert(_, nodeID, userID, stance, opinion string, now time.Time) error {
	key := nodeID + ":" + userID
	existing := t.store.rows[key]
	createdAt := now
	if existing.ID != "" {
		createdAt = existing.CreatedAt
	}
	t.store.rows[key] = View{
		ID:        "stance-" + userID,
		NodeID:    nodeID,
		UserID:    userID,
		Stance:    stance,
		Opinion:   opinion,
		CreatedAt: createdAt,
		UpdatedAt: now,
	}
	return nil
}

func (t *memoryTx) HasUserCitation(_, sourceNodeID, userID string) (bool, error) {
	return t.store.citations[sourceNodeID+":"+userID], nil
}

func (t *memoryTx) Remove(nodeID, userID string) error {
	delete(t.store.rows, nodeID+":"+userID)
	return nil
}

func TestStanceLifecycleAndValidation(t *testing.T) {
	const (
		graphID   = "00000000-0000-4000-8000-000000000010"
		nodeID    = "00000000-0000-4000-8000-000000000011"
		bareID    = "00000000-0000-4000-8000-000000000012"
		aliceID   = "00000000-0000-4000-8000-0000000000a1"
		bobID     = "00000000-0000-4000-8000-0000000000b1"
		charlieID = "00000000-0000-4000-8000-0000000000c1"
	)
	store := &memoryStore{
		targets: map[string]Target{
			nodeID: {NodeID: nodeID, GraphID: graphID, AuthorID: aliceID, HasExpression: true},
			bareID: {NodeID: bareID, GraphID: graphID, AuthorID: aliceID, HasExpression: false},
		},
		rows:      map[string]View{},
		citations: map[string]bool{},
	}
	svc := New(store)
	ctx := context.Background()

	// 无表达节点不允许表态；作者本人不能对自己的表达表态
	if _, err := svc.Set(ctx, identity.Actor{UserID: bobID}, SetInput{NodeID: bareID, Stance: "adopt", Opinion: "赞同"}); err == nil {
		t.Fatal("node without expression should reject stance")
	}
	if _, err := svc.Set(ctx, identity.Actor{UserID: aliceID}, SetInput{NodeID: nodeID, Stance: "adopt", Opinion: "自赞"}); err == nil || !strings.Contains(err.Error(), "自己") {
		t.Fatalf("author should not be allowed to stance own expression, got %v", err)
	}
	// 超 256 字或非法态度拒绝
	if _, err := svc.Set(ctx, identity.Actor{UserID: bobID}, SetInput{NodeID: nodeID, Stance: "adopt", Opinion: strings.Repeat("好", 257)}); err == nil {
		t.Fatal("opinion over 256 runes should fail")
	}
	if _, err := svc.Set(ctx, identity.Actor{UserID: bobID}, SetInput{NodeID: nodeID, Stance: "like", Opinion: "赞同"}); err == nil {
		t.Fatal("invalid stance should fail")
	}

	// 认可、质疑与反对均允许不附带说明直接发表，256 字以内也合法
	for _, stance := range []string{"adopt", "doubt", "reject"} {
		list, err := svc.Set(ctx, identity.Actor{UserID: bobID}, SetInput{NodeID: nodeID, Stance: stance, Opinion: "   "})
		if err != nil || len(list.Items) != 1 || list.Items[0].Stance != stance || list.Items[0].Opinion != "" {
			t.Fatalf("%s without opinion should succeed, got %+v err=%v", stance, list, err)
		}
	}

	// 发表与更新表态（每人保留最新一条）
	list, err := svc.Set(ctx, identity.Actor{UserID: bobID}, SetInput{NodeID: nodeID, Stance: "doubt", Opinion: " 需要更多对照 "})
	if err != nil || len(list.Items) != 1 || list.Counts.Doubt != 1 || list.Items[0].Opinion != "需要更多对照" {
		t.Fatalf("unexpected stance list after create: %+v err=%v", list, err)
	}
	list, err = svc.Set(ctx, identity.Actor{UserID: bobID}, SetInput{NodeID: nodeID, Stance: "adopt", Opinion: strings.Repeat("稳", 256)})
	if err != nil || len(list.Items) != 1 || list.Counts.Adopt != 1 || list.Counts.Doubt != 0 {
		t.Fatalf("unexpected stance list after update: %+v err=%v", list, err)
	}
	if _, err := svc.Set(ctx, identity.Actor{UserID: charlieID}, SetInput{NodeID: nodeID, Stance: "reject", Opinion: "结论过早"}); err != nil {
		t.Fatalf("third-party user set failed: %v", err)
	}

	// 撤回本人表态：自己撰写的表达仍引用该表达时禁止撤回，移除引用后允许撤回
	store.citations[nodeID+":"+bobID] = true
	if _, err := svc.Delete(ctx, identity.Actor{UserID: bobID}, DeleteInput{NodeID: nodeID}); err == nil || !strings.Contains(err.Error(), "引用") {
		t.Fatalf("cited stance should reject delete, got %v", err)
	}
	delete(store.citations, nodeID+":"+bobID)
	list, err = svc.Delete(ctx, identity.Actor{UserID: bobID}, DeleteInput{NodeID: nodeID})
	if err != nil || len(list.Items) != 1 || list.Counts.Adopt != 0 || list.Counts.Reject != 1 {
		t.Fatalf("unexpected stance list after delete: %+v err=%v", list, err)
	}
	// 列表读取校验参数
	if _, err := svc.List(ctx, "not-a-uuid"); err == nil || !strings.Contains(err.Error(), "节点") {
		t.Fatalf("invalid node uuid should fail, got %v", err)
	}
}
