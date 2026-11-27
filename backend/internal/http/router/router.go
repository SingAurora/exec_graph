// Package router 是路径、方法和路由分组的唯一所有者。
package router

import (
	"github.com/gin-gonic/gin"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/account"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/action"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/comment"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/draft"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/following"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/generation"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/graph"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/identity"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/like"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/media"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/notification"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/profile"
	"github.com/singaurora/exec-graph/backend/internal/http/middleware"
	"io/fs"
	"log/slog"
)

// New 注册当前阶段已实现的接口，不为未实现业务返回伪成功。
func New(auth *identity.Handler, read *catalogue.Handler, drafts *draft.Handler, graphs *graph.Handler, actions *action.Handler, profiles *profile.Handler, follows *following.Handler, images *media.Handler, ai *generation.Handler, accounts *account.Handler, comments *comment.Handler, likes *like.Handler, notifications *notification.Handler, origins []string, logger *slog.Logger, frontend fs.FS) *gin.Engine {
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
	// 行动资源。
	group.GET("/actions/getInfo", read.Action)
	group.GET("/actions/context/getInfo", read.Actions)
	// 用户主页资源。
	group.GET("/profiles/getInfo", read.ProfileInfo)
	group.GET("/profiles/expression/getList", read.ProfileExpressionList)
	group.GET("/profiles/agreement/getList", read.ProfileAgreementList)
	group.GET("/profiles/action/getList", read.ProfileActionList)
	group.GET("/profiles/graph/getList", read.ProfileGraphList)
	group.GET("/profiles/stats/getInfo", read.ProfileStats)
	// 关注页资源。
	group.GET("/following/source/getList", read.FollowingSourceList)
	group.GET("/following/expression/getList", read.FollowingExpressionList)
	group.GET("/following/agreement/getList", read.FollowingAgreementList)
	group.GET("/following/graph/getList", read.FollowingGraphList)
	group.GET("/following/user/getList", read.FollowingUserList)
	// 首页内容流。
	group.GET("/feed/expression/getList", read.FeedExpressionList)
	group.GET("/feed/agreement/getList", read.FeedAgreementList)
	// 表达来源节点下的轻量评论区。
	group.GET("/comments/expression/getList", comments.List)
	group.POST("/comments/expression/create", comments.Create)
	group.POST("/comments/expression/delete", comments.Delete)
	// 表达来源节点点赞。
	group.GET("/likes/expression/getInfo", likes.Get)
	group.POST("/likes/expression/set", likes.Set)
	// 关注产生的表达和约定回应通知。
	group.GET("/notifications/getList", notifications.List)
	group.POST("/notifications/set", notifications.Set)
	group.POST("/notifications/read-all", notifications.ReadAll)
	// 读取已公开引用的配图，未保存图片仅允许上传者读取。
	group.GET("/media/file", images.File)
	// 上传单张图片并登记一天的未保存保留期。
	group.POST("/media/upload", images.Upload)
	// 将当前账号草稿使用的图片续期七天。
	group.POST("/media/retain", images.Retain)
	// 从真实引用背景和本人连续对话生成行动或表达草稿。
	group.POST("/ai/generate", ai.Generate)
	// 在当前对话中继续生成或修订草稿。
	group.POST("/ai/chat", ai.Chat)
	// 为已发布的节点生成独立的表达/约定草案。
	group.POST("/ai/node-documents", actions.NodeDocuments)
	// 删除作者尚未被接续的终端节点。
	group.POST("/actions/delete", actions.Delete)
	// 读取作者自己的节点表达/约定草案。
	group.GET("/actions/node-documents", actions.Documents)
	// 发布节点当前的表达/约定草案。
	group.POST("/actions/publish-document", actions.PublishDocument)
	// 只对当前行动草稿放置图片，不改写正文。
	group.POST("/ai/place-images", ai.PlaceImages)
	// 读取图设置展示的默认提示词。
	group.GET("/ai/prompt-defaults", ai.DefaultPrompts)
	// 读取本人发起的生成状态、草稿和确认参数。
	group.GET("/ai/generation", ai.Get)
	// 创建空图，使用提交键保证重复请求只创建一次。
	group.POST("/graphs/create", graphs.Create)
	// 创建者及贡献前三位用户修改图资料。
	group.POST("/graphs/update", graphs.Update)
	// 重新检查参与者、资料版本及行动数量后逻辑删除图。
	group.POST("/graphs/delete", graphs.Delete)
	// 确认服务端 AI 文稿，原子发布行动、文档、引用和形成过程。
	group.POST("/actions/create", actions.Create)
	// 保存未被引用终点的连续 AI 对话表达。
	group.POST("/expressions/update", actions.Expression)
	// 按修改后的表达重新核对直接来源的约定。
	group.POST("/expressions/revalidate", ai.RevalidateExpression)
	// 修改未被引用终点向后传递的约定。
	group.POST("/agreements/update", actions.Agreement)
	// 保存当前账号公开资料，保持精选不变。
	group.POST("/profiles/update", profiles.Update)
	// 集中管理最多五个本人表达精选及其顺序。
	group.POST("/profiles/highlights-set", profiles.Highlights)
	// 显式设置用户或图的关注状态。
	group.POST("/following/set", follows.Set)
	// 业务接口优先匹配；其余请求仅提供前端首页和实际存在的构建资源。
	engine.NoRoute(frontendOrNotFound(frontend))
	return engine
}
