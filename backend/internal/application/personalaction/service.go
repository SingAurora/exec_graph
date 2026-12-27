package personalaction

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

const (
	maxActionTitleRunes    = constants.PersonalActionTitleLimit
	maxActionMarkdownRunes = constants.PersonalActionMarkdownLimit
	maxActionImages        = constants.PersonalActionImageLimit
	defaultActionPageSize  = 20

	// SortLatest 按最新记录时间排序。
	SortLatest = "latest"
	// SortSupports 按支撑的公开观点数量排序。
	SortSupports = "supports"
)

// Repository 定义个人行动库所需的数据访问能力。
type Repository interface {
	Create(ctx context.Context, record Record, images []ImageInput, skills []UsedSkillInput) (Record, error)
	Update(ctx context.Context, actionUUID, authorUUID, title, markdown string, expectedVersion uint32, images []ImageInput, skills []UsedSkillInput) (Record, error)
	SoftDelete(ctx context.Context, actionUUID, authorUUID string) error
	FindByUUID(ctx context.Context, actionUUID string) (Record, error)
	ListByAuthor(ctx context.Context, authorUUID, keyword, sort string, offset, limit int) ([]Record, int64, error)
	ListLinkedExpressions(ctx context.Context, actionUUID string) ([]LinkedExpressionSummary, error)
}

// Service 实现个人行动库业务规则。
type Service struct {
	repo Repository
}

// New 创建个人行动库应用服务。
func New(repo Repository) *Service {
	return &Service{repo: repo}
}

// Create 新建一条个人行动，无需绑定行动图。
func (s *Service) Create(ctx context.Context, authorUUID string, input CreateInput) (ActionView, error) {
	if !id.Valid(authorUUID) {
		return ActionView{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	title, markdown, images, err := validateContent(input.Title, input.Markdown, input.Images)
	if err != nil {
		return ActionView{}, err
	}
	skills, err := ValidateUsedSkills(input.Skills)
	if err != nil {
		return ActionView{}, err
	}
	now := timezone.InChina(time.Now())
	created, err := s.repo.Create(ctx, Record{
		UUID:       id.New(),
		AuthorUUID: authorUUID,
		Title:      title,
		Markdown:   markdown,
		Version:    1,
		CreatedAt:  now,
		UpdatedAt:  now,
	}, images, skills)
	if err != nil {
		return ActionView{}, err
	}
	return toView(created, nil), nil
}

// Update 修改作者本人的一条行动，使用版本检查防覆盖冲突。
func (s *Service) Update(ctx context.Context, authorUUID string, input UpdateInput) (ActionView, error) {
	if !id.Valid(authorUUID) {
		return ActionView{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	if !id.Valid(input.ActionUUID) {
		return ActionView{}, fault.New(fault.Invalid, "行动标识无效")
	}
	if input.Version == 0 {
		return ActionView{}, fault.New(fault.Invalid, "行动版本无效")
	}
	title, markdown, images, err := validateContent(input.Title, input.Markdown, input.Images)
	if err != nil {
		return ActionView{}, err
	}
	var skills []UsedSkillInput
	if input.Skills != nil {
		skills, err = ValidateUsedSkills(input.Skills)
		if err != nil {
			return ActionView{}, err
		}
	}
	updated, err := s.repo.Update(ctx, input.ActionUUID, authorUUID, title, markdown, input.Version, images, skills)
	if err != nil {
		return ActionView{}, err
	}
	return toView(updated, nil), nil
}

// Delete 逻辑删除作者本人的行动；已发布的表达不受影响，读取时自动忽略已删依据。
func (s *Service) Delete(ctx context.Context, authorUUID string, input DeleteInput) error {
	if !id.Valid(authorUUID) {
		return fault.New(fault.Unauthenticated, "请先登录")
	}
	if !id.Valid(input.ActionUUID) {
		return fault.New(fault.Invalid, "行动标识无效")
	}
	return s.repo.SoftDelete(ctx, input.ActionUUID, authorUUID)
}

// GetInfo 读取单条公开行动及其关联的公开表达摘要（兼容 UUID 与短编号 A<id>）。
func (s *Service) GetInfo(ctx context.Context, actionUUID string) (ActionView, error) {
	ref := strings.TrimSpace(actionUUID)
	if !id.ValidOrCode('A', ref) {
		return ActionView{}, fault.New(fault.Invalid, "行动标识无效")
	}
	record, err := s.repo.FindByUUID(ctx, ref)
	if err != nil {
		return ActionView{}, err
	}
	linked, err := s.repo.ListLinkedExpressions(ctx, record.UUID)
	if err != nil {
		return ActionView{}, err
	}
	return toView(record, linked), nil
}

// ListByAuthor 分页读取指定用户的公开行动库，支持关键词检索与排序（supports / latest）。
func (s *Service) ListByAuthor(ctx context.Context, authorUUID, keyword, sort string, page, pageSize int) (ActionPage, error) {
	if !id.Valid(authorUUID) {
		return ActionPage{}, fault.New(fault.Invalid, "用户标识无效")
	}
	normSort, err := normalizeActionSort(sort)
	if err != nil {
		return ActionPage{}, err
	}
	if page < 1 {
		page = 1
	}
	if pageSize <= 0 {
		pageSize = defaultActionPageSize
	}
	if pageSize > constants.MaxPageSize {
		pageSize = constants.MaxPageSize
	}
	offset := (page - 1) * pageSize
	records, total, err := s.repo.ListByAuthor(ctx, authorUUID, strings.TrimSpace(keyword), normSort, offset, pageSize)
	if err != nil {
		return ActionPage{}, err
	}
	items := make([]ActionView, 0, len(records))
	for _, record := range records {
		items = append(items, toView(record, nil))
	}
	return ActionPage{
		Items:    items,
		Page:     page,
		PageSize: pageSize,
		Total:    total,
		HasMore:  int64(offset+len(items)) < total,
	}, nil
}

func normalizeActionSort(raw string) (string, error) {
	sort := strings.TrimSpace(raw)
	if sort == "" {
		return SortLatest, nil
	}
	if sort != SortLatest && sort != SortSupports {
		return "", fault.New(fault.Invalid, "行动排序方式不合法")
	}
	return sort, nil
}

func validateContent(rawTitle, rawMarkdown string, rawImages []ImageInput) (string, string, []ImageInput, error) {
	title := strings.TrimSpace(rawTitle)
	if title == "" {
		return "", "", nil, fault.New(fault.Invalid, "请填写行动标题")
	}
	if textinput.HasUnsafeCharacters(title) {
		return "", "", nil, fault.New(fault.Invalid, "行动标题格式不合法")
	}
	if utf8.RuneCountInString(title) > maxActionTitleRunes {
		return "", "", nil, fault.New(fault.Invalid, fmt.Sprintf("行动标题不能超过 %d 字", maxActionTitleRunes))
	}
	markdown := strings.TrimSpace(rawMarkdown)
	if markdown == "" || utf8.RuneCountInString(markdown) > maxActionMarkdownRunes {
		return "", "", nil, fault.New(fault.Invalid, fmt.Sprintf("行动正文不能为空且不超过 %d 字", maxActionMarkdownRunes))
	}
	if len(rawImages) > maxActionImages {
		return "", "", nil, fault.New(fault.Invalid, fmt.Sprintf("单条行动最多附带 %d 张图片", maxActionImages))
	}
	images := make([]ImageInput, 0, len(rawImages))
	for _, img := range rawImages {
		asset := strings.TrimSpace(img.AssetUUID)
		ext := strings.TrimSpace(img.ExternalURL)
		if (asset == "" && ext == "") || (asset != "" && ext != "") {
			return "", "", nil, fault.New(fault.Invalid, "图片必须指定站内资产或外链地址之一")
		}
		if asset != "" && !id.Valid(asset) {
			return "", "", nil, fault.New(fault.Invalid, "图片资产标识无效")
		}
		images = append(images, ImageInput{AssetUUID: asset, ExternalURL: ext, AltText: strings.TrimSpace(img.AltText)})
	}
	return title, markdown, images, nil
}

// ValidateUsedSkills 校验并规范化行动关联的 Skill 列表（按名称去重，限制条数与字数上限）。
func ValidateUsedSkills(raw []UsedSkillInput) ([]UsedSkillInput, error) {
	if len(raw) == 0 {
		return []UsedSkillInput{}, nil
	}
	if len(raw) > constants.ActionMaxSkills {
		return nil, fault.New(fault.Invalid, fmt.Sprintf("单条行动最多关联 %d 个 Skill", constants.ActionMaxSkills))
	}
	seen := make(map[string]struct{}, len(raw))
	out := make([]UsedSkillInput, 0, len(raw))
	for _, item := range raw {
		name := strings.TrimSpace(item.Name)
		if name == "" || textinput.HasUnsafeCharacters(name) || utf8.RuneCountInString(name) > constants.UserSkillNameLimit {
			return nil, fault.New(fault.Invalid, fmt.Sprintf("Skill 名称不能为空且不能超过 %d 字", constants.UserSkillNameLimit))
		}
		summary := strings.TrimSpace(item.Summary)
		if utf8.RuneCountInString(summary) > constants.UserSkillSummaryLimit {
			return nil, fault.New(fault.Invalid, fmt.Sprintf("Skill 简介不能超过 %d 字", constants.UserSkillSummaryLimit))
		}
		content := strings.TrimSpace(item.Content)
		if utf8.RuneCountInString(content) > constants.UserSkillContentLimit {
			return nil, fault.New(fault.Invalid, fmt.Sprintf("Skill 正文不能超过 %d 字", constants.UserSkillContentLimit))
		}
		if _, dup := seen[name]; dup {
			continue
		}
		seen[name] = struct{}{}
		out = append(out, UsedSkillInput{Name: name, Summary: summary, Content: content})
	}
	return out, nil
}

func toView(record Record, linked []LinkedExpressionSummary) ActionView {
	images := record.Images
	if images == nil {
		images = []ImageView{}
	}
	return ActionView{
		UUID:              record.UUID,
		Code:              record.Code,
		AuthorUUID:        record.AuthorUUID,
		Author:            record.Author,
		Title:             record.Title,
		Markdown:          record.Markdown,
		Images:            images,
		Skills:            record.Skills,
		ExpressionCount:   record.ExpressionCount,
		LinkedExpressions: linked,
		Version:           record.Version,
		CreatedAt:         timezone.InChina(record.CreatedAt).Format(time.RFC3339),
		UpdatedAt:         timezone.InChina(record.UpdatedAt).Format(time.RFC3339),
	}
}
