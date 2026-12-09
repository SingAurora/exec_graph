package bootstrap

import (
	"context"

	persistproblem "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/problem"
)

// SeedDemoProblems 为现有演示行动图写入可重复导入的图下问题与回答推理链测试数据。
func SeedDemoProblems(ctx context.Context, deps *Dependencies) (persistproblem.SeedDemoProblemsReport, error) {
	return persistproblem.SeedDemoProblems(ctx, deps.DB)
}
