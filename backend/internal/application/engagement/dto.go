package engagement

import "context"

// Stat 是表达来源节点的点赞和评论数量。
type Stat struct {
	ExpressionNodeUUID string `json:"expressionNodeUuid"`
	LikeCount          int64  `json:"likeCount"`
	CommentCount       int64  `json:"commentCount"`
}

// Store 批量读取表达互动统计。
type Store interface {
	Stats(context.Context, []string) ([]Stat, error)
}
