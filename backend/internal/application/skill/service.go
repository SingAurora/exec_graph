// Package skill 实现个人 Skill 清单的查询、维护与软删除用例。
package skill

import (
	"context"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/textinput"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
)

// UpsertInput 用于新建或按名称覆盖更新当前用户的个人 Skill（只保留最新版）。
type UpsertInput struct {
	Name    string `json:"name"`
	Summary string `json:"summary,omitempty"`
	Content string `json:"content,omitempty"`
}

// DeleteInput 用于软删除当前用户的一条个人 Skill。
type DeleteInput struct {
	SkillUUID string `json:"skillUuid"`
}

// DeleteResult 返回删除结果。
type DeleteResult struct {
	Deleted bool `json:"deleted"`
}

// SkillView 对外展示单条个人 Skill 的最新版信息（列表页默认不含完整 content 以减少体积）。
type SkillView struct {
	UUID       string `json:"uuid"`
	UserUUID   string `json:"userUuid"`
	Name       string `json:"name"`
	Summary    string `json:"summary"`
	Content    string `json:"content,omitempty"`
	Version    uint32 `json:"version"`
	UsageCount int    `json:"usageCount"`
	CreatedAt  string `json:"createdAt"`
	UpdatedAt  string `json:"updatedAt"`
}

// SkillListView 封装指定用户的个人 Skill 清单。
type SkillListView struct {
	Items []SkillView `json:"items"`
}

// Record 表示持久层返回的 Skill 记录。
type Record struct {
	UUID       string
	UserUUID   string
	Name       string
	Summary    string
	Content    string
	Version    uint32
	UsageCount int
	CreatedAt  time.Time
	UpdatedAt  time.Time
}

// Repository 定义个人 Skill 清单的持久化契约。
type Repository interface {
	ListByUser(ctx context.Context, userUUID string) ([]Record, error)
	FindByUUID(ctx context.Context, skillUUID string) (Record, error)
	Upsert(ctx context.Context, userUUID, name, summary, content string) (Record, error)
	SoftDelete(ctx context.Context, skillUUID, userUUID string) error
}

// Service 实现个人 Skill 清单的业务校验与编排。
type Service struct {
	repo Repository
}

// New 创建个人 Skill 服务。
func New(repo Repository) *Service {
	return &Service{repo: repo}
}

// ListByUser 返回指定用户当前未删除的全部 Skill（仅含摘要与关联行动数）。
func (s *Service) ListByUser(ctx context.Context, userUUID string) (SkillListView, error) {
	if !id.Valid(userUUID) {
		return SkillListView{}, fault.New(fault.Invalid, "用户标识无效")
	}
	rows, err := s.repo.ListByUser(ctx, userUUID)
	if err != nil {
		return SkillListView{}, err
	}
	items := make([]SkillView, 0, len(rows))
	for _, r := range rows {
		items = append(items, toSkillView(r, false))
	}
	return SkillListView{Items: items}, nil
}

// GetInfo 返回单条未删除 Skill 的完整详情（含最新 content 正文）。
func (s *Service) GetInfo(ctx context.Context, skillUUID string) (SkillView, error) {
	if !id.Valid(skillUUID) {
		return SkillView{}, fault.New(fault.Invalid, "Skill 标识无效")
	}
	row, err := s.repo.FindByUUID(ctx, skillUUID)
	if err != nil {
		return SkillView{}, err
	}
	return toSkillView(row, true), nil
}

// Upsert 按 (userUUID, name) 新建或更新当前用户的个人 Skill。
func (s *Service) Upsert(ctx context.Context, userUUID string, input UpsertInput) (SkillView, error) {
	if !id.Valid(userUUID) {
		return SkillView{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	name := strings.TrimSpace(input.Name)
	summary := strings.TrimSpace(input.Summary)
	content := strings.TrimSpace(input.Content)
	if name == "" || textinput.HasUnsafeCharacters(name) || utf8.RuneCountInString(name) > constants.UserSkillNameLimit {
		return SkillView{}, fault.New(fault.Invalid, fmt.Sprintf("Skill 名称不能为空且不能超过 %d 字", constants.UserSkillNameLimit))
	}
	if utf8.RuneCountInString(summary) > constants.UserSkillSummaryLimit {
		return SkillView{}, fault.New(fault.Invalid, fmt.Sprintf("Skill 简介不能超过 %d 字", constants.UserSkillSummaryLimit))
	}
	if utf8.RuneCountInString(content) > constants.UserSkillContentLimit {
		return SkillView{}, fault.New(fault.Invalid, fmt.Sprintf("Skill 正文不能超过 %d 字", constants.UserSkillContentLimit))
	}
	row, err := s.repo.Upsert(ctx, userUUID, name, summary, content)
	if err != nil {
		return SkillView{}, err
	}
	return toSkillView(row, true), nil
}

// Delete 软删除作者本人的一条 Skill；历史行动中保留名称兜底，不破坏已有记录。
func (s *Service) Delete(ctx context.Context, userUUID string, input DeleteInput) error {
	if !id.Valid(userUUID) {
		return fault.New(fault.Unauthenticated, "请先登录")
	}
	if !id.Valid(input.SkillUUID) {
		return fault.New(fault.Invalid, "Skill 标识无效")
	}
	return s.repo.SoftDelete(ctx, input.SkillUUID, userUUID)
}

func toSkillView(r Record, includeContent bool) SkillView {
	out := SkillView{
		UUID:       r.UUID,
		UserUUID:   r.UserUUID,
		Name:       r.Name,
		Summary:    r.Summary,
		Version:    r.Version,
		UsageCount: r.UsageCount,
		CreatedAt:  timezone.InChina(r.CreatedAt).Format(time.RFC3339),
		UpdatedAt:  timezone.InChina(r.UpdatedAt).Format(time.RFC3339),
	}
	if includeContent {
		out.Content = r.Content
	}
	return out
}
