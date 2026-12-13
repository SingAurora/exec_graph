package bootstrap

import (
	"github.com/singaurora/exec-graph/backend/internal/application/media"
	"github.com/singaurora/exec-graph/backend/internal/bootstrap/config"
)

func mediaLimits(c config.Config) media.Limits {
	return media.Limits{DailyRequests: c.Limits.Media.DailyRequests, MinuteRequests: c.Limits.Media.MinuteRequests, StorageBytes: c.Limits.Media.StorageBytes}
}
