package bootstrap

import (
	"context"
	"fmt"
	app "github.com/singaurora/exec-graph/backend/internal/application/demoseed"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/demoseed"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/schema"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/security"
)

// SeedDemo 仅由管理命令显式调用，密码只用于写入演示凭据，不写入日志或文件。
func SeedDemo(ctx context.Context, deps *Dependencies, password string, force ...bool) (string, error) {
	if deps.Config.App.Environment == "production" {
		return "", fmt.Errorf("生产环境禁止导入演示账号")
	}
	if err := schema.Check(ctx, deps.DB); err != nil {
		return "", err
	}
	repository := demoseed.New(deps.DB)
	if len(force) > 0 && force[0] {
		if _, err := repository.Cleanup(ctx, "frontend-demo-v1"); err != nil {
			return "", err
		}
		if err := repository.PurgeTestAccounts(ctx); err != nil {
			return "", err
		}
	}
	source, digest, err := demoseed.Load()
	if err != nil {
		return "", err
	}
	data, err := app.Prepare(source, digest, password, security.Passwords{})
	if err != nil {
		return "", err
	}
	changed, err := repository.Import(ctx, data)
	if err != nil {
		return "", err
	}
	if !changed {
		return "演示批次已存在，未覆盖账号、凭据或业务数据", nil
	}
	return fmt.Sprintf("导入完成：%d 个数据库标记测试用户、%d 张图、%d 条行动", len(data.Users), len(data.Graphs), len(data.Nodes)), nil
}

// ClearDemo 删除演示数据集的业务记录，保留测试账号及登录凭据。
func ClearDemo(ctx context.Context, deps *Dependencies) (demoseed.CleanupReport, error) {
	if err := schema.Check(ctx, deps.DB); err != nil {
		return demoseed.CleanupReport{}, err
	}
	return demoseed.New(deps.DB).Cleanup(ctx, "frontend-demo-v1")
}
