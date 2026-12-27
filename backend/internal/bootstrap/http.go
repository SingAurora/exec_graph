package bootstrap

import (
	"context"
	"log/slog"
	"net/http"

	appaccount "github.com/singaurora/exec-graph/backend/internal/application/account"
	appai "github.com/singaurora/exec-graph/backend/internal/application/ai"
	appcatalogue "github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	appdraft "github.com/singaurora/exec-graph/backend/internal/application/draft"
	appexpression "github.com/singaurora/exec-graph/backend/internal/application/expression"
	appfollowing "github.com/singaurora/exec-graph/backend/internal/application/following"
	appgraph "github.com/singaurora/exec-graph/backend/internal/application/graph"
	appidentity "github.com/singaurora/exec-graph/backend/internal/application/identity"
	appmcp "github.com/singaurora/exec-graph/backend/internal/application/mcp"
	appmedia "github.com/singaurora/exec-graph/backend/internal/application/media"
	appnotification "github.com/singaurora/exec-graph/backend/internal/application/notification"
	apppersonalaction "github.com/singaurora/exec-graph/backend/internal/application/personalaction"
	appproblem "github.com/singaurora/exec-graph/backend/internal/application/problem"
	appprofile "github.com/singaurora/exec-graph/backend/internal/application/profile"
	appseo "github.com/singaurora/exec-graph/backend/internal/application/seo"
	appskill "github.com/singaurora/exec-graph/backend/internal/application/skill"
	httpaccount "github.com/singaurora/exec-graph/backend/internal/http/endpoint/account"
	httpcatalogue "github.com/singaurora/exec-graph/backend/internal/http/endpoint/catalogue"
	httpdraft "github.com/singaurora/exec-graph/backend/internal/http/endpoint/draft"
	httpexpression "github.com/singaurora/exec-graph/backend/internal/http/endpoint/expression"
	httpfollowing "github.com/singaurora/exec-graph/backend/internal/http/endpoint/following"
	httpgraph "github.com/singaurora/exec-graph/backend/internal/http/endpoint/graph"
	httpidentity "github.com/singaurora/exec-graph/backend/internal/http/endpoint/identity"
	httpmcp "github.com/singaurora/exec-graph/backend/internal/http/endpoint/mcp"
	httpmedia "github.com/singaurora/exec-graph/backend/internal/http/endpoint/media"
	httpnotification "github.com/singaurora/exec-graph/backend/internal/http/endpoint/notification"
	httppersonalaction "github.com/singaurora/exec-graph/backend/internal/http/endpoint/personalaction"
	httpproblem "github.com/singaurora/exec-graph/backend/internal/http/endpoint/problem"
	httpprofile "github.com/singaurora/exec-graph/backend/internal/http/endpoint/profile"
	httpseo "github.com/singaurora/exec-graph/backend/internal/http/endpoint/seo"
	httpskill "github.com/singaurora/exec-graph/backend/internal/http/endpoint/skill"
	"github.com/singaurora/exec-graph/backend/internal/http/router"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/ai"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/mail"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/account"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/catalogue"
	draftpersist "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/draft"
	expressionpersist "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/expression"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/following"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/graph"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/identity"
	mcppersist "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/mcp"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/media"
	notificationpersist "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/notification"
	personalactionpersist "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/personalaction"
	problempersist "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/problem"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/profile"
	seopersist "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/seo"
	skillpersist "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/skill"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/security"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/storage"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"time"
)

// HTTP 装配已实现的读取和身份用例，不执行迁移或导入。
func HTTP(deps *Dependencies, logger *slog.Logger) http.Handler {
	catalogueRepository := catalogue.New(deps.DB)
	identityRepository := identity.New(deps.DB, catalogueRepository)
	identityService := appidentity.New(identityRepository, deps.Sessions, security.Passwords{}, deps.Config.App.SessionTTL(), deps.Config.App.EnableDemoLogin)
	catalogueService := appcatalogue.New(catalogueRepository)
	objects := deps.Objects
	if objects == nil {
		// 测试可只装配数据库依赖；未注入云客户端时显式禁用真实上传。
		objects = storage.Disabled()
	}
	analysisProvider := deps.AnalysisAI
	if analysisProvider == nil {
		analysisProvider = deps.AI
	}
	if analysisProvider == nil {
		analysisProvider = ai.Disabled()
	}
	sender := deps.Mail
	if sender == nil {
		sender = mail.Disabled()
	}
	codeTTL := time.Duration(deps.Config.Mail.CodeTTLMinutes) * time.Minute
	if codeTTL == 0 {
		codeTTL = constants.DefaultCodeTTL
	}
	ready := func(ctx context.Context) error {
		ctx, cancel := context.WithTimeout(ctx, constants.DependencyTimeout)
		defer cancel()
		pool, err := deps.DB.DB()
		if err != nil {
			return err
		}
		if err := pool.PingContext(ctx); err != nil {
			return err
		}
		return deps.Sessions.Ping(ctx)
	}
	mediaService := appmedia.New(media.New(deps.DB), objects, mediaLimits(deps.Config))
	graphService := appgraph.New(graph.New(deps.DB))
	personalActionService := apppersonalaction.New(personalactionpersist.New(deps.DB))
	expressionService := appexpression.New(expressionpersist.New(deps.DB), analysisProvider).WithMedia(mediaService)
	problemService := appproblem.New(problempersist.New(deps.DB), appproblem.NewAIReviewer(problemAIClient{analysisProvider}))
	notificationService := appnotification.New(notificationpersist.New(deps.DB))
	skillService := appskill.New(skillpersist.New(deps.DB))
	mcpTokenService := appmcp.NewTokenService(mcppersist.New(deps.DB))
	mcpDraftService := appmcp.NewDraftService(mcppersist.NewDraftRepository(deps.DB), catalogueService, personalActionService, expressionService, problemService, mediaService)
	seoService := appseo.New(seopersist.New(deps.DB), catalogueService, expressionService, problemService, personalActionService)
	var mediaLimiter httpmedia.RateLimiter
	if deps.Sessions != nil {
		mediaLimiter = deps.Sessions
	}
	mediaGuard := httpmedia.NewReadGuard(mediaLimiter, deps.Config.App.AllowedOrigins, logger)
	return router.New(
		httpidentity.New(identityService),
		httpcatalogue.New(catalogueService, identityService, ready),
		httpdraft.New(appdraft.New(draftpersist.New(deps.DB)), identityService),
		httpgraph.New(graphService, identityService),
		httppersonalaction.New(personalActionService, identityService),
		httpexpression.New(expressionService, identityService),
		httpproblem.New(problemService, identityService),
		httpprofile.New(appprofile.New(profile.New(deps.DB)), identityService),
		httpfollowing.New(appfollowing.New(following.New(deps.DB)), identityService),
		httpmedia.New(mediaService, identityService, mediaGuard),
		httpaccount.New(appaccount.New(account.New(deps.DB, identityRepository), deps.Sessions, sender, security.Passwords{}, identityService, codeTTL), identityService),
		httpnotification.New(notificationService, identityService),
		httpskill.New(skillService, identityService),
		httpmcp.New(mcpTokenService, mcpDraftService, identityService, catalogueService, graphService, personalActionService, expressionService, problemService, mediaService, notificationService, skillService),
		httpseo.New(seoService),
		deps.Config.App.AllowedOrigins, logger, deps.Frontend,
	)
}

type problemAIClient struct {
	provider appai.Provider
}

func (c problemAIClient) Model() string {
	return c.provider.Model()
}

func (c problemAIClient) Complete(ctx context.Context, messages []appproblem.ReviewMessage) (string, error) {
	converted := make([]appai.Message, len(messages))
	for i, msg := range messages {
		converted[i] = appai.Message{Role: msg.Role, Content: msg.Content}
	}
	res, err := c.provider.Complete(ctx, converted)
	if err != nil {
		return "", err
	}
	return res.Content, nil
}
