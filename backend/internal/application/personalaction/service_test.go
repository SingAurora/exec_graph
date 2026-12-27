package personalaction

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

type fakeRepo struct {
	items   map[string]Record
	deleted map[string]bool
	linked  map[string][]LinkedExpressionSummary
	gotSort string
}

func newFakeRepo() *fakeRepo {
	return &fakeRepo{
		items:   map[string]Record{},
		deleted: map[string]bool{},
		linked:  map[string][]LinkedExpressionSummary{},
	}
}

func (f *fakeRepo) Create(_ context.Context, record Record, images []ImageInput, skills []UsedSkillInput) (Record, error) {
	record.Images = make([]ImageView, 0, len(images))
	for _, img := range images {
		record.Images = append(record.Images, ImageView{AssetUUID: img.AssetUUID, URL: img.ExternalURL, Alt: img.AltText})
	}
	for _, s := range skills {
		record.Skills = append(record.Skills, SkillRefView{SkillUUID: id.New(), Name: s.Name, Summary: s.Summary})
	}
	f.items[record.UUID] = record
	return record, nil
}

func (f *fakeRepo) Update(_ context.Context, actionUUID, authorUUID, title, markdown string, expectedVersion uint32, _ []ImageInput, skills []UsedSkillInput) (Record, error) {
	rec, ok := f.items[actionUUID]
	if !ok || f.deleted[actionUUID] {
		return Record{}, fault.New(fault.NotFound, "行动不存在")
	}
	if rec.AuthorUUID != authorUUID {
		return Record{}, fault.New(fault.Forbidden, "只能修改自己的行动")
	}
	if rec.Version != expectedVersion {
		return Record{}, fault.New(fault.Conflict, "行动已更新，请刷新后重试")
	}
	rec.Title = title
	rec.Markdown = markdown
	if skills != nil {
		rec.Skills = nil
		for _, s := range skills {
			rec.Skills = append(rec.Skills, SkillRefView{SkillUUID: id.New(), Name: s.Name, Summary: s.Summary})
		}
	}
	rec.Version++
	rec.UpdatedAt = time.Now()
	f.items[actionUUID] = rec
	return rec, nil
}

func (f *fakeRepo) SoftDelete(_ context.Context, actionUUID, authorUUID string) error {
	rec, ok := f.items[actionUUID]
	if !ok || f.deleted[actionUUID] {
		return fault.New(fault.NotFound, "行动不存在")
	}
	if rec.AuthorUUID != authorUUID {
		return fault.New(fault.Forbidden, "只能删除自己的行动")
	}
	f.deleted[actionUUID] = true
	return nil
}

func (f *fakeRepo) FindByUUID(_ context.Context, actionUUID string) (Record, error) {
	rec, ok := f.items[actionUUID]
	if !ok || f.deleted[actionUUID] {
		return Record{}, fault.New(fault.NotFound, "行动不存在")
	}
	return rec, nil
}

func (f *fakeRepo) ListByAuthor(_ context.Context, authorUUID, _, sort string, _, _ int) ([]Record, int64, error) {
	f.gotSort = sort
	var out []Record
	for _, rec := range f.items {
		if rec.AuthorUUID == authorUUID && !f.deleted[rec.UUID] {
			out = append(out, rec)
		}
	}
	return out, int64(len(out)), nil
}

func (f *fakeRepo) ListLinkedExpressions(_ context.Context, actionUUID string) ([]LinkedExpressionSummary, error) {
	return f.linked[actionUUID], nil
}

func TestPersonalActionLifecycle(t *testing.T) {
	repo := newFakeRepo()
	svc := New(repo)
	author := id.New()
	other := id.New()

	if _, err := svc.Create(context.Background(), author, CreateInput{
		Title:    "   ",
		Markdown: "正文不为空但缺少标题",
	}); err == nil {
		t.Fatalf("expected invalid error when title is empty")
	} else {
		var fe *fault.Error
		if !errors.As(err, &fe) || fe.Code != fault.Invalid {
			t.Fatalf("expected invalid fault for empty title, got %v", err)
		}
	}

	if _, err := svc.Create(context.Background(), author, CreateInput{
		Title:    strings.Repeat("测", maxActionTitleRunes+1),
		Markdown: "标题超出 64 字上限应拒绝",
	}); err == nil {
		t.Fatalf("expected invalid error when title exceeds 64 runes")
	} else {
		var fe *fault.Error
		if !errors.As(err, &fe) || fe.Code != fault.Invalid {
			t.Fatalf("expected invalid fault for oversized title, got %v", err)
		}
	}

	if _, err := svc.Create(context.Background(), author, CreateInput{
		Title:    "超长正文校验",
		Markdown: strings.Repeat("正", maxActionMarkdownRunes+1),
	}); err == nil {
		t.Fatalf("expected invalid error when markdown exceeds %d runes", maxActionMarkdownRunes)
	} else {
		var fe *fault.Error
		if !errors.As(err, &fe) || fe.Code != fault.Invalid {
			t.Fatalf("expected invalid fault for oversized markdown, got %v", err)
		}
	}

	created, err := svc.Create(context.Background(), author, CreateInput{
		Title:    "周二晨跑 5 公里实测",
		Markdown: "配速 5:40，前 2 公里心率偏高，热身延长 5 分钟后改善明显。",
	})
	if err != nil {
		t.Fatalf("create failed: %v", err)
	}
	if created.Version != 1 || created.AuthorUUID != author {
		t.Fatalf("unexpected created action: %+v", created)
	}

	if _, err := svc.Update(context.Background(), other, UpdateInput{
		ActionUUID: created.UUID,
		Title:      "篡改",
		Markdown:   "越权修改",
		Version:    1,
	}); err == nil {
		t.Fatalf("expected forbidden error for other user")
	} else {
		var fe *fault.Error
		if !errors.As(err, &fe) || fe.Code != fault.Forbidden {
			t.Fatalf("expected forbidden fault, got %v", err)
		}
	}

	if _, err := svc.Update(context.Background(), author, UpdateInput{
		ActionUUID: created.UUID,
		Title:      "",
		Markdown:   "清空标题应当被拒绝",
		Version:    1,
	}); err == nil {
		t.Fatalf("expected invalid error when updating title to empty")
	} else {
		var fe *fault.Error
		if !errors.As(err, &fe) || fe.Code != fault.Invalid {
			t.Fatalf("expected invalid fault for empty update title, got %v", err)
		}
	}

	updated, err := svc.Update(context.Background(), author, UpdateInput{
		ActionUUID: created.UUID,
		Title:      "周二晨跑 5 公里（补充心率）",
		Markdown:   "平均心率 148，热身延长 5 分钟后前 2 公里明显更稳。",
		Version:    1,
	})
	if err != nil || updated.Version != 2 {
		t.Fatalf("update failed: %+v, %v", updated, err)
	}

	repo.linked[created.UUID] = []LinkedExpressionSummary{{UUID: id.New(), GraphUUID: id.New(), GraphTitle: "跑步训练", Title: "热身时长与前程心率的关系"}}
	info, err := svc.GetInfo(context.Background(), created.UUID)
	if err != nil || len(info.LinkedExpressions) != 1 {
		t.Fatalf("get info failed: %+v, %v", info, err)
	}

	if err := svc.Delete(context.Background(), author, DeleteInput{ActionUUID: created.UUID}); err != nil {
		t.Fatalf("delete failed: %v", err)
	}
	if _, err := svc.GetInfo(context.Background(), created.UUID); err == nil {
		t.Fatalf("expected deleted action to be not found")
	}
}

func TestListByAuthorSortValidation(t *testing.T) {
	repo := newFakeRepo()
	svc := New(repo)
	author := id.New()

	if _, err := svc.ListByAuthor(context.Background(), author, "", "", 1, 20); err != nil {
		t.Fatalf("empty sort should default to latest, got %v", err)
	}
	if repo.gotSort != SortLatest {
		t.Fatalf("expected default sort=%q, got %q", SortLatest, repo.gotSort)
	}

	if _, err := svc.ListByAuthor(context.Background(), author, "", SortSupports, 1, 20); err != nil {
		t.Fatalf("supports sort should pass, got %v", err)
	}
	if repo.gotSort != SortSupports {
		t.Fatalf("expected sort=%q, got %q", SortSupports, repo.gotSort)
	}

	if _, err := svc.ListByAuthor(context.Background(), author, "", "invalid", 1, 20); err == nil {
		t.Fatalf("expected fault.Invalid for invalid sort")
	} else {
		var fe *fault.Error
		if !errors.As(err, &fe) || fe.Code != fault.Invalid {
			t.Fatalf("expected fault.Invalid, got %v", err)
		}
	}
}
