package bootstrap

import (
	"testing"

	appcomment "github.com/singaurora/exec-graph/backend/internal/application/comment"
	appfollowing "github.com/singaurora/exec-graph/backend/internal/application/following"
	applike "github.com/singaurora/exec-graph/backend/internal/application/like"
	appnotification "github.com/singaurora/exec-graph/backend/internal/application/notification"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	notificationstore "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/notification"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

// TestRealEngagementWrites 验证通知去重、跨用户已读权限、评论归属和点赞幂等。
func TestRealEngagementWrites(t *testing.T) {
	s := writeFixture(t)
	followerID := id.Demo("user", "jo")
	if followerID == id.Demo("user", "lin") {
		t.Fatal("测试用户配置重复")
	}
	// 找一条有有效表达的节点作为互动目标。
	var node model.ActionNode
	if err := s.deps.DB.Table("action_nodes AS n").
		Joins("JOIN action_document_states AS s ON s.node_uuid = n.uuid AND s.kind = 'expression'").
		Joins("JOIN action_document_versions AS v ON v.uuid = s.effective_version_uuid").
		Where("TRIM(v.markdown) <> ''").
		Take(&node).Error; err != nil {
		t.Fatal(err)
	}
	authorID := node.AuthorUUID
	if authorID == followerID {
		followerID = id.Demo("user", "lin")
	}
	follower, other := s.as(t, followerID), s.as(t, authorID)
	following := true
	follower.call(t, "POST", "following/set", appfollowing.SetFollowingInput{Kind: "graph", TargetID: node.GraphUUID, Following: &following}, 200, "")

	// 同一表达重复发布只应产生一条通知。
	if err := notificationstore.WriteExpressionPublished(s.deps.DB, node.UUID); err != nil {
		t.Fatal(err)
	}
	if err := notificationstore.WriteExpressionPublished(s.deps.DB, node.UUID); err != nil {
		t.Fatal(err)
	}
	page := decode[appnotification.Page](t, follower.call(t, "GET", "notifications/getList?filter=unread&page=1&pageSize=20", nil, 200, ""))
	if page.Total != 1 || page.UnreadCount != 1 || page.UnreadExpressionCount != 1 || page.UnreadAgreementCount != 0 {
		t.Fatalf("通知未按去重/类型统计: %+v", page)
	}
	notificationUUID := page.Items[0].UUID

	// 其他用户不能修改这条通知的已读状态。
	other.call(t, "POST", "notifications/set", appnotification.SetInput{NotificationUUID: notificationUUID, Read: true}, 404, "")
	follower.call(t, "POST", "notifications/set", appnotification.SetInput{NotificationUUID: notificationUUID, Read: true}, 200, "")
	afterRead := decode[appnotification.Page](t, follower.call(t, "GET", "notifications/getList?filter=unread&page=1&pageSize=20", nil, 200, ""))
	if afterRead.UnreadCount != 0 || afterRead.UnreadExpressionCount != 0 {
		t.Fatalf("已读回写没有生效: %+v", afterRead)
	}

	// 点赞重复设置保持幂等，取消后归零。
	first := decode[applike.View](t, follower.call(t, "POST", "likes/expression/set", applike.SetInput{ExpressionNodeUUID: node.UUID, Liked: true}, 200, ""))
	second := decode[applike.View](t, follower.call(t, "POST", "likes/expression/set", applike.SetInput{ExpressionNodeUUID: node.UUID, Liked: true}, 200, ""))
	if !first.Liked || first.Count != 1 || !second.Liked || second.Count != 1 {
		t.Fatalf("重复点赞不幂等: %+v %+v", first, second)
	}
	removed := decode[applike.View](t, follower.call(t, "POST", "likes/expression/set", applike.SetInput{ExpressionNodeUUID: node.UUID, Liked: false}, 200, ""))
	if removed.Liked || removed.Count != 0 {
		t.Fatalf("取消点赞失败: %+v", removed)
	}

	// 评论只能由作者删除，其他用户删除应返回不存在。
	created := decode[appcomment.CommentView](t, follower.call(t, "POST", "comments/expression/create", appcomment.CreateInput{ExpressionNodeUUID: node.UUID, Body: "  一条评论  "}, 200, ""))
	if created.Body != "一条评论" || !created.CanDelete {
		t.Fatalf("评论创建或归属不正确: %+v", created)
	}
	other.call(t, "POST", "comments/expression/delete", appcomment.DeleteInput{CommentUUID: created.UUID}, 409, "")
	follower.call(t, "POST", "comments/expression/delete", appcomment.DeleteInput{CommentUUID: created.UUID}, 200, "")

	// 未登录写入被拒绝。
	anon := writeClient{url: s.server.URL, http: follower.http}
	anon.call(t, "GET", "notifications/getList?filter=all&page=1&pageSize=20", nil, 401, "")
	anon.call(t, "POST", "comments/expression/create", appcomment.CreateInput{ExpressionNodeUUID: node.UUID, Body: "未登录"}, 401, "")
	anon.call(t, "POST", "likes/expression/set", applike.SetInput{ExpressionNodeUUID: node.UUID, Liked: true}, 401, "")

}
