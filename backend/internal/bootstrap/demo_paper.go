package bootstrap

import (
	"context"

	persistexpr "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/expression"
)

// SeedPaperDemo 重建论文平台模型（个人行动库、跨图复用、同图引文、AI 对话与问题回答）演示数据。
func SeedPaperDemo(ctx context.Context, deps *Dependencies) (persistexpr.SeedPaperDemoReport, error) {
	return persistexpr.SeedPaperDemo(ctx, deps.DB)
}
