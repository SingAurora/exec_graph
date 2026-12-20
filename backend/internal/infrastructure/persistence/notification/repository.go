// Package notification 持久化关注通知并负责发布时 fan-out。
package notification

import (
	"context"
	"fmt"
	"strings"
	"time"

	appcatalogue "github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	app "github.com/singaurora/exec-graph/backend/internal/application/notification"
	mediacatalogue "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// Repository 提供通知读写。
type Repository struct{ db *gorm.DB }

// New 注入数据库。
func New(db *gorm.DB) *Repository { return &Repository{db: db} }

// List 读取当前用户的通知并返回未读总数。
func (r *Repository) List(ctx context.Context, recipient, filter string, page, size int) (app.Page, error) {
	out := app.Page{Items: []app.View{}, Page: page, PageSize: size}
	base := r.db.WithContext(ctx).Model(&model.Notification{}).Where("recipient_uuid = ?", recipient)
	if filter == "unread" {
		base = base.Where("read_at IS NULL")
	}
	if err := base.Count(&out.Total).Error; err != nil {
		return out, err
	}
	if err := r.db.WithContext(ctx).Model(&model.Notification{}).Where("recipient_uuid = ? AND read_at IS NULL", recipient).Count(&out.UnreadCount).Error; err != nil {
		return out, err
	}
	var unreadByType []struct {
		Type  string
		Count int64
	}
	if err := r.db.WithContext(ctx).Model(&model.Notification{}).Select("type, COUNT(*) AS count").Where("recipient_uuid = ? AND read_at IS NULL", recipient).Group("type").Scan(&unreadByType).Error; err != nil {
		return out, err
	}
	for _, row := range unreadByType {
		switch row.Type {
		case app.ExpressionPublished, app.ProblemAnswerAccepted:
			out.UnreadExpressionCount += row.Count
		case app.CitationCreated:
			out.UnreadCitationCount += row.Count
		}
	}
	var rows []model.Notification
	if err := base.Order("created_at DESC, id DESC").Offset((page - 1) * size).Limit(size).Find(&rows).Error; err != nil {
		return out, err
	}
	if len(rows) == 0 {
		return out, nil
	}
	actorIDs := make([]string, 0, len(rows))
	for _, row := range rows {
		actorIDs = append(actorIDs, row.ActorUUID)
	}
	var users []model.User
	if err := r.db.WithContext(ctx).Where("uuid IN ?", actorIDs).Find(&users).Error; err != nil {
		return out, err
	}
	byID := make(map[string]model.User, len(users))
	for _, user := range users {
		byID[user.UUID] = user
	}
	for _, row := range rows {
		item := app.View{UUID: row.UUID, Type: row.Type, Read: row.ReadAt != nil, GraphUUID: row.GraphUUID, Title: row.Title, Excerpt: row.Excerpt, CreatedAt: timezone.InChina(row.CreatedAt)}
		if row.NodeUUID != nil {
			item.NodeUUID = *row.NodeUUID
		}
		if row.ExpressionVersionUUID != nil {
			item.ExpressionVersionUUID = *row.ExpressionVersionUUID
		}
		if row.SourceNodeUUID != nil {
			item.SourceNodeUUID = *row.SourceNodeUUID
		}
		if row.ProblemUUID != nil {
			item.ProblemUUID = *row.ProblemUUID
		}
		if user := byID[row.ActorUUID]; user.UUID != "" {
			avatar := ""
			if value := mediacatalogue.MediaURL(user.AvatarAssetUUID); value != nil {
				avatar = *value
			}
			item.Actor = &appcatalogue.ProfileView{ID: user.UUID, Name: user.Name, Avatar: avatar}
		}
		out.Items = append(out.Items, item)
	}
	return out, nil
}

// SetRead 只更新当前用户自己的通知。
func (r *Repository) SetRead(ctx context.Context, recipient, notificationUUID string, read bool) error {
	var value any
	if read {
		value = time.Now().UTC()
	}
	result := r.db.WithContext(ctx).Model(&model.Notification{}).Where("uuid = ? AND recipient_uuid = ?", notificationUUID, recipient).Update("read_at", value)
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return fault.New(fault.NotFound, "通知不存在")
	}
	return nil
}

// ReadAll 将当前用户指定类型的未读通知标记为已读。
func (r *Repository) ReadAll(ctx context.Context, recipient, notificationType string) error {
	query := r.db.WithContext(ctx).Model(&model.Notification{}).Where("recipient_uuid = ? AND read_at IS NULL", recipient)
	if notificationType == app.ExpressionPublished || notificationType == app.ProblemAnswerAccepted {
		query = query.Where("type IN ?", []string{app.ExpressionPublished, app.ProblemAnswerAccepted})
	} else {
		query = query.Where("type = ?", notificationType)
	}
	return query.Update("read_at", time.Now().UTC()).Error
}

// ReadProblem 将当前接收者指定截止点及之前的话题更新标为已读。
func (r *Repository) ReadProblem(ctx context.Context, recipient string, input app.ReadProblemInput) error {
	db := r.db.WithContext(ctx)
	updates := []string{app.ProblemAnswerAccepted, app.ProblemRuleUpdated}
	var through model.Notification
	if err := db.Select("id").Where("uuid = ? AND recipient_uuid = ? AND problem_uuid = ? AND type IN ?",
		input.ThroughNotificationUUID, recipient, input.ProblemUUID, updates).Find(&through).Error; err != nil {
		return err
	}
	if through.ID == 0 {
		return nil
	}
	return db.Model(&model.Notification{}).Where("recipient_uuid = ? AND problem_uuid = ? AND type IN ? AND id <= ? AND read_at IS NULL",
		recipient, input.ProblemUUID, updates, through.ID).Update("read_at", time.Now().UTC()).Error
}

// WriteProblemAnswer 通知关注问题的其他用户有新有效回答。
func WriteProblemAnswer(tx *gorm.DB, problem model.GraphProblem, answer model.ProblemAnswer) error {
	return writeProblemUpdate(tx, problem, answer.AuthorUUID, model.Notification{
		Type: app.ProblemAnswerAccepted, NodeUUID: &answer.NodeUUID,
		Excerpt: limit(excerpt(answer.ExpressionSnapshot), 240), DedupeKey: "expr:" + answer.NodeUUID,
	})
}

// WriteProblemRule 通知关注话题的其他用户规则已更新。
func WriteProblemRule(tx *gorm.DB, problem model.GraphProblem, title string, version uint32) error {
	problem.Title = title
	return writeProblemUpdate(tx, problem, problem.AuthorUUID, model.Notification{
		Type: app.ProblemRuleUpdated, DedupeKey: fmt.Sprintf("problem_rule:%s:%d", problem.UUID, version),
	})
}

func writeProblemUpdate(tx *gorm.DB, problem model.GraphProblem, actor string, update model.Notification) error {
	var recipients []string
	if err := tx.Model(&model.ProblemFollow{}).Where("problem_uuid = ? AND user_uuid <> ?", problem.UUID, actor).Pluck("user_uuid", &recipients).Error; err != nil {
		return err
	}
	update.ActorUUID = actor
	update.ProblemUUID = &problem.UUID
	update.GraphUUID = problem.GraphUUID
	update.Title = problem.Title
	for _, recipient := range recipients {
		update.RecipientUUID = recipient
		if err := create(tx, update); err != nil {
			return err
		}
	}
	return nil
}

func create(tx *gorm.DB, row model.Notification) error {
	row.UUID = id.New()
	row.CreatedAt = time.Now().UTC()
	return tx.Clauses(clause.OnConflict{Columns: []clause.Column{{Name: "recipient_uuid"}, {Name: "dedupe_key"}}, DoNothing: true}).Create(&row).Error
}

func firstLine(markdown string) string {
	for _, line := range strings.Split(markdown, "\n") {
		line = strings.TrimSpace(strings.TrimLeft(line, "#"))
		line = strings.Trim(line, "*_` ")
		if line != "" {
			return line
		}
	}
	return ""
}

func excerpt(markdown string) string {
	line := firstLine(markdown)
	return line
}

func limit(value string, max int) string {
	runes := []rune(value)
	if len(runes) > max {
		runes = runes[:max]
	}
	return string(runes)
}

// WriteExpressionPublished 通知关注作者或关注引文图的用户有新观点发布；使用与问题回答一致的去重键避免重复红点。
func WriteExpressionPublished(tx *gorm.DB, expr model.Expression) error {
	var userFollowers []string
	if err := tx.Model(&model.UserFollow{}).
		Where("followed_user_uuid = ? AND follower_uuid <> ?", expr.AuthorUUID, expr.AuthorUUID).
		Pluck("follower_uuid", &userFollowers).Error; err != nil {
		return err
	}
	var graphFollowers []string
	if err := tx.Model(&model.GraphFollow{}).
		Where("graph_uuid = ? AND user_uuid <> ?", expr.GraphUUID, expr.AuthorUUID).
		Pluck("user_uuid", &graphFollowers).Error; err != nil {
		return err
	}
	recipients := uniqueRecipientIDs(expr.AuthorUUID, userFollowers, graphFollowers)
	if len(recipients) == 0 {
		return nil
	}
	title := strings.TrimSpace(expr.Title)
	if title == "" {
		title = firstLine(expr.Markdown)
	}
	if title == "" {
		title = "发布了新观点"
	}
	nodeID := expr.UUID
	summary := excerpt(expr.Markdown)
	for _, recipient := range recipients {
		if err := create(tx, model.Notification{
			RecipientUUID: recipient,
			ActorUUID:     expr.AuthorUUID,
			Type:          app.ExpressionPublished,
			GraphUUID:     expr.GraphUUID,
			NodeUUID:      &nodeID,
			Title:         limit(title, 120),
			Excerpt:       limit(summary, 240),
			DedupeKey:     "expr:" + expr.UUID,
		}); err != nil {
			return err
		}
	}
	return nil
}

// WriteExpressionCitations 将观点发出的引用通知给：① 被引用观点的作者（无论是否互关）；② 关注引用方作者的用户（跳过自引）。
func WriteExpressionCitations(tx *gorm.DB, expr model.Expression, cites []model.ExpressionCitation) error {
	if len(cites) == 0 {
		return nil
	}
	sourceIDs := make([]string, 0, len(cites))
	seenSrc := make(map[string]struct{}, len(cites))
	for _, cite := range cites {
		if _, ok := seenSrc[cite.SourceExpressionUUID]; !ok {
			seenSrc[cite.SourceExpressionUUID] = struct{}{}
			sourceIDs = append(sourceIDs, cite.SourceExpressionUUID)
		}
	}
	var sources []model.Expression
	if err := tx.Select("uuid", "author_uuid", "title", "markdown").
		Where("uuid IN ? AND deleted_at IS NULL", sourceIDs).
		Find(&sources).Error; err != nil {
		return err
	}
	sourceByID := make(map[string]model.Expression, len(sources))
	for _, src := range sources {
		sourceByID[src.UUID] = src
	}
	var followers []string
	if err := tx.Model(&model.UserFollow{}).
		Where("followed_user_uuid = ? AND follower_uuid <> ?", expr.AuthorUUID, expr.AuthorUUID).
		Pluck("follower_uuid", &followers).Error; err != nil {
		return err
	}
	nodeID := expr.UUID
	for _, cite := range cites {
		src, ok := sourceByID[cite.SourceExpressionUUID]
		if !ok || src.AuthorUUID == expr.AuthorUUID {
			continue
		}
		recipients := uniqueRecipientIDs(expr.AuthorUUID, []string{src.AuthorUUID}, followers)
		if len(recipients) == 0 {
			continue
		}
		srcTitle := strings.TrimSpace(src.Title)
		if srcTitle == "" {
			srcTitle = firstLine(src.Markdown)
		}
		if srcTitle == "" {
			srcTitle = "引用了观点"
		}
		summary := strings.TrimSpace(cite.Opinion)
		if summary == "" {
			summary = excerpt(src.Markdown)
		}
		sourceNodeID := cite.SourceExpressionUUID
		dedupeKey := "citation:" + expr.UUID + ":" + cite.SourceExpressionUUID
		for _, recipient := range recipients {
			if err := create(tx, model.Notification{
				RecipientUUID:  recipient,
				ActorUUID:      expr.AuthorUUID,
				Type:           app.CitationCreated,
				GraphUUID:      expr.GraphUUID,
				NodeUUID:       &nodeID,
				SourceNodeUUID: &sourceNodeID,
				Title:          limit("引用："+srcTitle, 120),
				Excerpt:        limit(summary, 240),
				DedupeKey:      dedupeKey,
			}); err != nil {
				return err
			}
		}
	}
	return nil
}

func uniqueRecipientIDs(exclude string, groups ...[]string) []string {
	seen := make(map[string]struct{})
	var out []string
	for _, group := range groups {
		for _, id := range group {
			if id == "" || id == exclude {
				continue
			}
			if _, ok := seen[id]; ok {
				continue
			}
			seen[id] = struct{}{}
			out = append(out, id)
		}
	}
	return out
}
