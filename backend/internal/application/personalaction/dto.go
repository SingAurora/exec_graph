// Package personalaction 实现个人行动库的创建、修改、删除、详情与分页检索用例。
package personalaction

import "time"

// ImageInput 表示创建或修改行动时附带的图片项。
type ImageInput struct {
	AssetUUID   string `json:"assetUuid,omitempty"`
	ExternalURL string `json:"externalUrl,omitempty"`
	AltText     string `json:"altText,omitempty"`
}

// UsedSkillInput 表示行动过程中使用的本地 Skill，将在行动保存/发布时按名称幂等更新至作者个人 Skill 清单并关联该行动。
type UsedSkillInput struct {
	Name    string `json:"name"`
	Summary string `json:"summary,omitempty"`
	Content string `json:"content,omitempty"`
}

// SkillRefView 表示行动详情中展示的轻量 Skill 引用；原 Skill 被作者移除后仍保留名称兜底。
type SkillRefView struct {
	SkillUUID string `json:"skillUuid"`
	Name      string `json:"name"`
	Summary   string `json:"summary,omitempty"`
	Removed   bool   `json:"removed,omitempty"`
}

// CreateInput 是新建个人行动的请求体，行动归属本人无需绑定图。
type CreateInput struct {
	Title    string           `json:"title"`
	Markdown string           `json:"markdown"`
	Images   []ImageInput     `json:"images,omitempty"`
	Skills   []UsedSkillInput `json:"usedSkills,omitempty"`
}

// UpdateInput 是修改本人行动的请求体。
type UpdateInput struct {
	ActionUUID string           `json:"actionUuid"`
	Title      string           `json:"title"`
	Markdown   string           `json:"markdown"`
	Version    uint32           `json:"version"`
	Images     []ImageInput     `json:"images,omitempty"`
	Skills     []UsedSkillInput `json:"usedSkills,omitempty"`
}

// DeleteInput 是删除本人行动的请求体。
type DeleteInput struct {
	ActionUUID string `json:"actionUuid"`
}

// DeleteResult 是删除行动的响应结构。
type DeleteResult struct {
	Deleted bool `json:"deleted"`
}

// ImageView 是对外展示的行动配图结构。
type ImageView struct {
	AssetUUID string `json:"assetUuid,omitempty"`
	URL       string `json:"url"`
	Alt       string `json:"alt"`
}

// AuthorSummary 是行动列表与详情中的作者摘要。
type AuthorSummary struct {
	UUID   string `json:"uuid"`
	Name   string `json:"name"`
	Avatar string `json:"avatar"`
}

// LinkedExpressionSummary 表示引用该行动作为依据的公开表达摘要。
type LinkedExpressionSummary struct {
	UUID       string `json:"uuid"`
	GraphUUID  string `json:"graphUuid"`
	GraphTitle string `json:"graphTitle"`
	Title      string `json:"title"`
	CreatedAt  string `json:"createdAt"`
}

// ActionView 是个人行动的对外公开结构。
type ActionView struct {
	UUID              string                    `json:"uuid"`
	Code              string                    `json:"code,omitempty"`
	AuthorUUID        string                    `json:"authorUuid"`
	Author            *AuthorSummary            `json:"author,omitempty"`
	Title             string                    `json:"title"`
	Markdown          string                    `json:"markdown"`
	Images            []ImageView               `json:"images"`
	Skills            []SkillRefView            `json:"skills,omitempty"`
	ExpressionCount   int                       `json:"expressionCount"`
	LinkedExpressions []LinkedExpressionSummary `json:"linkedExpressions,omitempty"`
	Version           uint32                    `json:"version"`
	CreatedAt         string                    `json:"createdAt"`
	UpdatedAt         string                    `json:"updatedAt"`
}

// ActionPage 是分页行动列表响应。
type ActionPage struct {
	Items    []ActionView `json:"items"`
	Page     int          `json:"page"`
	PageSize int          `json:"pageSize"`
	Total    int64        `json:"total"`
	HasMore  bool         `json:"hasMore"`
}

// Record 是仓储层返回的个人行动持久化记录。
type Record struct {
	UUID            string
	Code            string
	AuthorUUID      string
	Author          *AuthorSummary
	Title           string
	Markdown        string
	Images          []ImageView
	Skills          []SkillRefView
	ExpressionCount int
	Version         uint32
	CreatedAt       time.Time
	UpdatedAt       time.Time
}
