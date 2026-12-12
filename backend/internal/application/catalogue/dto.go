// Package catalogue 提供当前前端的过渡目录和完整行动上下文读取。
package catalogue

import "time"

// LocationView 是公开显示的中国大陆省、市、区县地址。
type LocationView struct {
	Code         string `json:"code"`
	ProvinceCode string `json:"provinceCode"`
	Province     string `json:"province"`
	CityCode     string `json:"cityCode"`
	City         string `json:"city"`
	DistrictCode string `json:"districtCode"`
	District     string `json:"district"`
}

// Highlights 只保存按用户顺序选择的表达节点。
type Highlights struct {
	ExpressionNodeIDs []string `json:"expressionNodeUuids"`
}

// ProfileView 是公开资料；当前 demo 阶段包含邮箱，不包含测试管理标记。
type ProfileView struct {
	ID                string        `json:"uuid"`
	Name              string        `json:"name"`
	Email             string        `json:"email"`
	Gender            string        `json:"gender"`
	Bio               string        `json:"bio"`
	BioMarkdown       bool          `json:"bioMarkdown"`
	Location          *LocationView `json:"location,omitempty"`
	Avatar            string        `json:"avatar"`
	BackgroundImage   *string       `json:"backgroundImage,omitempty"`
	AvatarAssetID     *string       `json:"avatarAssetUuid"`
	BackgroundAssetID *string       `json:"backgroundAssetUuid"`
	ActiveDays        int           `json:"activeDays"`
	RecentActionAt    *time.Time    `json:"recentActionAt,omitempty"`
	Highlights        Highlights    `json:"highlights"`
}

// GraphView 对应前端的行动图模型。
type GraphView struct {
	ID                  string     `json:"uuid"`
	OwnerID             string     `json:"ownerUuid"`
	ParticipantIDs      []string   `json:"participantUuids"`
	ProblemCount        int        `json:"problemCount"`
	ExpressionCount     int        `json:"expressionCount"`
	ParticipantCount    int        `json:"participantCount"`
	LastActionAt        *time.Time `json:"lastActionAt,omitempty"`
	Title               string     `json:"title"`
	Description         string     `json:"description"`
	DescriptionMarkdown bool       `json:"descriptionMarkdown"`
	Avatar              *string    `json:"avatar,omitempty"`
	BackgroundImage     *string    `json:"backgroundImage,omitempty"`
	AvatarAssetID       *string    `json:"avatarAssetUuid"`
	BackgroundAssetID   *string    `json:"backgroundAssetUuid"`
	ExpressionPrompt    string     `json:"expressionPrompt"`
	ContextGuide        string     `json:"-"`
	Version             uint32     `json:"version"`
	CreatedAt           time.Time  `json:"createdAt"`
	UpdatedAt           time.Time  `json:"updatedAt"`
}

// Image 是附图展示结构。
type Image struct {
	AssetID *string `json:"assetUuid,omitempty"`
	URL     string  `json:"url"`
	Alt     string  `json:"alt"`
}

// Message 是已确认形成过程中的一条消息；AI 消息带实际生成模型名。
type Message struct {
	ID       string `json:"id"`
	Speaker  string `json:"speaker"`
	Body     string `json:"body"`
	AuthorID string `json:"authorUuid,omitempty"`
	Model    string `json:"model,omitempty"`
}

// Revision 只描述发布后的明确文档操作，不代表协作权限。
type Revision struct {
	AuthorID  string    `json:"authorUuid"`
	CreatedAt time.Time `json:"createdAt"`
	Kind      string    `json:"kind"`
}

// CitationView 是 Paper 对被引用表达的态度、观点和原文快照。
type CitationView struct {
	SourceID                  string    `json:"sourceUuid"`
	SourceVersion             uint32    `json:"sourceVersion"`
	SourceExpressionVersionID string    `json:"sourceExpressionVersionUuid"`
	Stance                    string    `json:"stance"`
	Opinion                   *string   `json:"opinion,omitempty"`
	Snapshot                  string    `json:"snapshot"`
	CreatedAt                 time.Time `json:"createdAt"`
}

// ContextSnapshot 描述本行动的真实引用背景。
type ContextSnapshot struct {
	DirectNodeIDs    []string `json:"directNodeUuids"`
	HistoryNodeCount uint32   `json:"historyNodeCount"`
	Guide            string   `json:"guide,omitempty"`
}

// ActionProblemTag 表示表达已通过评审并关联的图下问题摘要，供表达列表展示与跳转。
type ActionProblemTag struct {
	UUID  string `json:"uuid"`
	Title string `json:"title"`
}

// ActionView 与前端 ActionContextNode 对应，nil 文档表示继承，空字符串表示清空。
type ActionView struct {
	ID                     string            `json:"uuid"`
	GraphID                string            `json:"graphUuid"`
	Number                 uint32            `json:"number"`
	Code                   string            `json:"code"`
	ParentID               string            `json:"parentUuid,omitempty"`
	MergedParentIDs        []string          `json:"mergedParentUuids,omitempty"`
	AuthorID               string            `json:"authorUuid"`
	Author                 *ProfileView      `json:"author,omitempty"`
	Title                  string            `json:"-"`
	ExpressionTitle        string            `json:"expressionTitle,omitempty"`
	CitationCount          int64             `json:"citationCount"`
	Markdown               string            `json:"markdown"`
	ObjectiveMarkdown      string            `json:"objectiveMarkdown"`
	ExpressionMarkdown     *string           `json:"expressionMarkdown,omitempty"`
	ExpressionSupplement   *Revision         `json:"expressionSupplement,omitempty"`
	Citations              []CitationView    `json:"citations"`
	ContextSnapshot        *ContextSnapshot  `json:"contextSnapshot,omitempty"`
	Images                 []Image           `json:"images"`
	Conversation           []Message         `json:"conversation"`
	ExpressionConversation []Message         `json:"expressionConversation,omitempty"`
	Problem                *ActionProblemTag `json:"problem,omitempty"`
	Version                uint32            `json:"version"`
	CreatedAt              time.Time         `json:"createdAt"`
}

// ProfileStatsView 是个人资料卡与主页需要的统计信息。
type ProfileStatsView struct {
	Actions     int `json:"actions"`
	Expressions int `json:"expressions"`
	Citations   int `json:"citations"`
}

// FollowingView 是当前账户的显式关注集合。
type FollowingView struct {
	UserIDs    []string      `json:"userUuids"`
	GraphIDs   []string      `json:"graphUuids"`
	ProblemIDs []string      `json:"problemUuids"`
	Users      []ProfileView `json:"users"`
}

// FeedUserTopExpressionView 是发现页用户在全站高被引的代表性表达。
type FeedUserTopExpressionView struct {
	ID                 string `json:"uuid"`
	GraphID            string `json:"graphUuid"`
	GraphTitle         string `json:"graphTitle"`
	Title              string `json:"expressionTitle,omitempty"`
	ExpressionMarkdown string `json:"expressionMarkdown"`
	CitationCount      int64  `json:"citationCount"`
}

// FeedUserView 是发现页的用户条目，突出表达、行动、被引用次数与代表性高被引表达。
type FeedUserView struct {
	ProfileView
	CitationCount   int64                       `json:"citationCount"`
	ExpressionCount int64                       `json:"expressionCount"`
	ActionCount     int64                       `json:"actionCount"`
	TopExpressions  []FeedUserTopExpressionView `json:"topExpressions"`
}

// FeedUserPageView 是发现页用户列表的分页响应。
type FeedUserPageView struct {
	Items    []FeedUserView `json:"items"`
	Page     int            `json:"page"`
	PageSize int            `json:"pageSize"`
	Total    int            `json:"total"`
	HasMore  bool           `json:"hasMore"`
}

// ProfileCitationPeerView 表示与个人主页作者产生过引用互动的对端用户及互动频次。
type ProfileCitationPeerView struct {
	UUID             string `json:"uuid"`
	Name             string `json:"name"`
	Avatar           string `json:"avatar"`
	InteractionCount int    `json:"interactionCount"`
}

// ProfileCitationNetworkView 汇总个人主页作者与其他用户之间的引用关系网络。
type ProfileCitationNetworkView struct {
	TotalPeers        int                       `json:"totalPeers"`
	TotalInteractions int                       `json:"totalInteractions"`
	Peers             []ProfileCitationPeerView `json:"peers"`
}
