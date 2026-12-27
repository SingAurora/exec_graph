package mcp

import (
	"context"
	"encoding/json"
	"fmt"
	"net/url"
	"strings"
	"time"
	"unicode/utf8"

	appcatalogue "github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	appexpression "github.com/singaurora/exec-graph/backend/internal/application/expression"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	appmedia "github.com/singaurora/exec-graph/backend/internal/application/media"
	apppersonalaction "github.com/singaurora/exec-graph/backend/internal/application/personalaction"
	appproblem "github.com/singaurora/exec-graph/backend/internal/application/problem"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
)

const (
	DraftKindAction     = "action"
	DraftKindExpression = "expression"
	DraftModeCreate     = "create"
	DraftModeUpdate     = "update"
)

// SaveActionDraftInput 保存或更新 MCP 个人行动草稿。
type SaveActionDraftInput struct {
	DraftUUID   string                             `json:"draftUuid,omitempty"`
	ActionUUID  string                             `json:"actionUuid,omitempty"`
	Version     uint32                             `json:"version,omitempty"`
	Title       string                             `json:"title"`
	Markdown    string                             `json:"markdown"`
	Images      []apppersonalaction.ImageInput     `json:"images,omitempty"`
	UsedSkills  []apppersonalaction.UsedSkillInput `json:"usedSkills,omitempty"`
	ClientModel string                             `json:"clientModel,omitempty"`
}

// SaveExpressionDraftInput 保存或更新 MCP 观点草稿。
type SaveExpressionDraftInput struct {
	DraftUUID           string                        `json:"draftUuid,omitempty"`
	ExpressionUUID      string                        `json:"expressionUuid,omitempty"`
	Version             uint32                        `json:"version,omitempty"`
	GraphUUID           string                        `json:"graphUuid"`
	Title               string                        `json:"title"`
	Markdown            string                        `json:"markdown"`
	ActionUUIDs         []string                      `json:"actionUuids,omitempty"`
	Citations           []appexpression.CitationInput `json:"citations,omitempty"`
	ProblemUUID         string                        `json:"problemUuid,omitempty"`
	ProblemRuleFeedback string                        `json:"problemRuleFeedback,omitempty"`
	ClientModel         string                        `json:"clientModel,omitempty"`
}

// StoredDraft 表示持久层草稿记录。
type StoredDraft struct {
	UUID        string
	UserUUID    string
	Kind        string
	Mode        string
	TargetUUID  *string
	GraphUUID   *string
	Title       string
	PayloadJSON string
	ClientModel string
	CreatedAt   time.Time
	UpdatedAt   time.Time
}

// DraftSummaryView 用于侧栏与草稿箱列表展示。
type DraftSummaryView struct {
	UUID          string                  `json:"uuid"`
	Kind          string                  `json:"kind"`
	Mode          string                  `json:"mode"`
	TargetUUID    string                  `json:"targetUuid,omitempty"`
	GraphUUID     string                  `json:"graphUuid,omitempty"`
	GraphTitle    string                  `json:"graphTitle,omitempty"`
	Title         string                  `json:"title"`
	Markdown      string                  `json:"markdown,omitempty"`
	Images        []DraftImagePreviewView `json:"images,omitempty"`
	EvidenceCount int                     `json:"evidenceCount,omitempty"`
	CitationCount int                     `json:"citationCount,omitempty"`
	ClientModel   string                  `json:"clientModel"`
	CreatedAt     string                  `json:"createdAt"`
	UpdatedAt     string                  `json:"updatedAt"`
}

// DraftImagePreviewView 为只读预览提供可渲染的图片 URL 与说明。
type DraftImagePreviewView struct {
	AssetUUID string `json:"assetUuid,omitempty"`
	URL       string `json:"url"`
	AltText   string `json:"altText,omitempty"`
}

// DraftActionPreviewView 为行动草稿提供 1:1 只读预览。
type DraftActionPreviewView struct {
	ActionUUID string                             `json:"actionUuid,omitempty"`
	Version    uint32                             `json:"version,omitempty"`
	Title      string                             `json:"title"`
	Markdown   string                             `json:"markdown"`
	Images     []DraftImagePreviewView            `json:"images"`
	UsedSkills []apppersonalaction.UsedSkillInput `json:"usedSkills,omitempty"`
}

// DraftCitationPreviewView 为观点草稿提供水合后的引文只读预览。
type DraftCitationPreviewView struct {
	SourceExpressionUUID string `json:"sourceExpressionUuid"`
	SourceTitle          string `json:"sourceTitle"`
	SourceAuthorName     string `json:"sourceAuthorName,omitempty"`
	SourceGraphUUID      string `json:"sourceGraphUuid,omitempty"`
	SourceGraphTitle     string `json:"sourceGraphTitle,omitempty"`
	Stance               string `json:"stance"`
	Opinion              string `json:"opinion"`
}

// DraftProblemPreviewView 为观点草稿提供水合后的关联问题与自核验预览。
type DraftProblemPreviewView struct {
	UUID         string `json:"uuid"`
	Title        string `json:"title"`
	RuleText     string `json:"ruleText"`
	RuleFeedback string `json:"ruleFeedback"`
}

// DraftExpressionPreviewView 为观点草稿提供 1:1 只读预览。
type DraftExpressionPreviewView struct {
	ExpressionUUID  string                         `json:"expressionUuid,omitempty"`
	Version         uint32                         `json:"version,omitempty"`
	GraphUUID       string                         `json:"graphUuid"`
	GraphTitle      string                         `json:"graphTitle"`
	Title           string                         `json:"title"`
	Markdown        string                         `json:"markdown"`
	EvidenceActions []apppersonalaction.ActionView `json:"evidenceActions"`
	Citations       []DraftCitationPreviewView     `json:"citations"`
	Problem         *DraftProblemPreviewView       `json:"problem,omitempty"`
}

// DraftDetailView 统一封装行动/观点草稿的 1:1 只读预览。
type DraftDetailView struct {
	DraftSummaryView
	Action     *DraftActionPreviewView     `json:"action,omitempty"`
	Expression *DraftExpressionPreviewView `json:"expression,omitempty"`
}

// PublishDraftResult 返回确认发布后的正式资源位置，便于前端直跳。
type PublishDraftResult struct {
	Kind      string `json:"kind"`
	Mode      string `json:"mode"`
	UUID      string `json:"uuid"`
	GraphUUID string `json:"graphUuid,omitempty"`
	Title     string `json:"title"`
}

// DraftRepository 定义 mcp_drafts 持久化契约。
type DraftRepository interface {
	Upsert(ctx context.Context, draft StoredDraft) (StoredDraft, error)
	FindByUUID(ctx context.Context, userUUID, draftUUID string) (StoredDraft, error)
	ListByUser(ctx context.Context, userUUID string) ([]StoredDraft, error)
	Delete(ctx context.Context, userUUID, draftUUID string) error
	DeleteAfterPublish(ctx context.Context, userUUID, draftUUID, targetType, targetUUID string) error
}

// DraftService 编排 MCP 待发布草稿的校验、水合只读预览与确认发布。
type DraftService struct {
	repo        DraftRepository
	catalogue   *appcatalogue.Service
	actions     *apppersonalaction.Service
	expressions *appexpression.Service
	problems    *appproblem.Service
	media       *appmedia.Service
}

// NewDraftService 创建 MCP 草稿服务。
func NewDraftService(
	repo DraftRepository,
	catalogue *appcatalogue.Service,
	actions *apppersonalaction.Service,
	expressions *appexpression.Service,
	problems *appproblem.Service,
	media *appmedia.Service,
) *DraftService {
	return &DraftService{
		repo:        repo,
		catalogue:   catalogue,
		actions:     actions,
		expressions: expressions,
		problems:    problems,
		media:       media,
	}
}

// SaveActionDraft 校验并将行动内容写入待发布草稿（新建或修订已有行动）。
func (s *DraftService) SaveActionDraft(ctx context.Context, actor identity.Actor, input SaveActionDraftInput) (DraftSummaryView, error) {
	if !id.Valid(actor.UserID) {
		return DraftSummaryView{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	title := strings.TrimSpace(input.Title)
	markdown := strings.TrimSpace(input.Markdown)
	if title == "" || utf8.RuneCountInString(title) > constants.PersonalActionTitleLimit {
		return DraftSummaryView{}, fault.New(fault.Invalid, fmt.Sprintf("行动标题不能为空且不能超过 %d 字", constants.PersonalActionTitleLimit))
	}
	if markdown == "" || utf8.RuneCountInString(markdown) > constants.PersonalActionMarkdownLimit {
		return DraftSummaryView{}, fault.New(fault.Invalid, fmt.Sprintf("行动正文不能为空且不能超过 %d 字", constants.PersonalActionMarkdownLimit))
	}
	if len(input.Images) > constants.PersonalActionImageLimit {
		return DraftSummaryView{}, fault.New(fault.Invalid, fmt.Sprintf("单条行动最多附带 %d 张图片", constants.PersonalActionImageLimit))
	}
	validatedSkills, err := apppersonalaction.ValidateUsedSkills(input.UsedSkills)
	if err != nil {
		return DraftSummaryView{}, err
	}
	input.UsedSkills = validatedSkills
	mode := DraftModeCreate
	var targetPtr *string
	actionUUID := strings.TrimSpace(input.ActionUUID)
	if actionUUID != "" {
		if !id.ValidOrCode('A', actionUUID) || input.Version == 0 {
			return DraftSummaryView{}, fault.New(fault.Invalid, "修订已有行动时必须提供合法的 actionUuid（或行动编号如 A12）与当前 version")
		}
		existing, err := s.actions.GetInfo(ctx, actionUUID)
		if err != nil {
			return DraftSummaryView{}, err
		}
		if existing.AuthorUUID != actor.UserID {
			return DraftSummaryView{}, fault.New(fault.Forbidden, "只能修订自己的行动记录")
		}
		actionUUID = existing.UUID
		input.ActionUUID = existing.UUID
		mode = DraftModeUpdate
		targetPtr = &actionUUID
	}
	draftUUID := strings.TrimSpace(input.DraftUUID)
	if draftUUID != "" {
		if !id.Valid(draftUUID) {
			return DraftSummaryView{}, fault.New(fault.Invalid, "草稿标识无效")
		}
		existingDraft, err := s.repo.FindByUUID(ctx, actor.UserID, draftUUID)
		if err != nil {
			return DraftSummaryView{}, err
		}
		if existingDraft.Kind != DraftKindAction {
			return DraftSummaryView{}, fault.New(fault.Invalid, "该草稿不是行动草稿，不能覆盖保存")
		}
	} else {
		draftUUID = id.New()
	}

	input.DraftUUID = draftUUID
	input.ActionUUID = actionUUID
	input.Title = title
	input.Markdown = markdown
	input.ClientModel = normalizeClientModel(input.ClientModel)
	payloadBytes, err := json.Marshal(input)
	if err != nil {
		return DraftSummaryView{}, err
	}
	now := timezone.InChina(time.Now())
	saved, err := s.repo.Upsert(ctx, StoredDraft{
		UUID:        draftUUID,
		UserUUID:    actor.UserID,
		Kind:        DraftKindAction,
		Mode:        mode,
		TargetUUID:  targetPtr,
		Title:       title,
		PayloadJSON: string(payloadBytes),
		ClientModel: input.ClientModel,
		CreatedAt:   now,
		UpdatedAt:   now,
	})
	if err != nil {
		return DraftSummaryView{}, err
	}
	return toDraftSummaryView(saved, ""), nil
}

// SaveExpressionDraft 校验并将观点内容写入待发布草稿（新建或修订已有观点）。
func (s *DraftService) SaveExpressionDraft(ctx context.Context, actor identity.Actor, input SaveExpressionDraftInput) (DraftSummaryView, error) {
	if !id.Valid(actor.UserID) {
		return DraftSummaryView{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	title := strings.TrimSpace(input.Title)
	markdown := strings.TrimSpace(input.Markdown)
	if title == "" || utf8.RuneCountInString(title) > constants.ExpressionMaxTitleRunes {
		return DraftSummaryView{}, fault.New(fault.Invalid, fmt.Sprintf("观点标题不能为空且不能超过 %d 字", constants.ExpressionMaxTitleRunes))
	}
	if markdown == "" || utf8.RuneCountInString(markdown) > constants.ExpressionMaxMarkdownRunes {
		return DraftSummaryView{}, fault.New(fault.Invalid, fmt.Sprintf("观点正文不能为空且不能超过 %d 字", constants.ExpressionMaxMarkdownRunes))
	}
	mode := DraftModeCreate
	var targetPtr *string
	exprUUID := strings.TrimSpace(input.ExpressionUUID)
	graphUUID := strings.TrimSpace(input.GraphUUID)
	if exprUUID != "" {
		if !id.ValidOrCode('E', exprUUID) || input.Version == 0 {
			return DraftSummaryView{}, fault.New(fault.Invalid, "修订已有观点时必须提供合法的 expressionUuid（或观点编号如 E38）与当前 version")
		}
		existing, err := s.expressions.GetInfo(ctx, exprUUID)
		if err != nil {
			return DraftSummaryView{}, err
		}
		if existing.AuthorUUID != actor.UserID {
			return DraftSummaryView{}, fault.New(fault.Forbidden, "只能修订自己的观点")
		}
		exprUUID = existing.UUID
		input.ExpressionUUID = existing.UUID
		if graphUUID == "" {
			graphUUID = existing.GraphUUID
		}
		mode = DraftModeUpdate
		targetPtr = &exprUUID
	}
	if !id.Valid(graphUUID) {
		return DraftSummaryView{}, fault.New(fault.Invalid, "引文图标识无效")
	}
	graph, err := s.catalogue.Graph(ctx, graphUUID)
	if err != nil {
		return DraftSummaryView{}, err
	}
	if len(input.ActionUUIDs) > constants.ExpressionMaxEvidenceActions {
		return DraftSummaryView{}, fault.New(fault.Invalid, fmt.Sprintf("单条观点最多关联 %d 条个人行动依据", constants.ExpressionMaxEvidenceActions))
	}
	for i, aid := range input.ActionUUIDs {
		act, err := s.actions.GetInfo(ctx, aid)
		if err != nil {
			return DraftSummaryView{}, err
		}
		if act.AuthorUUID != actor.UserID {
			return DraftSummaryView{}, fault.New(fault.Invalid, "只能选择本人行动库中的行动作为依据")
		}
		input.ActionUUIDs[i] = act.UUID
	}
	if len(input.Citations) > constants.ExpressionMaxCitations {
		return DraftSummaryView{}, fault.New(fault.Invalid, fmt.Sprintf("单条观点最多引用 %d 条观点", constants.ExpressionMaxCitations))
	}
	for i := range input.Citations {
		c := &input.Citations[i]
		src, err := s.expressions.GetInfo(ctx, c.SourceExpressionUUID)
		if err != nil {
			return DraftSummaryView{}, err
		}
		c.SourceExpressionUUID = src.UUID
		if exprUUID != "" && src.UUID == exprUUID {
			return DraftSummaryView{}, fault.New(fault.Invalid, "不能引用当前观点自身")
		}
		if src.AuthorUUID == actor.UserID {
			c.Stance = "adopt"
			c.Opinion = constants.SelfCitationFixedOpinion
		} else {
			c.Stance = strings.TrimSpace(c.Stance)
			c.Opinion = strings.TrimSpace(c.Opinion)
			if c.Stance != "adopt" && c.Stance != "doubt" && c.Stance != "reject" {
				return DraftSummaryView{}, fault.New(fault.Invalid, "引用立场只能是 adopt、doubt 或 reject")
			}
			if c.Opinion == "" || utf8.RuneCountInString(c.Opinion) > constants.ExpressionStanceOpinionLimit {
				return DraftSummaryView{}, fault.New(fault.Invalid, "引用理由不能为空且不能超过 256 字")
			}
		}
	}
	problemUUID := strings.TrimSpace(input.ProblemUUID)
	if problemUUID != "" {
		prob, err := s.problems.Get(ctx, problemUUID)
		if err != nil {
			return DraftSummaryView{}, err
		}
		if prob.GraphUUID != graphUUID {
			return DraftSummaryView{}, fault.New(fault.Invalid, "所选问题不属于目标引文图")
		}
		fb := strings.TrimSpace(input.ProblemRuleFeedback)
		if fb == "" || utf8.RuneCountInString(fb) > 1000 {
			return DraftSummaryView{}, fault.New(fault.Invalid, "关联问题时请由本地 AI 完成自核验并填写 1~1000 字的 problemRuleFeedback")
		}
		input.ProblemRuleFeedback = fb
	}

	draftUUID := strings.TrimSpace(input.DraftUUID)
	if draftUUID != "" {
		if !id.Valid(draftUUID) {
			return DraftSummaryView{}, fault.New(fault.Invalid, "草稿标识无效")
		}
		existingDraft, err := s.repo.FindByUUID(ctx, actor.UserID, draftUUID)
		if err != nil {
			return DraftSummaryView{}, err
		}
		if existingDraft.Kind != DraftKindExpression {
			return DraftSummaryView{}, fault.New(fault.Invalid, "该草稿不是观点草稿，不能覆盖保存")
		}
	} else {
		draftUUID = id.New()
	}

	if s.media != nil {
		allowed := []appmedia.OwnerRef{{Type: "draft", UUID: draftUUID}}
		if exprUUID != "" {
			allowed = append(allowed, appmedia.OwnerRef{Type: "expression", UUID: exprUUID})
		}
		markdown, err = s.media.PrepareOwnedMarkdown(ctx, actor, markdown, allowed...)
		if err != nil {
			return DraftSummaryView{}, err
		}
	}

	input.DraftUUID = draftUUID
	input.ExpressionUUID = exprUUID
	input.GraphUUID = graphUUID
	input.Title = title
	input.Markdown = markdown
	input.ProblemUUID = problemUUID
	input.ClientModel = normalizeClientModel(input.ClientModel)
	payloadBytes, err := json.Marshal(input)
	if err != nil {
		return DraftSummaryView{}, err
	}
	now := timezone.InChina(time.Now())
	gPtr := graphUUID
	saved, err := s.repo.Upsert(ctx, StoredDraft{
		UUID:        draftUUID,
		UserUUID:    actor.UserID,
		Kind:        DraftKindExpression,
		Mode:        mode,
		TargetUUID:  targetPtr,
		GraphUUID:   &gPtr,
		Title:       title,
		PayloadJSON: string(payloadBytes),
		ClientModel: input.ClientModel,
		CreatedAt:   now,
		UpdatedAt:   now,
	})
	if err != nil {
		return DraftSummaryView{}, err
	}
	return toDraftSummaryView(saved, graph.Title), nil
}

// ListDrafts 读取当前用户全部待发布 MCP 草稿列表。
func (s *DraftService) ListDrafts(ctx context.Context, actor identity.Actor) ([]DraftSummaryView, error) {
	if !id.Valid(actor.UserID) {
		return nil, fault.New(fault.Unauthenticated, "请先登录")
	}
	rows, err := s.repo.ListByUser(ctx, actor.UserID)
	if err != nil {
		return nil, err
	}
	graphTitleCache := map[string]string{}
	out := make([]DraftSummaryView, 0, len(rows))
	for _, row := range rows {
		gTitle := ""
		if row.GraphUUID != nil && *row.GraphUUID != "" {
			gid := *row.GraphUUID
			if cached, ok := graphTitleCache[gid]; ok {
				gTitle = cached
			} else if g, err := s.catalogue.Graph(ctx, gid); err == nil {
				gTitle = g.Title
				graphTitleCache[gid] = gTitle
			}
		}
		out = append(out, toDraftSummaryView(row, gTitle))
	}
	return out, nil
}

// GetDraft 读取并水合单条待发布草稿的 1:1 只读预览详情。
func (s *DraftService) GetDraft(ctx context.Context, actor identity.Actor, draftUUID string) (DraftDetailView, error) {
	if !id.Valid(actor.UserID) {
		return DraftDetailView{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	if !id.Valid(draftUUID) {
		return DraftDetailView{}, fault.New(fault.Invalid, "草稿标识无效")
	}
	row, err := s.repo.FindByUUID(ctx, actor.UserID, draftUUID)
	if err != nil {
		return DraftDetailView{}, err
	}
	switch row.Kind {
	case DraftKindAction:
		var payload SaveActionDraftInput
		if err := json.Unmarshal([]byte(row.PayloadJSON), &payload); err != nil {
			return DraftDetailView{}, fault.New(fault.Internal, "行动草稿内容损坏")
		}
		imgs := make([]DraftImagePreviewView, 0, len(payload.Images))
		for _, img := range payload.Images {
			imgURL := strings.TrimSpace(img.ExternalURL)
			if img.AssetUUID != "" {
				imgURL = "/api/commands/media/file?assetUuid=" + url.QueryEscape(img.AssetUUID)
			}
			imgs = append(imgs, DraftImagePreviewView{
				AssetUUID: img.AssetUUID,
				URL:       imgURL,
				AltText:   img.AltText,
			})
		}
		return DraftDetailView{
			DraftSummaryView: toDraftSummaryView(row, ""),
			Action: &DraftActionPreviewView{
				ActionUUID: payload.ActionUUID,
				Version:    payload.Version,
				Title:      payload.Title,
				Markdown:   payload.Markdown,
				Images:     imgs,
				UsedSkills: payload.UsedSkills,
			},
		}, nil

	case DraftKindExpression:
		var payload SaveExpressionDraftInput
		if err := json.Unmarshal([]byte(row.PayloadJSON), &payload); err != nil {
			return DraftDetailView{}, fault.New(fault.Internal, "观点草稿内容损坏")
		}
		graphTitle := ""
		if g, err := s.catalogue.Graph(ctx, payload.GraphUUID); err == nil {
			graphTitle = g.Title
		}
		evidences := make([]apppersonalaction.ActionView, 0, len(payload.ActionUUIDs))
		for _, aid := range payload.ActionUUIDs {
			if act, err := s.actions.GetInfo(ctx, aid); err == nil {
				evidences = append(evidences, act)
			}
		}
		cites := make([]DraftCitationPreviewView, 0, len(payload.Citations))
		for _, c := range payload.Citations {
			item := DraftCitationPreviewView{
				SourceExpressionUUID: c.SourceExpressionUUID,
				Stance:               c.Stance,
				Opinion:              c.Opinion,
			}
			if src, err := s.expressions.GetInfo(ctx, c.SourceExpressionUUID); err == nil {
				item.SourceTitle = src.Title
				item.SourceGraphUUID = src.GraphUUID
				item.SourceGraphTitle = src.GraphTitle
				if src.Author != nil {
					item.SourceAuthorName = src.Author.Name
				}
			}
			cites = append(cites, item)
		}
		var probView *DraftProblemPreviewView
		if payload.ProblemUUID != "" {
			if prob, err := s.problems.Get(ctx, payload.ProblemUUID); err == nil {
				probView = &DraftProblemPreviewView{
					UUID:         prob.UUID,
					Title:        prob.Title,
					RuleText:     prob.RuleText,
					RuleFeedback: payload.ProblemRuleFeedback,
				}
			}
		}
		return DraftDetailView{
			DraftSummaryView: toDraftSummaryView(row, graphTitle),
			Expression: &DraftExpressionPreviewView{
				ExpressionUUID:  payload.ExpressionUUID,
				Version:         payload.Version,
				GraphUUID:       payload.GraphUUID,
				GraphTitle:      graphTitle,
				Title:           payload.Title,
				Markdown:        payload.Markdown,
				EvidenceActions: evidences,
				Citations:       cites,
				Problem:         probView,
			},
		}, nil
	default:
		return DraftDetailView{}, fault.New(fault.Internal, "未知草稿类型")
	}
}

// DeleteDraft 删除指定的待发布草稿。
func (s *DraftService) DeleteDraft(ctx context.Context, actor identity.Actor, draftUUID string) error {
	if !id.Valid(actor.UserID) {
		return fault.New(fault.Unauthenticated, "请先登录")
	}
	if !id.Valid(draftUUID) {
		return fault.New(fault.Invalid, "草稿标识无效")
	}
	return s.repo.Delete(ctx, actor.UserID, draftUUID)
}

// PublishDraft 由用户在网页端确认后，将草稿正式发布为行动或观点，并移除该草稿。
func (s *DraftService) PublishDraft(ctx context.Context, actor identity.Actor, draftUUID string) (PublishDraftResult, error) {
	if !id.Valid(actor.UserID) {
		return PublishDraftResult{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	if !id.Valid(draftUUID) {
		return PublishDraftResult{}, fault.New(fault.Invalid, "草稿标识无效")
	}
	row, err := s.repo.FindByUUID(ctx, actor.UserID, draftUUID)
	if err != nil {
		return PublishDraftResult{}, err
	}
	switch row.Kind {
	case DraftKindAction:
		var payload SaveActionDraftInput
		if err := json.Unmarshal([]byte(row.PayloadJSON), &payload); err != nil {
			return PublishDraftResult{}, fault.New(fault.Internal, "行动草稿内容损坏")
		}
		var out apppersonalaction.ActionView
		if row.Mode == DraftModeUpdate && payload.ActionUUID != "" {
			out, err = s.actions.Update(ctx, actor.UserID, apppersonalaction.UpdateInput{
				ActionUUID: payload.ActionUUID,
				Version:    payload.Version,
				Title:      payload.Title,
				Markdown:   payload.Markdown,
				Images:     payload.Images,
				Skills:     payload.UsedSkills,
			})
		} else {
			out, err = s.actions.Create(ctx, actor.UserID, apppersonalaction.CreateInput{
				Title:    payload.Title,
				Markdown: payload.Markdown,
				Images:   payload.Images,
				Skills:   payload.UsedSkills,
			})
		}
		if err != nil {
			return PublishDraftResult{}, err
		}
		_ = s.repo.DeleteAfterPublish(ctx, actor.UserID, draftUUID, "action", out.UUID)
		return PublishDraftResult{
			Kind:  DraftKindAction,
			Mode:  row.Mode,
			UUID:  out.UUID,
			Title: out.Title,
		}, nil

	case DraftKindExpression:
		var payload SaveExpressionDraftInput
		if err := json.Unmarshal([]byte(row.PayloadJSON), &payload); err != nil {
			return PublishDraftResult{}, fault.New(fault.Internal, "观点草稿内容损坏")
		}
		var out appexpression.ExpressionView
		if row.Mode == DraftModeUpdate && payload.ExpressionUUID != "" {
			out, err = s.expressions.UpdateDirect(ctx, actor.UserID, appexpression.UpdateDirectInput{
				ExpressionUUID:      payload.ExpressionUUID,
				Version:             payload.Version,
				Title:               payload.Title,
				Markdown:            payload.Markdown,
				ActionUUIDs:         payload.ActionUUIDs,
				Citations:           payload.Citations,
				ProblemUUID:         payload.ProblemUUID,
				ProblemRuleFeedback: payload.ProblemRuleFeedback,
				ClientModel:         payload.ClientModel,
				SourceDraftUUID:     draftUUID,
			})
		} else {
			out, err = s.expressions.CreateDirect(ctx, actor.UserID, appexpression.CreateDirectInput{
				GraphUUID:           payload.GraphUUID,
				Title:               payload.Title,
				Markdown:            payload.Markdown,
				ActionUUIDs:         payload.ActionUUIDs,
				Citations:           payload.Citations,
				ProblemUUID:         payload.ProblemUUID,
				ProblemRuleFeedback: payload.ProblemRuleFeedback,
				ClientModel:         payload.ClientModel,
				SourceDraftUUID:     draftUUID,
			})
		}
		if err != nil {
			return PublishDraftResult{}, err
		}
		_ = s.repo.DeleteAfterPublish(ctx, actor.UserID, draftUUID, "expression", out.UUID)
		return PublishDraftResult{
			Kind:      DraftKindExpression,
			Mode:      row.Mode,
			UUID:      out.UUID,
			GraphUUID: out.GraphUUID,
			Title:     out.Title,
		}, nil
	default:
		return PublishDraftResult{}, fault.New(fault.Internal, "未知草稿类型")
	}
}

func normalizeClientModel(raw string) string {
	v := strings.TrimSpace(raw)
	if v == "" {
		return "unknown"
	}
	if utf8.RuneCountInString(v) > 64 {
		return string([]rune(v)[:64])
	}
	return v
}

func toDraftSummaryView(row StoredDraft, graphTitle string) DraftSummaryView {
	out := DraftSummaryView{
		UUID:        row.UUID,
		Kind:        row.Kind,
		Mode:        row.Mode,
		GraphTitle:  graphTitle,
		Title:       row.Title,
		ClientModel: row.ClientModel,
		CreatedAt:   timezone.InChina(row.CreatedAt).Format(time.RFC3339),
		UpdatedAt:   timezone.InChina(row.UpdatedAt).Format(time.RFC3339),
	}
	if row.TargetUUID != nil {
		out.TargetUUID = *row.TargetUUID
	}
	if row.GraphUUID != nil {
		out.GraphUUID = *row.GraphUUID
	}
	switch row.Kind {
	case DraftKindAction:
		var payload SaveActionDraftInput
		if err := json.Unmarshal([]byte(row.PayloadJSON), &payload); err == nil {
			out.Markdown = payload.Markdown
			if len(payload.Images) > 0 {
				imgs := make([]DraftImagePreviewView, 0, len(payload.Images))
				for _, img := range payload.Images {
					imgURL := strings.TrimSpace(img.ExternalURL)
					if img.AssetUUID != "" {
						imgURL = "/api/commands/media/file?assetUuid=" + url.QueryEscape(img.AssetUUID)
					}
					if imgURL == "" {
						continue
					}
					imgs = append(imgs, DraftImagePreviewView{
						AssetUUID: img.AssetUUID,
						URL:       imgURL,
						AltText:   img.AltText,
					})
				}
				out.Images = imgs
			}
		}
	case DraftKindExpression:
		var payload SaveExpressionDraftInput
		if err := json.Unmarshal([]byte(row.PayloadJSON), &payload); err == nil {
			out.Markdown = payload.Markdown
			out.EvidenceCount = len(payload.ActionUUIDs)
			out.CitationCount = len(payload.Citations)
		}
	}
	return out
}
