package skill

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

type fakeRepo struct {
	items   map[string]Record
	deleted map[string]bool
}

func newFakeRepo() *fakeRepo {
	return &fakeRepo{items: map[string]Record{}, deleted: map[string]bool{}}
}

func (f *fakeRepo) ListByUser(_ context.Context, userUUID string) ([]Record, error) {
	var out []Record
	for _, r := range f.items {
		if r.UserUUID == userUUID && !f.deleted[r.UUID] {
			out = append(out, r)
		}
	}
	return out, nil
}

func (f *fakeRepo) FindByUUID(_ context.Context, skillUUID string) (Record, error) {
	r, ok := f.items[skillUUID]
	if !ok || f.deleted[skillUUID] {
		return Record{}, fault.New(fault.NotFound, "Skill 不存在或已移除")
	}
	return r, nil
}

func (f *fakeRepo) Upsert(_ context.Context, userUUID, name, summary, content string) (Record, error) {
	now := time.Now()
	for uid, r := range f.items {
		if r.UserUUID == userUUID && r.Name == name && !f.deleted[uid] {
			if summary != "" {
				r.Summary = summary
			}
			if content != "" {
				r.Content = content
			}
			r.Version++
			r.UpdatedAt = now
			f.items[uid] = r
			return r, nil
		}
	}
	r := Record{
		UUID:      id.New(),
		UserUUID:  userUUID,
		Name:      name,
		Summary:   summary,
		Content:   content,
		Version:   1,
		CreatedAt: now,
		UpdatedAt: now,
	}
	f.items[r.UUID] = r
	return r, nil
}

func (f *fakeRepo) SoftDelete(_ context.Context, skillUUID, userUUID string) error {
	r, ok := f.items[skillUUID]
	if !ok || f.deleted[skillUUID] {
		return fault.New(fault.NotFound, "Skill 不存在或已移除")
	}
	if r.UserUUID != userUUID {
		return fault.New(fault.Forbidden, "只能删除自己的 Skill")
	}
	f.deleted[skillUUID] = true
	return nil
}

func TestSkillServiceLifecycle(t *testing.T) {
	svc := New(newFakeRepo())
	alice := id.New()
	bob := id.New()

	// 空名称拒绝
	if _, err := svc.Upsert(context.Background(), alice, UpsertInput{Name: "   "}); err == nil {
		t.Fatal("空名称未被拒绝")
	}
	// 超长名称拒绝
	if _, err := svc.Upsert(context.Background(), alice, UpsertInput{Name: strings.Repeat("技", 65)}); err == nil {
		t.Fatal("超长名称未被拒绝")
	}

	created, err := svc.Upsert(context.Background(), alice, UpsertInput{
		Name:    "genshin-quest-guide",
		Summary: "原神按子任务拆分攻略",
		Content: "# 原神攻略 Skill",
	})
	if err != nil || created.Version != 1 || created.Content != "# 原神攻略 Skill" {
		t.Fatalf("创建 Skill 失败: %+v err=%v", created, err)
	}

	// 同名覆盖更新为最新版
	updated, err := svc.Upsert(context.Background(), alice, UpsertInput{
		Name:    "genshin-quest-guide",
		Summary: "原神逐关精细伴游攻略",
		Content: "# 原神攻略 Skill v2",
	})
	if err != nil || updated.UUID != created.UUID || updated.Version != 2 {
		t.Fatalf("更新 Skill 失败: %+v err=%v", updated, err)
	}

	// 列表视图默认不包含大正文
	list, err := svc.ListByUser(context.Background(), alice)
	if err != nil || len(list.Items) != 1 || list.Items[0].Content != "" {
		t.Fatalf("列表结果不符合预期: %+v err=%v", list, err)
	}

	// 非本人禁止删除
	if err := svc.Delete(context.Background(), bob, DeleteInput{SkillUUID: created.UUID}); err == nil {
		t.Fatal("跨用户删除未被拒绝")
	}

	// 本人软删除后详情返回不存在
	if err := svc.Delete(context.Background(), alice, DeleteInput{SkillUUID: created.UUID}); err != nil {
		t.Fatalf("本人删除失败: %v", err)
	}
	if _, err := svc.GetInfo(context.Background(), created.UUID); err == nil {
		t.Fatal("已删除 Skill 仍可读取")
	}
}
