// Package expression 实现论文式表达、三前提关联与 AI 推理对话的 GORM 持久化仓储。
package expression

import (
	"context"
	"encoding/json"
	"errors"
	"net/url"
	"strings"
	"time"

	app "github.com/singaurora/exec-graph/backend/internal/application/expression"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
	"gorm.io/gorm"
)

// Repository 持有 GORM 数据库句柄。
type Repository struct {
	db *gorm.DB
}

// New 创建表达持久化仓储。
func New(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

// FindGraphMeta 读取未删除图的基础信息与表达规范提示词。
func (r *Repository) FindGraphMeta(ctx context.Context, graphUUID string) (app.GraphMeta, error) {
	var row model.Graph
	if err := r.db.WithContext(ctx).Where("uuid = ? AND deleted_at IS NULL", graphUUID).First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return app.GraphMeta{}, fault.New(fault.NotFound, "引文图不存在")
		}
		return app.GraphMeta{}, err
	}
	return app.GraphMeta{
		UUID:             row.UUID,
		Title:            row.Title,
		Description:      row.Description,
		ExpressionPrompt: row.ExpressionPrompt,
	}, nil
}

// FindProblemByUUID 读取指定图下的问题标题与 Markdown 规则作为推理与合规核验前提。
func (r *Repository) FindProblemByUUID(ctx context.Context, graphUUID, problemUUID string) (app.ProblemPremise, error) {
	var row model.GraphProblem
	if err := r.db.WithContext(ctx).Where("uuid = ? AND graph_uuid = ?", problemUUID, graphUUID).First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return app.ProblemPremise{}, fault.New(fault.NotFound, "所选问题不存在或不属于当前引文图")
		}
		return app.ProblemPremise{}, err
	}
	return app.ProblemPremise{
		UUID:      row.UUID,
		GraphUUID: row.GraphUUID,
		Kind:      row.Kind,
		Title:     row.Title,
		RuleText:  row.RuleText,
	}, nil
}

// FindActionsByUUIDs 批量读取本人未删除的个人行动作为前提，保持入参顺序。
func (r *Repository) FindActionsByUUIDs(ctx context.Context, authorUUID string, uuids []string) ([]app.ActionPremise, error) {
	if len(uuids) == 0 {
		return nil, nil
	}
	var rows []model.PersonalAction
	if err := r.db.WithContext(ctx).
		Where("author_uuid = ? AND uuid IN ? AND deleted_at IS NULL", authorUUID, uuids).
		Find(&rows).Error; err != nil {
		return nil, err
	}
	byID := make(map[string]model.PersonalAction, len(rows))
	for _, row := range rows {
		byID[row.UUID] = row
	}
	out := make([]app.ActionPremise, 0, len(rows))
	for _, u := range uuids {
		row, ok := byID[u]
		if !ok {
			continue
		}
		out = append(out, app.ActionPremise{
			UUID:       row.UUID,
			AuthorUUID: row.AuthorUUID,
			Title:      row.Title,
			Markdown:   row.Markdown,
			CreatedAt:  row.CreatedAt,
		})
	}
	return out, nil
}

// FindExpressionsByUUIDs 批量读取未删除且所属引文图有效的表达作为引用前提（支持同图与跨图引用）。
func (r *Repository) FindExpressionsByUUIDs(ctx context.Context, uuids []string) ([]app.CitationPremise, error) {
	if len(uuids) == 0 {
		return nil, nil
	}
	var rows []model.Expression
	if err := r.db.WithContext(ctx).
		Table("expressions AS e").
		Select("e.*").
		Joins("INNER JOIN graphs AS g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL").
		Where("e.uuid IN ? AND e.deleted_at IS NULL", uuids).
		Find(&rows).Error; err != nil {
		return nil, err
	}
	authorSet := map[string]struct{}{}
	graphSet := map[string]struct{}{}
	for _, row := range rows {
		authorSet[row.AuthorUUID] = struct{}{}
		graphSet[row.GraphUUID] = struct{}{}
	}
	authorIDs := make([]string, 0, len(authorSet))
	for a := range authorSet {
		authorIDs = append(authorIDs, a)
	}
	var users []model.User
	if len(authorIDs) > 0 {
		if err := r.db.WithContext(ctx).Where("uuid IN ?", authorIDs).Find(&users).Error; err != nil {
			return nil, err
		}
	}
	nameMap := make(map[string]string, len(users))
	for _, u := range users {
		nameMap[u.UUID] = u.Name
	}
	graphTitles, err := r.loadGraphTitles(ctx, mapKeys(graphSet))
	if err != nil {
		return nil, err
	}
	out := make([]app.CitationPremise, 0, len(rows))
	for _, row := range rows {
		out = append(out, app.CitationPremise{
			UUID:       row.UUID,
			GraphUUID:  row.GraphUUID,
			GraphTitle: graphTitles[row.GraphUUID],
			AuthorUUID: row.AuthorUUID,
			AuthorName: nameMap[row.AuthorUUID],
			Title:      row.Title,
			Markdown:   row.Markdown,
		})
	}
	return out, nil
}

// HasCitationPath 按层批量 BFS 全局检查是否存在从 fromExprUUID 到 toExprUUID 的反向可达路径，防止同图或跨图形成循环引用，避免全表扫描。
func (r *Repository) HasCitationPath(ctx context.Context, fromExprUUID, toExprUUID string) (bool, error) {
	if fromExprUUID == toExprUUID {
		return true, nil
	}
	// 边方向：source 被 target 引用；若要新增 to -> from 引用，需沿 source -> target 从 from 出发逐层检查能否到达 to。
	visited := map[string]bool{fromExprUUID: true}
	frontier := []string{fromExprUUID}
	for len(frontier) > 0 {
		var nextIDs []string
		if err := r.db.WithContext(ctx).
			Table("expression_citations AS ec").
			Distinct("ec.target_expression_uuid").
			Joins("INNER JOIN expressions AS te ON te.uuid = ec.target_expression_uuid AND te.deleted_at IS NULL").
			Where("ec.source_expression_uuid IN ?", frontier).
			Pluck("ec.target_expression_uuid", &nextIDs).Error; err != nil {
			return false, err
		}
		var nextFrontier []string
		for _, next := range nextIDs {
			if next == toExprUUID {
				return true, nil
			}
			if !visited[next] {
				visited[next] = true
				nextFrontier = append(nextFrontier, next)
			}
		}
		frontier = nextFrontier
	}
	return false, nil
}

// LoadConversationMessages 校验归属后只读加载对话历史消息，供草稿恢复使用（不存在返回 NotFound）。
func (r *Repository) LoadConversationMessages(ctx context.Context, graphUUID, ownerUUID, conversationUUID string) ([]app.StoredMessage, error) {
	var conv model.ExpressionConversation
	if err := r.db.WithContext(ctx).Where("uuid = ?", conversationUUID).First(&conv).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, fault.New(fault.NotFound, "推理对话不存在")
		}
		return nil, err
	}
	if conv.OwnerUUID != ownerUUID || conv.GraphUUID != graphUUID {
		return nil, fault.New(fault.Forbidden, "无权访问该推理对话")
	}
	return r.loadMessages(ctx, conv.UUID, false)
}

// EnsureConversation 获取或新建作者在本图下的推理对话，并返回历史消息。
func (r *Repository) EnsureConversation(ctx context.Context, graphUUID, ownerUUID, conversationUUID string, expressionUUID *string) (string, []app.StoredMessage, error) {
	if conversationUUID != "" {
		var conv model.ExpressionConversation
		if err := r.db.WithContext(ctx).Where("uuid = ?", conversationUUID).First(&conv).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return "", nil, fault.New(fault.NotFound, "推理对话不存在")
			}
			return "", nil, err
		}
		if conv.OwnerUUID != ownerUUID || conv.GraphUUID != graphUUID {
			return "", nil, fault.New(fault.Forbidden, "无权使用该推理对话")
		}
		msgs, err := r.loadMessages(ctx, conv.UUID, false)
		return conv.UUID, msgs, err
	}
	now := timezone.InChina(time.Now())
	conv := model.ExpressionConversation{
		UUID:                id.New(),
		GraphUUID:           graphUUID,
		OwnerUUID:           ownerUUID,
		ExpressionUUID:      expressionUUID,
		NextMessageSequence: 1,
		Version:             1,
		CreatedAt:           now,
		UpdatedAt:           now,
	}
	if err := r.db.WithContext(ctx).Create(&conv).Error; err != nil {
		return "", nil, err
	}
	return conv.UUID, []app.StoredMessage{}, nil
}

// FindGeneration 读取单条 AI 生成记录。
func (r *Repository) FindGeneration(ctx context.Context, generationUUID string) (app.StoredGeneration, error) {
	var row model.ExpressionGeneration
	if err := r.db.WithContext(ctx).Where("uuid = ?", generationUUID).First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return app.StoredGeneration{}, fault.New(fault.NotFound, "生成记录不存在")
		}
		return app.StoredGeneration{}, err
	}
	return toStoredGeneration(row), nil
}

// FindLatestDraftGeneration 读取当前会话最近一条已成功产出正文且尚未确认发布的草稿记录。
func (r *Repository) FindLatestDraftGeneration(ctx context.Context, conversationUUID string) (*app.StoredGeneration, error) {
	if strings.TrimSpace(conversationUUID) == "" {
		return nil, nil
	}
	var row model.ExpressionGeneration
	err := r.db.WithContext(ctx).
		Where("conversation_uuid = ? AND status = 'succeeded' AND generated_markdown <> '' AND confirmed_at IS NULL", conversationUUID).
		Order("id DESC").
		First(&row).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	gen := toStoredGeneration(row)
	return &gen, nil
}

func toStoredGeneration(row model.ExpressionGeneration) app.StoredGeneration {
	var actionIDs []string
	_ = json.Unmarshal([]byte(row.ActionUUIDsJSON), &actionIDs)
	var cites []app.CitationInput
	_ = json.Unmarshal([]byte(row.CitationsJSON), &cites)
	return app.StoredGeneration{
		UUID:                 row.UUID,
		ConversationUUID:     row.ConversationUUID,
		GraphUUID:            row.GraphUUID,
		ExpressionUUID:       row.ExpressionUUID,
		RequestedByUUID:      row.RequestedByUUID,
		RequestKey:           row.RequestKey,
		Status:               row.Status,
		InputThroughSequence: row.InputThroughSequence,
		ActionUUIDs:          actionIDs,
		Citations:            cites,
		ProblemUUID:          row.ProblemUUID,
		ProblemRuleSatisfied: row.ProblemRuleSatisfied,
		ProblemRuleFeedback:  row.ProblemRuleFeedback,
		GraphPromptFeedback:  row.GraphPromptFeedback,
		Model:                row.Model,
		GeneratedTitle:       row.GeneratedTitle,
		GeneratedMarkdown:    row.GeneratedMarkdown,
		ConfirmedAt:          row.ConfirmedAt,
	}
}

func mediaURL(assetUUID string) string {
	return "/api/commands/media/file?assetUuid=" + url.QueryEscape(assetUUID)
}

func searchTerms(raw string) []string {
	fields := strings.Fields(strings.ToLower(strings.TrimSpace(raw)))
	if len(fields) == 0 {
		return nil
	}
	seen := make(map[string]struct{}, len(fields))
	out := make([]string, 0, len(fields))
	for _, f := range fields {
		if _, ok := seen[f]; ok {
			continue
		}
		seen[f] = struct{}{}
		out = append(out, f)
		if len(out) >= 8 {
			break
		}
	}
	return out
}

func escapeLike(value string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(value)
}
