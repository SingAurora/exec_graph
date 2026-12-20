// Package catalogue 提供图目录、用户资料、统计与关注聚合读取。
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

// ProfileStatsView 是个人资料卡与主页需要的统计信息。
type ProfileStatsView struct {
	Actions         int `json:"actions"`
	Expressions     int `json:"expressions"`
	Citations       int `json:"citations"`
	AdoptCitations  int `json:"adoptCitations"`
	DoubtCitations  int `json:"doubtCitations"`
	RejectCitations int `json:"rejectCitations"`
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

// FeedUserGraphNodeView 表示发现页全站用户图中的单个作者节点（仅包含公开字段与被他人引用统计）。
type FeedUserGraphNodeView struct {
	UUID                    string `json:"uuid"`
	Name                    string `json:"name"`
	Avatar                  string `json:"avatar"`
	Bio                     string `json:"bio,omitempty"`
	CitationCount           int    `json:"citationCount"`
	ExpressionCount         int    `json:"expressionCount"`
	TopExpressionTitle      string `json:"topExpressionTitle,omitempty"`
	TopExpressionGraphTitle string `json:"topExpressionGraphTitle,omitempty"`
}

// FeedUserGraphEdgeView 表示发现页用户图中两位作者之间的跨图引用互动边。
type FeedUserGraphEdgeView struct {
	FromUserUUID     string `json:"fromUserUuid"`
	ToUserUUID       string `json:"toUserUuid"`
	InteractionCount int    `json:"interactionCount"`
}

// FeedUserGraphView 返回发现页全站用户引用星图的节点、连线与汇总统计。
type FeedUserGraphView struct {
	TotalUsers     int                     `json:"totalUsers"`
	TotalCitations int                     `json:"totalCitations"`
	Nodes          []FeedUserGraphNodeView `json:"nodes"`
	Edges          []FeedUserGraphEdgeView `json:"edges"`
}
