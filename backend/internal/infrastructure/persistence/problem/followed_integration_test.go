package problem_test

import (
	"context"
	"os"
	"reflect"
	"strings"
	"testing"
	"time"

	appfollowing "github.com/singaurora/exec-graph/backend/internal/application/following"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	appnotification "github.com/singaurora/exec-graph/backend/internal/application/notification"
	appproblem "github.com/singaurora/exec-graph/backend/internal/application/problem"
	"github.com/singaurora/exec-graph/backend/internal/bootstrap/config"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/database"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/following"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/notification"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/problem"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

type integrationReviewer struct{ compliant bool }

func (*integrationReviewer) Model() string { return "test-reviewer" }
func (r *integrationReviewer) Review(context.Context, appproblem.SubmissionCandidate) (appproblem.ReviewDecision, error) {
	return appproblem.ReviewDecision{Compliant: r.compliant, BetterThanBest: r.compliant, Model: r.Model(), Summary: "测试评审", ReasoningMarkdown: "对照测试规则"}, nil
}

func TestFollowedProblemUpdates(t *testing.T) {
	if os.Getenv("EXEC_GRAPH_INTEGRATION") != "1" {
		t.Skip("显式启用后才连接真实 MySQL")
	}
	c, err := config.Load(config.Path())
	requireOK := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	requireOK(err)
	c.Database.Schema = "eg_topic_" + strings.ReplaceAll(id.New(), "-", "")
	requireOK(database.CreateSchema(c.Database))
	db, err := database.Open(c.Database)
	requireOK(err)
	t.Cleanup(func() {
		defer database.Close(db)
		if err := db.Exec("DROP DATABASE `" + c.Database.Schema + "`").Error; err != nil {
			t.Error(err)
		}
	})
	requireOK(db.AutoMigrate(&model.User{}, &model.UserCredential{}, &model.Graph{}, &model.GraphFollow{}, &model.UserFollow{},
		&model.GraphProblem{}, &model.ProblemAnswer{}, &model.ProblemFollow{}, &model.Notification{}, &model.IdempotencyRecord{},
		&model.ActionNode{}, &model.ActionReference{}, &model.DocumentVersion{}, &model.DocumentState{}))

	ctx := context.Background()
	createActor := func(name string) identity.Actor {
		t.Helper()
		actor := identity.Actor{UserID: id.New(), AuthVersion: 1}
		requireOK(db.Create(&model.User{UUID: actor.UserID, Name: name, IsTestAccount: true}).Error)
		now := time.Now().UTC()
		requireOK(db.Create(&model.UserCredential{UserUUID: actor.UserID, Email: actor.UserID + "@example.test", Password: "fixture", EmailVerifiedAt: now, PasswordChangedAt: now}).Error)
		return actor
	}
	author, reader, graphReader := createActor("作者"), createActor("话题读者"), createActor("图读者")
	graph := model.Graph{UUID: id.New(), OwnerUUID: author.UserID, Title: "测试图"}
	requireOK(db.Create(&graph).Error)
	p := model.GraphProblem{UUID: id.New(), GraphUUID: graph.UUID, AuthorUUID: author.UserID, Title: "测试话题", RuleText: "写出过程"}
	requireOK(db.Create(&p).Error)
	reviewer := &integrationReviewer{compliant: true}
	problems := appproblem.New(problem.New(db), reviewer)
	follows := appfollowing.New(following.New(db))
	notifications := appnotification.New(notification.New(db))
	feed := catalogue.New(db)
	set := func(actor identity.Actor, kind, target string, active bool) {
		t.Helper()
		source, err := follows.Set(ctx, actor, appfollowing.SetFollowingInput{Kind: kind, TargetID: target, Following: &active})
		requireOK(err)
		if kind == "problem" && (len(source.ProblemIDs) == 1) != active {
			t.Fatalf("关注状态错误: %+v", source)
		}
	}
	expressions := func(actor identity.Actor, expected ...string) {
		t.Helper()
		nodes, total, err := feed.FollowingResourceNodeIDs(ctx, actor.UserID, "expression", 0, 20)
		requireOK(err)
		if total != len(expected) || (total != 0 && !reflect.DeepEqual(nodes, expected)) {
			t.Fatalf("表达流结果 %v（%d），预期 %v", nodes, total, expected)
		}
	}
	createExpression := func(number uint32) string {
		t.Helper()
		code, err := id.NewNodeCode()
		requireOK(err)
		node := model.ActionNode{UUID: id.New(), Code: code, GraphUUID: graph.UUID, NodeNumber: number, AuthorUUID: author.UserID,
			Title: "行动", ExpressionTitle: "表达", ObjectiveMarkdown: "测试行动", NodeLevel: 1}
		requireOK(db.Create(&node).Error)
		version := model.DocumentVersion{UUID: id.New(), GraphUUID: graph.UUID, NodeUUID: node.UUID, Kind: "expression", RevisionNumber: 1,
			Mode: "update", ChangeKind: "initial", Markdown: "测试表达", ActorUUID: author.UserID}
		requireOK(db.Create(&version).Error)
		requireOK(db.Create(&model.DocumentState{GraphUUID: graph.UUID, NodeUUID: node.UUID, Kind: "expression", Mode: "update",
			LocalVersionUUID: &version.UUID, EffectiveVersionUUID: &version.UUID}).Error)
		return node.UUID
	}
	submit := func(node string) {
		t.Helper()
		_, err := problems.SubmitAnswer(ctx, author, id.New(), appproblem.SubmitAnswerInput{ProblemID: p.UUID, NodeID: node})
		requireOK(err)
	}
	topic := func() appproblem.FollowedProblemView {
		t.Helper()
		page, err := problems.ListFollowed(ctx, reader, 1, 20)
		requireOK(err)
		if len(page.Items) != 1 || page.Items[0].UUID != p.UUID {
			t.Fatalf("话题列表错误: %+v", page)
		}
		return page.Items[0]
	}

	set(graphReader, "graph", graph.UUID, true)
	submit(createExpression(1))
	set(reader, "problem", p.UUID, true)
	set(reader, "problem", p.UUID, true)
	expressions(reader)
	createExpression(2)
	reviewer.compliant = false
	submit(createExpression(3))
	expressions(reader)
	if update := topic(); update.LatestUpdateUUID != "" {
		t.Fatalf("历史回答或不合规回答不应产生新进展: %+v", update)
	}
	reviewer.compliant = true
	accepted := createExpression(4)
	submit(accepted)
	expressions(reader, accepted)
	expressions(graphReader)
	first := topic()
	if first.UnreadAnswerCount != 1 || !first.BestUpdated || first.RuleUpdated || first.LatestUpdateUUID == "" {
		t.Fatalf("新回答状态错误: %+v", first)
	}
	_, err = problems.Update(ctx, author, appproblem.UpdateInput{ProblemID: p.UUID, ExpectedVersion: 1, Title: p.Title, CitationRule: "open", RuleText: "补充参数"})
	requireOK(err)
	both := topic()
	if both.UnreadAnswerCount != 1 || !both.BestUpdated || !both.RuleUpdated || both.LatestUpdateUUID == first.LatestUpdateUUID {
		t.Fatalf("话题进展合并错误: %+v", both)
	}
	requireOK(notifications.ReadProblem(ctx, graphReader, appnotification.ReadProblemInput{ProblemUUID: p.UUID, ThroughNotificationUUID: both.LatestUpdateUUID}))
	if !topic().RuleUpdated {
		t.Fatal("其他账号无权标记当前账号的话题进展")
	}
	requireOK(notifications.ReadProblem(ctx, reader, appnotification.ReadProblemInput{ProblemUUID: p.UUID, ThroughNotificationUUID: first.LatestUpdateUUID}))
	if latest := topic(); latest.UnreadAnswerCount != 0 || !latest.RuleUpdated {
		t.Fatalf("稍后到达的规则更新应保留未读: %+v", latest)
	}
	for _, actor := range []identity.Actor{author, graphReader} {
		page, err := notifications.List(ctx, actor, "unread", 1, 20)
		requireOK(err)
		if page.UnreadCount != 0 {
			t.Fatalf("作者和仅关注图的用户应无通知: %+v", page)
		}
	}
	set(reader, "problem", p.UUID, false)
	expressions(reader)
	set(reader, "problem", p.UUID, true)
	if topic().LatestUpdateUUID != "" {
		t.Fatal("重新关注不应收到先前的通知")
	}
	expressions(reader)
}
