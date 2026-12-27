// Package router 是路径、方法和路由分组的唯一所有者。
package router

import (
	"github.com/gin-gonic/gin"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/account"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/draft"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/expression"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/following"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/graph"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/identity"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/mcp"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/media"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/notification"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/personalaction"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/problem"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/profile"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/seo"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/skill"
	"github.com/singaurora/exec-graph/backend/internal/http/middleware"
	"io/fs"
	"log/slog"
)

// New 注册当前阶段已实现的接口，不为未实现业务返回伪成功。
func New(auth *identity.Handler, read *catalogue.Handler, drafts *draft.Handler, graphs *graph.Handler, personalActions *personalaction.Handler, expressions *expression.Handler, problems *problem.Handler, profiles *profile.Handler, follows *following.Handler, images *media.Handler, accounts *account.Handler, notifications *notification.Handler, skills *skill.Handler, mcpHandler *mcp.Handler, seoHandler *seo.Handler, origins []string, logger *slog.Logger, frontend fs.FS) *gin.Engine {
	gin.SetMode(gin.ReleaseMode)
	engine := gin.New()
	_ = engine.SetTrustedProxies(nil)
	engine.Use(middleware.Boundary(logger), middleware.CORS(origins))
	group := engine.Group("/api/commands")
	// 检查真实数据库及 Redis 是否就绪。
	group.GET("/system/health", read.Ready)
	// 使用邮箱密码创建真实会话。
	group.POST("/auth/login", auth.Login)
	// 显式开发模式下体验固定测试账号。
	group.POST("/auth/demo-login", auth.DemoLogin)
	// 读取当前会话资料。
	group.GET("/auth/session", auth.Session)
	// 撤销当前会话。
	group.POST("/auth/logout", auth.Logout)
	// 按注册、找回密码或已认证账户安全操作发送一次性验证码。
	group.POST("/auth/code-send", accounts.Code)
	// 校验邮箱验证码后注册普通账号并建立会话。
	group.POST("/auth/register", accounts.Register)
	// 校验绑定邮箱验证码后重置密码并撤销旧会话。
	group.POST("/auth/password-reset", accounts.ResetPassword)
	// 校验当前密码和绑定邮箱后修改密码。
	group.POST("/auth/password-change", accounts.ChangePassword)
	// 校验当前密码和新邮箱后更换绑定邮箱。
	group.POST("/auth/email-change", accounts.ChangeEmail)
	// 云端工作区草稿。
	group.GET("/drafts/getInfo", drafts.Get)
	group.POST("/drafts/save", drafts.Save)
	group.POST("/drafts/delete", drafts.Delete)
	// 图资源。
	group.GET("/graphs/getList", read.GraphsPage)
	group.GET("/graphs/getInfo", read.Graph)
	// 个人行动库资源（行动归属个人，可被多张图的表达复用）。
	group.GET("/actions/getInfo", personalActions.GetInfo)
	group.POST("/actions/create", personalActions.Create)
	group.POST("/actions/update", personalActions.Update)
	group.POST("/actions/delete", personalActions.Delete)
	// 图下表达（论文）资源与固定 AI 三前提推理对话。
	group.GET("/expressions/getInfo", expressions.GetInfo)
	group.GET("/expressions/getList", expressions.List)
	group.GET("/expressions/graph/getInfo", expressions.GraphNetwork)
	// 按写观点云端草稿指针实时还原对话历史、候选草稿与有效关联。
	group.GET("/expressions/draft/getInfo", expressions.DraftInfo)
	group.POST("/expressions/chat/generate", expressions.Generate)
	group.POST("/expressions/create", expressions.Create)
	group.POST("/expressions/update", expressions.Update)
	group.POST("/expressions/delete", expressions.Delete)
	// 用户主页资源。
	group.GET("/profiles/getInfo", read.ProfileInfo)
	// 读取用户主页精选表达列表。
	group.GET("/profiles/highlight/getList", expressions.HighlightList)
	// 读取指定作者发布的论文式表达列表。
	group.GET("/profiles/expression/getList", expressions.ProfileList)
	// 读取指定用户的公开个人行动库列表。
	group.GET("/profiles/action/getList", personalActions.ProfileList)
	// 读取指定用户的个人 Skill 清单（仅返回最新版摘要与关联行动数）。
	group.GET("/profiles/skill/getList", skills.ProfileList)
	// 读取单条个人 Skill 完整内容详情。
	group.GET("/skills/getInfo", skills.GetInfo)
	// 创建或覆盖更新当前登录用户的个人 Skill。
	group.POST("/skills/upsert", skills.Upsert)
	// 软删除当前登录用户的一条个人 Skill（历史行动保留名称兜底）。
	group.POST("/skills/delete", skills.Delete)
	// 读取用户发起的问题列表。
	group.GET("/profiles/problem/getList", problems.ProfileList)
	group.GET("/profiles/graph/getList", read.ProfileGraphList)
	group.GET("/profiles/stats/getInfo", read.ProfileStats)
	// 读取个人主页用户与其他作者的引用互动网络。
	group.GET("/profiles/citation-network/getInfo", read.ProfileCitationNetwork)
	// 关注页资源。
	group.GET("/following/source/getList", read.FollowingSourceList)
	group.GET("/following/expression/getList", expressions.FollowingList)
	// 读取当前账号关注的话题与未读进展。
	group.GET("/following/problem/getList", problems.FollowedList)
	group.GET("/following/citation/getList", expressions.FollowingCitationList)
	group.GET("/following/graph/getList", read.FollowingGraphList)
	group.GET("/following/user/getList", read.FollowingUserList)
	// 首页跨图表达流（论文式表达）。
	group.GET("/feed/expression/getList", expressions.FeedList)
	// 首页跨图问题流，支持按最近演进、回答数或最新发起排序及关键词搜索。
	group.GET("/feed/problem/getList", problems.FeedList)
	// 首页用户流。
	group.GET("/feed/user/getList", read.FeedUserList)
	// 首页全站用户引用图谱（按被他人引用次数突出核心作者与跨图互引连线）。
	group.GET("/feed/user-graph/getInfo", read.FeedUserGraph)
	// 话题、引用通知和已读操作。
	group.GET("/notifications/getList", notifications.List)
	group.POST("/notifications/set", notifications.Set)
	group.POST("/notifications/read-all", notifications.ReadAll)
	// 将已看到的话题更新标为已读。
	group.POST("/notifications/problem/read", notifications.ReadProblem)
	// 读取已公开引用的配图，未保存图片仅允许上传者读取。
	group.GET("/media/file", images.File)
	// 上传单张图片并登记一天的未保存保留期。
	group.POST("/media/upload", images.Upload)
	// 将当前账号草稿使用的图片续期七天。
	group.POST("/media/retain", images.Retain)
	// 读取图设置展示的默认提示词。
	group.GET("/ai/prompt-defaults", graphs.DefaultPrompts)
	// 创建空图，使用提交键保证重复请求只创建一次。
	group.POST("/graphs/create", graphs.Create)
	// 创建者及贡献前三位用户修改图资料。
	group.POST("/graphs/update", graphs.Update)
	// 重新检查参与者、资料版本及行动数量后逻辑删除图。
	group.POST("/graphs/delete", graphs.Delete)
	// 图下问题与演进规则。
	// 分页读取行动图下的问题列表。
	group.GET("/problems/getList", problems.List)
	// 读取问题详情与当前置顶最佳回答。
	group.GET("/problems/getInfo", problems.Get)
	// 分页读取问题下的合规回答演进列表及 AI 评审推理链。
	group.GET("/problems/answer/getList", problems.ListAnswers)
	// 任意已登录用户在公开图下发起问题。
	group.POST("/problems/create", problems.Create)
	// 问题发起人修改标题或演进规则。
	group.POST("/problems/update", problems.Update)
	// 提交本图内含表达节点执行 AI 评审并参与擂台演进。
	group.POST("/problems/answer/create", problems.SubmitAnswer)
	// 修改未被引用终点向后传递的约定。
	// 保存当前账号公开资料，保持精选不变。
	group.POST("/profiles/update", profiles.Update)
	// 集中管理最多五个本人表达精选及其顺序。
	group.POST("/profiles/highlights-set", profiles.Highlights)
	// 显式设置用户或图的关注状态。
	group.POST("/following/set", follows.Set)
	// 读取当前登录用户唯一有效的 MCP 个人访问令牌（首次访问自动签发）。
	group.GET("/mcp/token/getInfo", mcpHandler.GetToken)
	// 重置当前登录用户的 MCP 个人访问令牌（原令牌立即失效）。
	group.POST("/mcp/token/create", mcpHandler.ResetToken)
	// 读取当前登录用户等待网页端只读预览与确认发布的 MCP 草稿列表。
	group.GET("/mcp/draft/getList", mcpHandler.ListDrafts)
	// 读取单条待发布 MCP 草稿的水合只读预览详情。
	group.GET("/mcp/draft/getInfo", mcpHandler.GetDraft)
	// 由用户在网页端只读预览确认后正式发布 MCP 行动或观点草稿。
	group.POST("/mcp/draft/publish", mcpHandler.PublishDraft)
	// 放弃一条待发布 MCP 草稿。
	group.POST("/mcp/draft/delete", mcpHandler.DeleteDraft)
	// 供外部 MCP 客户端按短效直传凭证或 Bearer PAT 上传单张图片。
	group.POST("/mcp/upload", mcpHandler.UploadImage)
	// 标准 Streamable HTTP MCP 协议入口（JSON-RPC 2.0，供外部本地 AI 客户端直接连接）。
	engine.Any("/mcp", mcpHandler.ServeMCP)
	// 面向搜索引擎与社交分享的公开直出页面、robots.txt 与站点地图。
	if seoHandler != nil {
		// 返回爬虫抓取规则与站点地图声明。
		engine.GET("/robots.txt", seoHandler.Robots)
		// 动态生成全站公开资源的 XML 站点地图。
		engine.GET("/sitemap.xml", seoHandler.Sitemap)
		// 直出公开引文图语义 HTML 页。
		engine.GET("/g/:uuid", seoHandler.GraphPage)
		// 直出公开观点语义 HTML 页（含行动依据 X1 与引用 Y1 内链）。
		engine.GET("/e/:uuid", seoHandler.ExpressionPage)
		// 直出公开问题规则与合规回答列表 HTML 页。
		engine.GET("/p/:uuid", seoHandler.ProblemPage)
		// 直出公开用户主页 HTML 页。
		engine.GET("/u/:uuid", seoHandler.UserPage)
	}
	// 业务接口优先匹配；其余请求仅提供前端首页和实际存在的构建资源。
	engine.NoRoute(frontendOrNotFound(frontend))
	return engine
}
