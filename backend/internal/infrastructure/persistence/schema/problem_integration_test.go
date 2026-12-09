package schema

import (
	"context"
	"os"
	"strings"
	"testing"

	"github.com/singaurora/exec-graph/backend/internal/bootstrap/config"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/database"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

func TestProblemRuleOnlyMigration(t *testing.T) {
	if os.Getenv("EXEC_GRAPH_INTEGRATION") != "1" {
		t.Skip("显式启用后才连接真实 MySQL")
	}
	c, err := config.Load(config.Path())
	if err != nil {
		t.Fatal(err)
	}
	c.Database.Schema = "eg_rule_" + strings.ReplaceAll(id.New(), "-", "")
	if err := database.CreateSchema(c.Database); err != nil {
		t.Fatal(err)
	}
	db, err := database.Open(c.Database)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		defer database.Close(db)
		if err := db.Exec("DROP DATABASE `" + c.Database.Schema + "`").Error; err != nil {
			t.Error(err)
		}
	})
	ctx := context.Background()
	if err := Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	const rule = "- 提供实测数据。\n\n![示意图](https://example.com/setup.jpg)"
	problem := model.GraphProblem{UUID: id.New(), GraphUUID: id.New(), AuthorUUID: id.New(), Title: "测试问题", RuleText: rule}
	if err := db.Create(&problem).Error; err != nil {
		t.Fatal(err)
	}
	// 在隔离库恢复旧背景和独立引用规则列，验证升级会保留 Markdown 原文。
	if err := db.Exec("ALTER TABLE graph_problems ADD COLUMN description_markdown TEXT NOT NULL").Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Model(&problem).Update("description_markdown", "曾经的问题背景").Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Exec("ALTER TABLE graph_problems ADD COLUMN citation_rule VARCHAR(16) NOT NULL DEFAULT 'cite_best'").Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Exec("ALTER TABLE graph_problems ADD CONSTRAINT ck_graph_problems_citation_rule CHECK (citation_rule IN ('cite_best', 'cite_latest', 'open'))").Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Delete(&model.SchemaVersion{}, "version >= ?", 36).Error; err != nil {
		t.Fatal(err)
	}
	if err := Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	if db.Migrator().HasColumn(&model.GraphProblem{}, "description_markdown") {
		t.Fatal("背景列应已移除")
	}
	if db.Migrator().HasColumn(&model.GraphProblem{}, "citation_rule") {
		t.Fatal("独立引用规则列应已移除")
	}
	var stored model.GraphProblem
	if err := db.Take(&stored, "uuid = ?", problem.UUID).Error; err != nil {
		t.Fatal(err)
	}
	if stored.RuleText != rule {
		t.Fatalf("规则原文发生变化: %q", stored.RuleText)
	}
}
