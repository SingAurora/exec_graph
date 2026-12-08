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
		case "expression_published":
			out.UnreadExpressionCount = row.Count
		case "citation_created":
			out.UnreadCitationCount = row.Count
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
		item := app.View{UUID: row.UUID, Type: row.Type, Read: row.ReadAt != nil, GraphUUID: row.GraphUUID, NodeUUID: row.NodeUUID, Title: row.Title, Excerpt: row.Excerpt, CreatedAt: timezone.InChina(row.CreatedAt)}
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
	return r.db.WithContext(ctx).Model(&model.Notification{}).Where("recipient_uuid = ? AND type = ? AND read_at IS NULL", recipient, notificationType).Update("read_at", time.Now().UTC()).Error
}

// WriteExpressionPublished 只向关注图的用户分发新表达通知；关注用户用于引用。
func WriteExpressionPublished(tx *gorm.DB, nodeID string) error {
	var node model.ActionNode
	if err := tx.Select("uuid", "graph_uuid", "expression_title", "objective_markdown").Where("uuid = ?", nodeID).Take(&node).Error; err != nil {
		return err
	}
	var state model.DocumentState
	if err := tx.Where("node_uuid = ? AND kind = ?", nodeID, "expression").Take(&state).Error; err != nil || state.EffectiveVersionUUID == nil {
		return nil
	}
	var version model.DocumentVersion
	if err := tx.Where("uuid = ?", *state.EffectiveVersionUUID).Take(&version).Error; err != nil {
		return err
	}
	if version.Mode != "update" || strings.TrimSpace(version.Markdown) == "" {
		return nil
	}
	recipients, err := recipientsFor(tx, node.GraphUUID)
	if err != nil {
		return err
	}
	title := strings.TrimSpace(node.ExpressionTitle)
	if title == "" {
		title = firstLine(version.Markdown)
	}
	dedupe := "expression:" + version.UUID
	for _, recipient := range recipients {
		if recipient == version.ActorUUID {
			continue
		}
		if err := create(tx, model.Notification{RecipientUUID: recipient, ActorUUID: version.ActorUUID, Type: "expression_published", GraphUUID: node.GraphUUID, NodeUUID: node.UUID, ExpressionVersionUUID: &version.UUID, Title: limit(title, 120), Excerpt: limit(excerpt(version.Markdown), 240), DedupeKey: dedupe}); err != nil {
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

func recipientsFor(tx *gorm.DB, graph string) ([]string, error) {
	var rows []struct{ UUID string }
	if err := tx.Raw("SELECT user_uuid AS uuid FROM graph_follows WHERE graph_uuid = ?", graph).Scan(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]string, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.UUID)
	}
	return out, nil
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

// WriteCitationsPublished 把一次新节点的引用通知给关注引用作者的用户。
func WriteCitationsPublished(tx *gorm.DB, nodeID string) error {
	var target model.ActionNode
	if err := tx.Select("uuid", "graph_uuid", "author_uuid").Where("uuid = ?", nodeID).Take(&target).Error; err != nil {
		return err
	}
	var refs []model.ActionReference
	if err := tx.Where("target_node_uuid = ? AND kind = 'citation'", nodeID).Order("id").Find(&refs).Error; err != nil {
		return err
	}
	if len(refs) == 0 {
		return nil
	}
	var recipients []string
	if err := tx.Raw("SELECT follower_uuid FROM user_follows WHERE followed_user_uuid = ?", target.AuthorUUID).Scan(&recipients).Error; err != nil {
		return err
	}
	for _, ref := range refs {
		var source model.ActionNode
		if err := tx.Select("uuid", "expression_title", "objective_markdown").Where("uuid = ?", ref.SourceNodeUUID).Take(&source).Error; err != nil {
			continue
		}
		title := strings.TrimSpace(source.ExpressionTitle)
		if title == "" {
			title = firstLine(source.ObjectiveMarkdown)
		}
		summary := ""
		if ref.Opinion != nil {
			summary = excerpt(*ref.Opinion)
		}
		if summary == "" {
			summary = excerpt(ref.Snapshot)
		}
		if title == "" {
			title = "引用了表达"
		}
		for _, recipient := range recipients {
			if recipient == target.AuthorUUID {
				continue
			}
			if err := create(tx, model.Notification{
				RecipientUUID: recipient, ActorUUID: target.AuthorUUID, Type: "citation_created",
				GraphUUID: target.GraphUUID, NodeUUID: target.UUID, SourceNodeUUID: &ref.SourceNodeUUID,
				Title: limit("引用："+title, 120), Excerpt: limit(summary, 240), DedupeKey: "citation:" + ref.UUID,
			}); err != nil {
				return err
			}
		}
	}
	return nil
}

// WriteProblemBestReplaced 当问题出现新一代最佳回答时通知原擂主（本人自刷不发）。
func WriteProblemBestReplaced(tx *gorm.DB, recipientID, actorID, graphID, problemID, nodeID, problemTitle, summary string, generation uint32) error {
	if recipientID == "" || recipientID == actorID {
		return nil
	}
	title := strings.TrimSpace(problemTitle)
	if title == "" {
		title = "问题最佳回答已更新"
	} else {
		title = "问题新最佳：" + title
	}
	return create(tx, model.Notification{
		RecipientUUID: recipientID,
		ActorUUID:     actorID,
		Type:          "problem_best_replaced",
		GraphUUID:     graphID,
		NodeUUID:      nodeID,
		ProblemUUID:   &problemID,
		Title:         limit(title, 120),
		Excerpt:       limit(strings.TrimSpace(summary), 240),
		DedupeKey:     fmt.Sprintf("problem_best:%s:%d", problemID, generation),
	})
}
