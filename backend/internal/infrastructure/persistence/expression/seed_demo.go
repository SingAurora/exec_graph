package expression

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"image"
	_ "image/jpeg"
	"time"

	app "github.com/singaurora/exec-graph/backend/internal/application/expression"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/storage/demomedia"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
	"gorm.io/gorm"
)

const idealSeedDatasetName = "exec-graph-switch-v1"
const idealSeedDefaultPassword = "DemoPass123!"

// SeedPaperDemoReport 记录理想产品演示数据重建结果。
type SeedPaperDemoReport struct {
	PrimaryUser string
	Users       int
	Graphs      int
	Actions     int
	Expressions int
	Citations   int
	Problems    int
	Tags        int
}

// SeedPaperDemo 彻底清理历史与测试脏数据，幂等重建覆盖全站核心能力的理想社区数据集；
// 若库中已存在「乔」或「喵酱不熬夜」账号，则严格保留其原 UUID、邮箱、密码与 auth_version，避免中断本地会话。
func SeedPaperDemo(ctx context.Context, db *gorm.DB) (SeedPaperDemoReport, error) {
	var report SeedPaperDemoReport
	err := db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		now := timezone.InChina(time.Now())

		// 1. 先探测需保留的现有图 UUID（例如经典的番茄面图，保持旧书签有效）
		existingGraphUUIDByTitle := map[string]string{}
		var existingGraphs []model.Graph
		if err := tx.Where("deleted_at IS NULL").Find(&existingGraphs).Error; err != nil {
			return err
		}
		for _, g := range existingGraphs {
			if _, ok := existingGraphUUIDByTitle[g.Title]; !ok {
				existingGraphUUIDByTitle[g.Title] = g.UUID
			}
		}

		// 2. 清空全部旧业务表与历史遗留表（保留 users / user_credentials 以便原位更新登录账号）
		tablesToClear := []string{
			"notifications",
			"profile_highlights",
			"user_expression_tags",
			"problem_answers",
			"problem_follows",
			"graph_problems",
			"graph_follows",
			"user_follows",
			"expression_generations",
			"expression_messages",
			"expression_conversations",
			"expression_citations",
			"expression_actions",
			"expressions",
			"personal_action_images",
			"actions",
			"workspace_drafts",
			"idempotency_records",
			"media_retention",
			"media_assets",
			"graphs",
			"seed_imports",
			// 历史遗留节点树/旧 AI 表，彻底清空避免干扰
			"action_references",
			"action_document_versions",
			"action_document_states",
			"action_node_documents",
			"action_images",
			"action_nodes",
			"ai_generation_sources",
			"ai_generation_messages",
			"ai_generations",
			"ai_messages",
			"ai_conversations",
			"expression_comments",
			"expression_likes",
			"expression_stances",
			"document_images",
			"profile_biography_images",
		}
		for _, tbl := range tablesToClear {
			if tx.Migrator().HasTable(tbl) {
				if err := tx.Exec("DELETE FROM `" + tbl + "`").Error; err != nil {
					return fmt.Errorf("清空表 %s: %w", tbl, err)
				}
			}
		}

		// 3. 原位更新或创建 12 位社区实践者，并清理不再需要的旧测试用户（如「林（测试）」）
		userSpecs := idealSeedUsers()
		userID := make(map[string]string, len(userSpecs))
		keepUserUUIDs := make([]string, 0, len(userSpecs))

		for idx, sp := range userSpecs {
			var cred model.UserCredential
			found := tx.Where("email = ?", sp.matchEmail).First(&cred).Error == nil
			loc := sp.locationCode
			ds := idealSeedDatasetName
			createdAt := now.Add(-time.Duration(360-idx*12) * time.Hour)

			if found {
				userID[sp.key] = cred.UserUUID
				keepUserUUIDs = append(keepUserUUIDs, cred.UserUUID)
				if err := tx.Model(&model.User{}).Where("uuid = ?", cred.UserUUID).Updates(map[string]any{
					"name":               sp.name,
					"gender":             sp.gender,
					"biography_markdown": sp.bio,
					"bio_markdown":       sp.bioMarkdown,
					"location_code":      &loc,
					"avatar_asset_uuid":  nil,
					"cover_asset_uuid":   nil,
					"disabled_at":        nil,
					"is_test_account":    true,
					"test_dataset":       &ds,
					"updated_at":         now,
				}).Error; err != nil {
					return fmt.Errorf("更新用户 %s: %w", sp.name, err)
				}
			} else {
				uid := id.Demo("ideal-user", sp.key)
				userID[sp.key] = uid
				keepUserUUIDs = append(keepUserUUIDs, uid)
				if err := tx.Create(&model.User{
					UUID:              uid,
					Name:              sp.name,
					Gender:            sp.gender,
					BiographyMarkdown: sp.bio,
					BioMarkdown:       sp.bioMarkdown,
					LocationCode:      &loc,
					Version:           1,
					IsTestAccount:     true,
					TestDataset:       &ds,
					CreatedAt:         createdAt,
					UpdatedAt:         now,
				}).Error; err != nil {
					return fmt.Errorf("创建用户 %s: %w", sp.name, err)
				}
				if err := tx.Create(&model.UserCredential{
					UserUUID:          uid,
					Email:             sp.fallbackMail,
					Password:          idealSeedDefaultPassword,
					EmailVerifiedAt:   createdAt,
					AuthVersion:       1,
					PasswordChangedAt: createdAt,
					CreatedAt:         createdAt,
					UpdatedAt:         now,
				}).Error; err != nil {
					return fmt.Errorf("创建凭据 %s: %w", sp.fallbackMail, err)
				}
			}
			report.Users++
		}
		if err := tx.Where("user_uuid NOT IN ?", keepUserUUIDs).Delete(&model.UserCredential{}).Error; err != nil {
			return err
		}
		if err := tx.Where("uuid NOT IN ?", keepUserUUIDs).Delete(&model.User{}).Error; err != nil {
			return err
		}
		report.PrimaryUser = fmt.Sprintf("乔 (%s)", userID["qiao"])

		// 辅助：注册内置 demo/v1/* 媒体资产，计算真实尺寸与 sha256 以满足数据库 CHECK 约束
		registerDemoAsset := func(alias, demoFile, ownerUUID, attachedType, attachedUUID string) (*string, error) {
			if demoFile == "" {
				return nil, nil
			}
			key := "demo/v1/" + demoFile
			raw, rerr := (demomedia.Files{}).Read(ctx, key)
			if rerr != nil {
				return nil, rerr
			}
			cfg, _, derr := image.DecodeConfig(bytes.NewReader(raw))
			if derr != nil {
				return nil, fmt.Errorf("解析演示图片 %s 尺寸: %w", demoFile, derr)
			}
			sum := sha256.Sum256(raw)
			mime := "image/jpeg"
			size := uint64(len(raw))
			w, h := uint32(cfg.Width), uint32(cfg.Height)
			assetUUID := id.Demo("ideal-asset", alias)
			aType, aUUID := attachedType, attachedUUID
			if err := tx.Create(&model.MediaAsset{
				UUID:         assetUUID,
				OwnerUUID:    ownerUUID,
				ObjectKey:    key,
				Status:       "ready",
				MIMEType:     &mime,
				ByteSize:     &size,
				Width:        &w,
				Height:       &h,
				SHA256:       sum[:],
				AttachedType: &aType,
				AttachedUUID: &aUUID,
				CreatedAt:    now,
				UpdatedAt:    now,
			}).Error; err != nil {
				return nil, fmt.Errorf("写入演示图片资产 %s: %w", demoFile, err)
			}
			return &assetUUID, nil
		}

		// 4. 创建 6 张引文图并挂载内置头像与封面
		graphSpecs := idealSeedGraphs()
		graphID := make(map[string]string, len(graphSpecs))
		for _, sp := range graphSpecs {
			gid := id.Demo("ideal-graph", sp.key)
			if sp.preferExistingTitle != "" {
				if prev, ok := existingGraphUUIDByTitle[sp.preferExistingTitle]; ok && id.Valid(prev) {
					gid = prev
				}
			}
			graphID[sp.key] = gid
			owner := userID[sp.ownerKey]
			avatarUUID, err := registerDemoAsset(sp.key+"-avatar", sp.avatarDemoFile, owner, "graph", gid)
			if err != nil {
				return err
			}
			coverUUID, err := registerDemoAsset(sp.key+"-cover", sp.coverDemoFile, owner, "graph", gid)
			if err != nil {
				return err
			}
			ts := now.Add(-time.Duration(sp.hoursAgo) * time.Hour)
			if err := tx.Create(&model.Graph{
				UUID:                gid,
				OwnerUUID:           owner,
				Title:               sp.title,
				Description:         sp.description,
				DescriptionMarkdown: sp.descriptionMarkdown,
				AvatarAssetUUID:     avatarUUID,
				CoverAssetUUID:      coverUUID,
				ExpressionPrompt:    sp.expressionPrompt,
				NextNodeNumber:      1,
				Version:             1,
				CreatedAt:           ts,
				UpdatedAt:           ts,
			}).Error; err != nil {
				return fmt.Errorf("创建引文图 %s: %w", sp.title, err)
			}
			report.Graphs++
		}

		// 5. 创建 32 条个人行动库记录与站内配图
		actSpecs := idealSeedActions()
		actID := make(map[string]string, len(actSpecs))
		for _, sp := range actSpecs {
			aid := id.Demo("ideal-action", sp.key)
			actID[sp.key] = aid
			owner := userID[sp.authorKey]
			ts := now.Add(-time.Duration(sp.hoursAgo) * time.Hour)
			if err := tx.Create(&model.PersonalAction{
				UUID:       aid,
				AuthorUUID: owner,
				Title:      sp.title,
				Markdown:   sp.markdown,
				Version:    1,
				CreatedAt:  ts,
				UpdatedAt:  ts,
			}).Error; err != nil {
				return fmt.Errorf("创建个人行动 %s: %w", sp.key, err)
			}
			if sp.demoImageFile != "" {
				assetUUID, err := registerDemoAsset("action-"+sp.key, sp.demoImageFile, owner, "action", aid)
				if err != nil {
					return err
				}
				if err := tx.Create(&model.PersonalActionImage{
					ActionUUID: aid,
					AssetUUID:  assetUUID,
					Position:   1,
					AltText:    sp.demoImageAlt,
				}).Error; err != nil {
					return err
				}
			}
			report.Actions++
		}

		// 6. 预先分配 12 个问题与 35 篇观点的 UUID，便于双向关联
		probSpecs := idealSeedProblems()
		probID := make(map[string]string, len(probSpecs))
		for _, sp := range probSpecs {
			probID[sp.key] = id.Demo("ideal-problem", sp.key)
		}
		exprSpecs := idealSeedExpressions()
		exprID := make(map[string]string, len(exprSpecs))
		exprSpecByKey := make(map[string]seedExprSpec, len(exprSpecs))
		for _, sp := range exprSpecs {
			exprID[sp.key] = id.Demo("ideal-expr", sp.key)
			exprSpecByKey[sp.key] = sp
		}

		// 7. 创建 35 篇观点、多轮 AI 推理对话、生成快照（含规则核验反馈）、依据行动与跨/同图引文
		for _, sp := range exprSpecs {
			uid := exprID[sp.key]
			gid := graphID[sp.graphKey]
			author := userID[sp.authorKey]
			convID := id.Demo("ideal-conv", sp.key)
			ts := now.Add(-time.Duration(sp.hoursAgo) * time.Hour)
			nextSeq := uint32(len(sp.turns)*2 + 1)

			if err := tx.Create(&model.ExpressionConversation{
				UUID:                convID,
				GraphUUID:           gid,
				OwnerUUID:           author,
				ExpressionUUID:      &uid,
				NextMessageSequence: nextSeq,
				Version:             1,
				CreatedAt:           ts,
				UpdatedAt:           ts,
			}).Error; err != nil {
				return err
			}
			var lastAIMsgID string
			for idx, turn := range sp.turns {
				uAuthor := author
				uMsgID := id.Demo("ideal-msg-u", fmt.Sprintf("%s-%d", sp.key, idx))
				aMsgID := id.Demo("ideal-msg-a", fmt.Sprintf("%s-%d", sp.key, idx))
				lastAIMsgID = aMsgID
				tMsg := ts.Add(time.Duration(idx*10) * time.Second)
				if err := tx.Create(&model.ExpressionMessage{
					UUID:             uMsgID,
					ConversationUUID: convID,
					SequenceNumber:   uint32(idx*2 + 1),
					Speaker:          "user",
					AuthorUUID:       &uAuthor,
					Body:             turn.user,
					ConfirmedAt:      &ts,
					CreatedAt:        tMsg,
				}).Error; err != nil {
					return err
				}
				if err := tx.Create(&model.ExpressionMessage{
					UUID:             aMsgID,
					ConversationUUID: convID,
					SequenceNumber:   uint32(idx*2 + 2),
					Speaker:          "ai",
					Body:             turn.ai,
					ConfirmedAt:      &ts,
					CreatedAt:        tMsg.Add(3 * time.Second),
				}).Error; err != nil {
					return err
				}
			}

			actionUUIDs := make([]string, 0, len(sp.actionKeys))
			for _, ak := range sp.actionKeys {
				actionUUIDs = append(actionUUIDs, actID[ak])
			}
			citeInputs := make([]app.CitationInput, 0, len(sp.cites))
			for _, c := range sp.cites {
				citeInputs = append(citeInputs, app.CitationInput{
					SourceExpressionUUID: exprID[c.sourceKey],
					Stance:               c.stance,
					Opinion:              c.opinion,
				})
			}
			actJSON, _ := json.Marshal(actionUUIDs)
			citeJSON, _ := json.Marshal(citeInputs)

			var pUUID *string
			if sp.problemKey != "" {
				pid := probID[sp.problemKey]
				pUUID = &pid
			}
			if err := tx.Create(&model.ExpressionGeneration{
				UUID:                 id.Demo("ideal-gen", sp.key),
				ConversationUUID:     convID,
				GraphUUID:            gid,
				ExpressionUUID:       &uid,
				RequestedByUUID:      author,
				RequestKey:           id.Demo("ideal-req", sp.key),
				Status:               "succeeded",
				InputThroughSequence: nextSeq - 2,
				OutputMessageUUID:    &lastAIMsgID,
				PromptSnapshot:       "基于个人行动实录与明确边界的引文前提，结合问题规则生成可核验的清晰观点。",
				ActionUUIDsJSON:      string(actJSON),
				CitationsJSON:        string(citeJSON),
				ProblemUUID:          pUUID,
				ProblemRuleSatisfied: true,
				ProblemRuleFeedback:  sp.problemRuleFeedback,
				Model:                "deepseek-flash",
				GeneratedTitle:       sp.title,
				GeneratedMarkdown:    sp.markdown,
				CreatedAt:            ts,
				CompletedAt:          &ts,
				ConfirmedAt:          &ts,
			}).Error; err != nil {
				return err
			}

			if err := tx.Create(&model.Expression{
				UUID:             uid,
				GraphUUID:        gid,
				AuthorUUID:       author,
				Title:            sp.title,
				Markdown:         sp.markdown,
				Model:            "deepseek-flash",
				ConversationUUID: &convID,
				Version:          1,
				CreatedAt:        ts,
				UpdatedAt:        ts,
			}).Error; err != nil {
				return fmt.Errorf("创建观点 %s: %w", sp.key, err)
			}
			report.Expressions++

			for idx, aid := range actionUUIDs {
				if err := tx.Create(&model.ExpressionAction{
					ExpressionUUID: uid,
					ActionUUID:     aid,
					SortOrder:      uint16(idx + 1),
					CreatedAt:      ts,
				}).Error; err != nil {
					return err
				}
			}
			for _, cite := range citeInputs {
				if err := tx.Create(&model.ExpressionCitation{
					UUID:                 id.Demo("ideal-cite", sp.key+"->"+cite.SourceExpressionUUID),
					GraphUUID:            gid,
					SourceExpressionUUID: cite.SourceExpressionUUID,
					TargetExpressionUUID: uid,
					Stance:               cite.Stance,
					Opinion:              cite.Opinion,
					CreatedAt:            ts,
				}).Error; err != nil {
					return fmt.Errorf("创建引文 %s: %w", sp.key, err)
				}
				report.Citations++
			}
		}

		// 8. 创建 12 个双类型问题与全部演进回答
		for _, sp := range probSpecs {
			pid := probID[sp.key]
			gid := graphID[sp.graphKey]
			createdAt := now.Add(-time.Duration(sp.hoursAgo) * time.Hour)
			var lastAct time.Time
			ansIDByExpr := make(map[string]string, len(sp.answers))
			for _, ans := range sp.answers {
				ansIDByExpr[ans.exprKey] = id.Demo("ideal-ans", sp.key+"-"+ans.exprKey)
			}

			bestAnsID := ansIDByExpr[sp.bestExprKey]
			bestNodeID := exprID[sp.bestExprKey]
			for _, ans := range sp.answers {
				esp := exprSpecByKey[ans.exprKey]
				ansTs := now.Add(-time.Duration(esp.hoursAgo) * time.Hour).Add(5 * time.Minute)
				if ansTs.After(lastAct) {
					lastAct = ansTs
				}
				var compared *string
				if ans.comparedBestKey != "" {
					cid := ansIDByExpr[ans.comparedBestKey]
					compared = &cid
				}
				if err := tx.Create(&model.ProblemAnswer{
					UUID:                    ansIDByExpr[ans.exprKey],
					ProblemUUID:             pid,
					GraphUUID:               gid,
					NodeUUID:                exprID[ans.exprKey],
					AuthorUUID:              userID[esp.authorKey],
					ExpressionSnapshot:      esp.markdown,
					ReviewStatus:            "accepted",
					ReviewSummary:           ans.summary,
					ReviewReasoningMarkdown: ans.reasoning,
					ReviewModel:             "deepseek-flash",
					ComparedBestAnswerUUID:  compared,
					BestGeneration:          ans.bestGeneration,
					CreatedAt:               ansTs,
				}).Error; err != nil {
					return err
				}
			}
			if lastAct.IsZero() {
				lastAct = createdAt
			}
			if err := tx.Create(&model.GraphProblem{
				UUID:           pid,
				GraphUUID:      gid,
				AuthorUUID:     userID[sp.authorKey],
				Kind:           sp.kind,
				Title:          sp.title,
				RuleText:       sp.ruleText,
				BestAnswerUUID: &bestAnsID,
				BestNodeUUID:   &bestNodeID,
				BestGeneration: sp.bestGen,
				AnswerCount:    uint32(len(sp.answers)),
				Version:        1,
				LastActivityAt: lastAct,
				CreatedAt:      createdAt,
				UpdatedAt:      lastAct,
			}).Error; err != nil {
				return fmt.Errorf("创建问题 %s: %w", sp.key, err)
			}
			report.Problems++
		}

		// 9. 预置私有标签（仅对标签拥有者可见）
		for _, spec := range idealSeedPrivateTags() {
			uUUID := userID[spec.userKey]
			esp := exprSpecByKey[spec.exprKey]
			eUUID := exprID[spec.exprKey]
			gUUID := graphID[esp.graphKey]
			for idx, tag := range spec.tags {
				if err := tx.Create(&model.ExpressionTag{
					UserUUID:       uUUID,
					GraphUUID:      gUUID,
					ExpressionUUID: eUUID,
					Tag:            tag,
					CreatedAt:      now.Add(-time.Duration(24-idx) * time.Hour),
				}).Error; err != nil {
					return err
				}
				report.Tags++
			}
		}

		// 10. 为全部 12 位作者设置精选观点（主页扇形卡片饱满美观）
		for userKey, exprKeys := range idealSeedHighlights() {
			uUUID := userID[userKey]
			for idx, ek := range exprKeys {
				if err := tx.Create(&model.ProfileHighlight{
					UserUUID:  uUUID,
					NodeUUID:  exprID[ek],
					Position:  uint8(idx + 1),
					CreatedAt: now,
				}).Error; err != nil {
					return err
				}
			}
		}

		// 11. 为「乔」与「喵酱不熬夜」建立真实关注网络与新鲜动态通知
		followUsersByAccount := map[string][]string{
			"qiao": {"miao", "shenyan", "linjian", "zhouhe", "luwei", "xiaoman"},
			"miao": {"qiao", "shenyan", "ache", "bailu", "chenyu", "linjian"},
		}
		for followerKey, targets := range followUsersByAccount {
			for _, tk := range targets {
				if err := tx.Create(&model.UserFollow{
					FollowerUUID:     userID[followerKey],
					FollowedUserUUID: userID[tk],
					CreatedAt:        now.Add(-48 * time.Hour),
				}).Error; err != nil {
					return err
				}
			}
		}
		followGraphsByAccount := map[string][]string{
			"qiao": {"g_odyssey", "g_zelda", "g_splatoon", "g_metroid"},
			"miao": {"g_odyssey", "g_zelda", "g_mk8", "g_fe"},
		}
		for userKey, gKeys := range followGraphsByAccount {
			for _, gk := range gKeys {
				if err := tx.Create(&model.GraphFollow{
					UserUUID:  userID[userKey],
					GraphUUID: graphID[gk],
					CreatedAt: now.Add(-48 * time.Hour),
				}).Error; err != nil {
					return err
				}
			}
		}
		followProbsByAccount := map[string][]string{
			"qiao": {"p_od_define", "p_od_discuss", "p_zd_define", "p_sp_define", "p_mt_define"},
			"miao": {"p_zd_define", "p_zd_discuss", "p_od_define", "p_mk_define", "p_fe_define"},
		}
		for userKey, pKeys := range followProbsByAccount {
			for _, pk := range pKeys {
				if err := tx.Create(&model.ProblemFollow{
					UserUUID:    userID[userKey],
					ProblemUUID: probID[pk],
					CreatedAt:   now.Add(-40 * time.Hour),
				}).Error; err != nil {
					return err
				}
			}
		}

		// 生成若干真实未读动态通知（仅针对近 4 天内他人动态）
		for _, recipientKey := range []string{"qiao", "miao"} {
			rUUID := userID[recipientKey]
			followedProbSet := map[string]bool{}
			for _, pk := range followProbsByAccount[recipientKey] {
				followedProbSet[pk] = true
			}
			for _, sp := range exprSpecs {
				if sp.authorKey == recipientKey || sp.hoursAgo > 125 {
					continue
				}
				eUUID := exprID[sp.key]
				gUUID := graphID[sp.graphKey]
				ts := now.Add(-time.Duration(sp.hoursAgo) * time.Hour)
				if sp.problemKey != "" && followedProbSet[sp.problemKey] {
					pid := probID[sp.problemKey]
					if err := tx.Create(&model.Notification{
						UUID:          id.Demo("ideal-notif-prob", recipientKey+":"+sp.key),
						RecipientUUID: rUUID,
						ActorUUID:     userID[sp.authorKey],
						Type:          "problem_answer_accepted",
						GraphUUID:     gUUID,
						NodeUUID:      &eUUID,
						ProblemUUID:   &pid,
						Title:         excerpt(sp.title, 100),
						Excerpt:       excerpt(sp.markdown, 180),
						DedupeKey:     fmt.Sprintf("ideal:%s:prob:%s", recipientKey, sp.key),
						CreatedAt:     ts,
					}).Error; err != nil {
						return err
					}
				}
				for _, c := range sp.cites {
					srcSpec := exprSpecByKey[c.sourceKey]
					if srcSpec.authorKey != recipientKey {
						continue
					}
					srcUUID := exprID[c.sourceKey]
					if err := tx.Create(&model.Notification{
						UUID:           id.Demo("ideal-notif-cite", recipientKey+":"+sp.key+"->"+c.sourceKey),
						RecipientUUID:  rUUID,
						ActorUUID:      userID[sp.authorKey],
						Type:           "citation_created",
						GraphUUID:      gUUID,
						NodeUUID:       &eUUID,
						SourceNodeUUID: &srcUUID,
						Title:          excerpt(sp.title, 100),
						Excerpt:        excerpt(c.opinion, 180),
						DedupeKey:      fmt.Sprintf("ideal:%s:cite:%s:%s", recipientKey, sp.key, c.sourceKey),
						CreatedAt:      ts.Add(2 * time.Minute),
					}).Error; err != nil {
						return err
					}
				}
			}
		}

		return nil
	})
	return report, err
}
