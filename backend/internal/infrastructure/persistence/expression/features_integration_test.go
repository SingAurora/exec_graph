package expression_test

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/bootstrap/config"
	cataloguepersist "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/database"
	expressionpersist "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/expression"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

func TestExpressionTagsCrossGraphToolsAndUserGraphIntegration(t *testing.T) {
	if os.Getenv("EXEC_GRAPH_INTEGRATION") != "1" {
		t.Skip("显式启用 EXEC_GRAPH_INTEGRATION=1 后才连接真实 MySQL")
	}
	cfgPath := strings.TrimSpace(os.Getenv("EXEC_GRAPH_CONFIG"))
	if cfgPath == "" {
		cfgPath = config.Path()
	}
	c, err := config.Load(cfgPath)
	requireOK := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	requireOK(err)
	c.Database.Schema = "eg_feat_" + strings.ReplaceAll(id.New(), "-", "")
	requireOK(database.CreateSchema(c.Database))
	db, err := database.Open(c.Database)
	requireOK(err)
	t.Cleanup(func() {
		defer database.Close(db)
		if err := db.Exec("DROP DATABASE `" + c.Database.Schema + "`").Error; err != nil {
			t.Error(err)
		}
	})
	requireOK(db.AutoMigrate(
		&model.User{},
		&model.Graph{},
		&model.PersonalAction{},
		&model.Expression{},
		&model.ExpressionAction{},
		&model.ExpressionCitation{},
		&model.ExpressionTag{},
		&model.ExpressionGeneration{},
		&model.GraphProblem{},
		&model.ProblemAnswer{},
	))

	ctx := context.Background()
	now := time.Now().UTC()

	aliceID, bobID, carolID := id.New(), id.New(), id.New()
	requireOK(db.Create(&model.User{UUID: aliceID, Name: "爱丽丝", BiographyMarkdown: "专注控温实测", IsTestAccount: true}).Error)
	requireOK(db.Create(&model.User{UUID: bobID, Name: "鲍勃", BiographyMarkdown: "手冲与番茄面爱好者", IsTestAccount: true}).Error)
	requireOK(db.Create(&model.User{UUID: carolID, Name: "卡罗尔", BiographyMarkdown: "只发原创观点", IsTestAccount: true}).Error)

	graphA, graphB, graphC := id.New(), id.New(), id.New()
	requireOK(db.Create(&model.Graph{UUID: graphA, OwnerUUID: aliceID, Title: "番茄面复盘"}).Error)
	requireOK(db.Create(&model.Graph{UUID: graphB, OwnerUUID: bobID, Title: "手冲咖啡实验"}).Error)
	requireOK(db.Create(&model.Graph{UUID: graphC, OwnerUUID: carolID, Title: "厨房控火指南"}).Error)

	actAlice, actBob := id.New(), id.New()
	requireOK(db.Create(&model.PersonalAction{UUID: actAlice, AuthorUUID: aliceID, Title: "半勺番茄膏实测", Markdown: "中小火熬 3 分钟出沙", CreatedAt: now}).Error)
	requireOK(db.Create(&model.PersonalAction{UUID: actBob, AuthorUUID: bobID, Title: "鲍勃私密行动", Markdown: "不应对爱丽丝可见", CreatedAt: now}).Error)

	eA1, eB1, eC1, eA2 := id.New(), id.New(), id.New(), id.New()
	requireOK(db.Create(&model.Expression{UUID: eA1, GraphUUID: graphA, AuthorUUID: aliceID, Title: "小火慢炒出沙稳", Markdown: "实测小火不易糊锅", Model: "deepseek-flash", CreatedAt: now}).Error)
	requireOK(db.Create(&model.Expression{UUID: eB1, GraphUUID: graphB, AuthorUUID: bobID, Title: "分段控温减焦苦", Markdown: "前段高温后段降温", Model: "deepseek-flash", CreatedAt: now.Add(time.Minute)}).Error)
	requireOK(db.Create(&model.Expression{UUID: eC1, GraphUUID: graphC, AuthorUUID: carolID, Title: "厚底锅控火总结", Markdown: "结合控温与慢炒思路", Model: "deepseek-flash", CreatedAt: now.Add(2 * time.Minute)}).Error)
	requireOK(db.Create(&model.Expression{UUID: eA2, GraphUUID: graphA, AuthorUUID: bobID, Title: "鲍勃在番茄图补充", Markdown: "回应爱丽丝的慢炒实验", Model: "deepseek-flash", CreatedAt: now.Add(3 * time.Minute)}).Error)

	// 跨图引用链：eA1 -> eB1 -> eC1；再加一条 bob 自引（eB1 -> eA2）测试用户图排除自引；加一条 eA1 -> eA2（bob 引用 alice）
	requireOK(db.Create(&model.ExpressionCitation{UUID: id.New(), GraphUUID: graphB, SourceExpressionUUID: eA1, TargetExpressionUUID: eB1, Stance: "adopt", Opinion: "借鉴慢炒控温"}).Error)
	requireOK(db.Create(&model.ExpressionCitation{UUID: id.New(), GraphUUID: graphC, SourceExpressionUUID: eB1, TargetExpressionUUID: eC1, Stance: "adopt", Opinion: "延伸到厚底锅"}).Error)
	requireOK(db.Create(&model.ExpressionCitation{UUID: id.New(), GraphUUID: graphA, SourceExpressionUUID: eA1, TargetExpressionUUID: eA2, Stance: "adopt", Opinion: "本图呼应"}).Error)
	requireOK(db.Create(&model.ExpressionCitation{UUID: id.New(), GraphUUID: graphA, SourceExpressionUUID: eB1, TargetExpressionUUID: eA2, Stance: "adopt", Opinion: "延续本人既有观点"}).Error)

	exprRepo := expressionpersist.New(db)
	catRepo := cataloguepersist.New(db)

	// 1. 按层批量 BFS 全局判环 + 软删除断链
	hasPath, err := exprRepo.HasCitationPath(ctx, eA1, eC1)
	requireOK(err)
	if !hasPath {
		t.Fatalf("expected layered BFS to detect 2-hop cross-graph path eA1 -> eB1 -> eC1")
	}
	revPath, err := exprRepo.HasCitationPath(ctx, eC1, eA1)
	requireOK(err)
	if revPath {
		t.Fatalf("expected no reverse path eC1 -> eA1")
	}

	// 2. 私有标签隔离 + 跨图精确/模糊筛选 + 普通关键词不混搜标签
	savedTags, err := exprRepo.ReplaceUserTags(ctx, aliceID, graphB, eB1, []string{"核心控温", "跨图灵感"})
	requireOK(err)
	if len(savedTags) != 2 {
		t.Fatalf("expected 2 saved tags, got %+v", savedTags)
	}
	byPrefix, total, err := exprRepo.ListByGraph(ctx, aliceID, "", "", "", "控温", false, "citations", 0, 20)
	requireOK(err)
	if total != 1 || len(byPrefix) != 1 || byPrefix[0].UUID != eB1 {
		t.Fatalf("expected cross-graph tagPrefix='控温' to match eB1 for alice, got total=%d items=%+v", total, byPrefix)
	}
	bobByPrefix, bobTotal, err := exprRepo.ListByGraph(ctx, bobID, "", "", "", "控温", false, "citations", 0, 20)
	requireOK(err)
	if bobTotal != 0 || len(bobByPrefix) != 0 {
		t.Fatalf("expected bob not to see alice's private tags, got %+v", bobByPrefix)
	}
	plainKeyword, plainTotal, err := exprRepo.ListByGraph(ctx, aliceID, "", "跨图灵感", "", "", false, "citations", 0, 20)
	requireOK(err)
	if plainTotal != 0 || len(plainKeyword) != 0 {
		t.Fatalf("expected plain keyword not to match private tag text, got %+v", plainKeyword)
	}

	// 3. AI 只读工具持久化查询（权限隔离 + 共同点聚合）
	aliceActions, err := exprRepo.SearchUserActions(ctx, aliceID, "番茄膏", 5)
	requireOK(err)
	if len(aliceActions) != 1 || aliceActions[0].UUID != actAlice {
		t.Fatalf("expected SearchUserActions to return only alice's action, got %+v", aliceActions)
	}
	toolExprs, toolTags, err := exprRepo.SearchExpressionsForTool(ctx, aliceID, "", "", "控温", "鲍勃", 5)
	requireOK(err)
	if len(toolExprs) != 1 || toolExprs[0].UUID != eB1 || len(toolTags[eB1]) != 2 {
		t.Fatalf("expected SearchExpressionsForTool to match eB1 with alice tags, got exprs=%+v tags=%+v", toolExprs, toolTags)
	}
	profile, err := exprRepo.FindPublicUserProfile(ctx, "", "鲍勃")
	requireOK(err)
	if profile.UUID != bobID || len(profile.RecentExpressions) != 2 {
		t.Fatalf("expected FindPublicUserProfile for bob, got %+v", profile)
	}
	common, err := exprRepo.FindCommonGround(ctx, aliceID, bobID)
	requireOK(err)
	if len(common.SharedGraphs) != 1 || common.SharedGraphs[0].GraphUUID != graphA || len(common.MutualCitations) < 2 {
		t.Fatalf("expected shared graphA and >=2 mutual citations between alice and bob, got %+v", common)
	}

	// 4. 全站用户引用图窗口函数聚合：排除 bob 自引（bob 只被 carol 引 1 次，alice 被 bob 引 2 次，carol 0 引用外圈补位）
	ug, err := catRepo.FeedUserGraph(ctx, 30)
	requireOK(err)
	if ug.TotalCitations != 3 || len(ug.Nodes) != 3 {
		t.Fatalf("expected 3 non-self citations and 3 nodes, got %+v", ug)
	}
	if ug.Nodes[0].UUID != aliceID || ug.Nodes[0].CitationCount != 2 || ug.Nodes[0].TopExpressionTitle != "小火慢炒出沙稳" {
		t.Fatalf("expected alice #1 with 2 citations and top expr, got %+v", ug.Nodes[0])
	}
	if ug.Nodes[1].UUID != bobID || ug.Nodes[1].CitationCount != 1 || ug.Nodes[1].TopExpressionTitle != "分段控温减焦苦" {
		t.Fatalf("expected bob #2 with 1 non-self citation (excluding self-cite), got %+v", ug.Nodes[1])
	}
	if ug.Nodes[2].UUID != carolID || ug.Nodes[2].CitationCount != 0 {
		t.Fatalf("expected carol #3 backfilled with 0 citations, got %+v", ug.Nodes[2])
	}
	if len(ug.Edges) != 2 {
		t.Fatalf("expected 2 undirected cross-author edges (alice-bob=2, bob-carol=1), got %+v", ug.Edges)
	}

	// 5. 软删除中间节点 eB1 后，全局判环必须自动断链
	delTime := time.Now().UTC()
	requireOK(db.Model(&model.Expression{}).Where("uuid = ?", eB1).Update("deleted_at", &delTime).Error)
	afterDelPath, err := exprRepo.HasCitationPath(ctx, eA1, eC1)
	requireOK(err)
	if afterDelPath {
		t.Fatalf("expected path eA1 -> eC1 to break after soft-deleting eB1")
	}
}
