// Package schema 通过有版本记录的 Go/GORM 迁移管理表结构。
package schema

import (
	"context"
	"fmt"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"gorm.io/gorm"
)

// Models 明确列出本版本所有持久化模型，不包含 ORM 关联。
func Models() []any {
	return append(
		initialModels(),
		&model.MediaRetention{},
		&model.NodeDocument{},
		&model.ExpressionStance{},
		&model.GraphProblem{},
		&model.ProblemAnswer{},
		&model.ProblemFollow{},
		&model.PersonalAction{},
		&model.PersonalActionImage{},
		&model.Expression{},
		&model.ExpressionAction{},
		&model.ExpressionCitation{},
		&model.ExpressionConversation{},
		&model.ExpressionMessage{},
		&model.ExpressionGeneration{},
		&model.MCPToken{},
		&model.MCPDraft{},
		&model.UserSkill{},
		&model.ActionSkill{},
	)
}

func initialModels() []any {
	return []any{&model.User{}, &model.UserCredential{}, &model.MediaAsset{}, &model.WorkspaceDraft{}, &model.Graph{}, &model.ActionNode{}, &model.DocumentVersion{}, &model.DocumentState{}, &model.ActionReference{}, &model.AIConversation{}, &model.AIMessage{}, &model.AIGeneration{}, &model.GenerationMessage{}, &model.GenerationSource{}, &model.UserFollow{}, &model.GraphFollow{}, &model.ProfileHighlight{}, &model.IdempotencyRecord{}, &model.ActionImage{}, &model.DocumentImage{}, &model.BiographyImage{}, &model.SeedImport{}}
}

// Migrate 仅由管理命令调用，拒绝接管无迁移记录的旧业务表。
func Migrate(ctx context.Context, db *gorm.DB) error {
	return db.WithContext(ctx).Connection(func(conn *gorm.DB) error {
		conn = conn.Session(&gorm.Session{NewDB: true})
		// MySQL 的 DDL 隐式提交，使用同一连接上的管理锁串行执行迁移。
		name := "exec_graph:migrate:" + conn.Migrator().CurrentDatabase()
		if len(name) > 64 {
			name = name[:64]
		}
		var acquired int
		if err := conn.Raw("SELECT GET_LOCK(?, 5)", name).Scan(&acquired).Error; err != nil {
			return fmt.Errorf("获取迁移锁: %w", err)
		}
		if acquired != 1 {
			return fmt.Errorf("另一个迁移正在执行")
		}
		defer conn.Exec("SELECT RELEASE_LOCK(?)", name)
		if !conn.Migrator().HasTable(&model.SchemaVersion{}) {
			for _, table := range Models() {
				if conn.Migrator().HasTable(table) {
					return fmt.Errorf("目标库存在未受本迁移管理的业务表，请选择独立的新 schema")
				}
			}
			if err := conn.AutoMigrate(&model.SchemaVersion{}); err != nil {
				return fmt.Errorf("初始化迁移记录: %w", err)
			}
		}
		var applied uint64
		if err := conn.Model(&model.SchemaVersion{}).Select("COALESCE(MAX(version), 0)").Scan(&applied).Error; err != nil {
			return err
		}
		if applied > constants.LatestSchemaVersion {
			return fmt.Errorf("数据库版本高于当前应用，禁止降级")
		}
		if applied == constants.LatestSchemaVersion {
			return Check(ctx, conn)
		}
		if applied < 1 {
			for _, table := range initialModels() {
				if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(table); err != nil {
					return fmt.Errorf("执行 GORM 初始迁移 %T: %w", table, err)
				}
			}
			if err := conn.Create(&model.SchemaVersion{Version: 1, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录迁移版本: %w", err)
			}
		}
		if applied < 2 {
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(&model.MediaRetention{}); err != nil {
				return fmt.Errorf("添加上传资产保留记录: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 2, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录上传资产迁移版本: %w", err)
			}
		}
		if applied < 3 {
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(&model.User{}); err != nil {
				return fmt.Errorf("添加用户所在地字段: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 3, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录所在地迁移版本: %w", err)
			}
		}
		if applied < 4 {
			if conn.Migrator().HasConstraint(&model.AIConversation{}, "ck_ai_conversations") {
				if err := conn.Migrator().DropConstraint(&model.AIConversation{}, "ck_ai_conversations"); err != nil {
					return fmt.Errorf("移除旧 AI 对话约束: %w", err)
				}
			}
			if conn.Migrator().HasIndex(&model.AIConversation{}, "uq_ai_conversations_node") {
				if err := conn.Migrator().DropIndex(&model.AIConversation{}, "uq_ai_conversations_node"); err != nil {
					return fmt.Errorf("调整 AI 对话节点索引: %w", err)
				}
			}
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(&model.AIConversation{}); err != nil {
				return fmt.Errorf("添加独立 AI 对话类型: %w", err)
			}
			if conn.Migrator().HasConstraint(&model.AIGeneration{}, "ck_ai_generations") {
				if err := conn.Migrator().DropConstraint(&model.AIGeneration{}, "ck_ai_generations"); err != nil {
					return fmt.Errorf("移除旧 AI 生成约束: %w", err)
				}
			}
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(&model.AIGeneration{}); err != nil {
				return fmt.Errorf("添加约定生成结果字段: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 4, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录约定生成迁移版本: %w", err)
			}
		}
		if applied < 5 {
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(&model.NodeDocument{}); err != nil {
				return fmt.Errorf("添加节点文档状态: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 5, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录节点文档迁移版本: %w", err)
			}
		}
		if applied < 6 {
			// 旧库中的 DATETIME 由 UTC 墙钟写入；切换连接默认东八区前先平移已有值。
			// 全新库 applied=0，不需要平移，避免新写入的数据被重复加八小时。
			if applied > 0 {
				if err := shiftDatetimesToChina(conn); err != nil {
					return err
				}
			}
			if err := conn.Create(&model.SchemaVersion{Version: 6, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录东八区迁移版本: %w", err)
			}
		}
		if applied < 7 {
			if conn.Migrator().HasTable("legacy_aliases") {
				if err := conn.Exec("DROP TABLE IF EXISTS `legacy_aliases`").Error; err != nil {
					return fmt.Errorf("删除旧短 ID 别名表: %w", err)
				}
			}
			if err := conn.Create(&model.SchemaVersion{Version: 7, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录短 ID 清理迁移版本: %w", err)
			}
		}
		if applied < 8 {
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(&model.User{}); err != nil {
				return fmt.Errorf("扩展昵称长度: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 8, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录昵称长度迁移版本: %w", err)
			}
		}
		if applied < 9 {
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(&model.UserCredential{}); err != nil {
				return fmt.Errorf("收窄邮箱长度: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 9, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录邮箱长度迁移版本: %w", err)
			}
		}
		if applied < 11 {
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(&model.MediaAsset{}); err != nil {
				return fmt.Errorf("增加图片 owner: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 11, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录图片 owner 迁移版本: %w", err)
			}
		}
		if applied < 13 {
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(&model.WorkspaceDraft{}); err != nil {
				return fmt.Errorf("创建云端草稿表: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 13, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录云端草稿迁移版本: %w", err)
			}
		}
		if applied < 20 {
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(&model.Notification{}); err != nil {
				return fmt.Errorf("创建通知表: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 20, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录通知迁移版本: %w", err)
			}
		}
		if applied < 21 {
			for _, statement := range []string{"UPDATE graphs SET context_guide = ''", "UPDATE action_nodes SET context_guide_snapshot = ''", "UPDATE ai_generations SET context_guide_snapshot = ''"} {
				if err := conn.Exec(statement).Error; err != nil {
					return fmt.Errorf("清空历史 AI 指引: %w", err)
				}
			}
			if err := conn.Create(&model.SchemaVersion{Version: 21, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录 AI 指引清理迁移版本: %w", err)
			}
		}
		if applied < 22 {
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(&model.Graph{}); err != nil {
				return fmt.Errorf("添加图级提示词列: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 22, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录图级提示词迁移版本: %w", err)
			}
		}
		if applied < 23 {
			// 第 24 版重建了引用表，第 23 版的旧约束已淘汰，只保留版本号。
			if err := conn.Create(&model.SchemaVersion{Version: 23, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录已淘汰的引用迁移版本: %w", err)
			}
		}
		if applied < 28 {
			// 每个节点增加图内展示用 6 位随机标识；旧节点回填后建立唯一索引。
			var codeColumn int64
			if err := conn.Raw("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'action_nodes' AND column_name = 'node_code'").Scan(&codeColumn).Error; err != nil {
				return fmt.Errorf("检查节点标识列: %w", err)
			}
			if codeColumn == 0 {
				if err := conn.Exec("ALTER TABLE action_nodes ADD COLUMN node_code char(6) CHARACTER SET ascii COLLATE ascii_bin NULL").Error; err != nil {
					return fmt.Errorf("添加节点标识列: %w", err)
				}
			}
			var nodes []struct{ UUID string }
			if err := conn.Table("action_nodes").Select("uuid").Where("node_code IS NULL OR node_code = ''").Order("id").Scan(&nodes).Error; err != nil {
				return fmt.Errorf("读取待回填节点: %w", err)
			}
			used := map[string]bool{}
			for _, node := range nodes {
				code := ""
				for attempt := 0; attempt < 30; attempt++ {
					candidate, err := id.NewNodeCode()
					if err != nil {
						return err
					}
					var count int64
					if err := conn.Table("action_nodes").Where("node_code = ?", candidate).Count(&count).Error; err != nil {
						return fmt.Errorf("检查节点标识重复: %w", err)
					}
					if count == 0 && !used[candidate] {
						code = candidate
						break
					}
				}
				if code == "" {
					return fmt.Errorf("生成节点标识失败")
				}
				used[code] = true
				if err := conn.Exec("UPDATE action_nodes SET node_code = ? WHERE uuid = ?", code, node.UUID).Error; err != nil {
					return fmt.Errorf("回填节点标识: %w", err)
				}
			}
			if err := conn.Exec("ALTER TABLE action_nodes MODIFY COLUMN node_code char(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL").Error; err != nil {
				return fmt.Errorf("固定节点标识列: %w", err)
			}
			var indexCount int64
			if err := conn.Raw("SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'action_nodes' AND index_name = 'uq_action_nodes_code'").Scan(&indexCount).Error; err != nil {
				return fmt.Errorf("检查节点标识索引: %w", err)
			}
			if indexCount == 0 {
				if err := conn.Exec("CREATE UNIQUE INDEX uq_action_nodes_code ON action_nodes (node_code)").Error; err != nil {
					return fmt.Errorf("创建节点标识索引: %w", err)
				}
			}
			if err := conn.Create(&model.SchemaVersion{Version: 28, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录节点标识迁移版本: %w", err)
			}
		}
		if applied < 31 {
			for _, item := range []struct{ table, column, comment string }{
				{"users", "bio_markdown", "是否按 Markdown 渲染个人简介"},
				{"graphs", "description_markdown", "是否按 Markdown 渲染图简介"},
			} {
				var count int64
				if err := conn.Raw("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?", item.table, item.column).Scan(&count).Error; err != nil {
					return fmt.Errorf("检查 Markdown 开关列: %w", err)
				}
				if count == 0 {
					if err := conn.Exec("ALTER TABLE `" + item.table + "` ADD COLUMN `" + item.column + "` tinyint(1) NOT NULL DEFAULT 0 COMMENT '" + item.comment + "'").Error; err != nil {
						return fmt.Errorf("添加 Markdown 开关列: %w", err)
					}
				}
			}
			if err := conn.Create(&model.SchemaVersion{Version: 31, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录 Markdown 开关迁移版本: %w", err)
			}
		}
		if applied < 32 {
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(&model.ExpressionStance{}); err != nil {
				return fmt.Errorf("添加表达轻表态表: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 32, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录表达轻表态迁移版本: %w", err)
			}
		}
		if applied < 33 {
			if conn.Migrator().HasConstraint(&model.ExpressionStance{}, "ck_expression_stances") {
				if err := conn.Migrator().DropConstraint(&model.ExpressionStance{}, "ck_expression_stances"); err != nil {
					return fmt.Errorf("移除旧表达轻表态约束: %w", err)
				}
			}
			if err := conn.Exec("ALTER TABLE `expression_stances` ADD CONSTRAINT `ck_expression_stances` CHECK ((stance = 'adopt') OR ((stance IN ('doubt', 'reject')) AND (CHAR_LENGTH(TRIM(opinion)) > 0)))").Error; err != nil {
				return fmt.Errorf("更新表达轻表态约束: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 33, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录表达轻表态约束迁移版本: %w", err)
			}
		}
		if applied < 34 {
			if conn.Migrator().HasConstraint(&model.ExpressionStance{}, "ck_expression_stances") {
				if err := conn.Migrator().DropConstraint(&model.ExpressionStance{}, "ck_expression_stances"); err != nil {
					return fmt.Errorf("移除旧表达轻表态约束: %w", err)
				}
			}
			if err := conn.Exec("ALTER TABLE `expression_stances` ADD CONSTRAINT `ck_expression_stances` CHECK (stance IN ('adopt', 'doubt', 'reject'))").Error; err != nil {
				return fmt.Errorf("放宽表达轻表态约束: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 34, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录表达轻表态选填迁移版本: %w", err)
			}
		}
		if applied < 30 {
			if conn.Migrator().HasConstraint(&model.Notification{}, "ck_notifications") {
				if err := conn.Migrator().DropConstraint(&model.Notification{}, "ck_notifications"); err != nil {
					return fmt.Errorf("移除旧通知约束: %w", err)
				}
			}
			if err := conn.Exec("ALTER TABLE `notifications` ADD CONSTRAINT `ck_notifications` CHECK (type IN ('expression_published', 'citation_created'))").Error; err != nil {
				return fmt.Errorf("添加引用通知约束: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 30, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录引用通知迁移版本: %w", err)
			}
		}
		if applied < 29 {
			// 统一重新生成所有节点标识，保证每个标识同时包含大写、小写和数字。
			var nodes []struct{ UUID string }
			if err := conn.Table("action_nodes").Select("uuid").Order("id").Scan(&nodes).Error; err != nil {
				return fmt.Errorf("读取节点标识: %w", err)
			}
			used := map[string]bool{}
			for _, node := range nodes {
				code := ""
				for attempt := 0; attempt < 30; attempt++ {
					candidate, err := id.NewNodeCode()
					if err != nil {
						return err
					}
					var count int64
					if err := conn.Table("action_nodes").Where("node_code = ? AND uuid <> ?", candidate, node.UUID).Count(&count).Error; err != nil {
						return fmt.Errorf("检查节点标识重复: %w", err)
					}
					if count == 0 && !used[candidate] {
						code = candidate
						break
					}
				}
				if code == "" {
					return fmt.Errorf("生成节点标识失败")
				}
				used[code] = true
				if err := conn.Exec("UPDATE action_nodes SET node_code = ? WHERE uuid = ?", code, node.UUID).Error; err != nil {
					return fmt.Errorf("更新节点标识: %w", err)
				}
			}
			if err := conn.Create(&model.SchemaVersion{Version: 29, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录节点标识格式迁移版本: %w", err)
			}
		}
		if applied < 27 {
			var count int64
			if err := conn.Raw("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'graphs' AND column_name = 'action_prompt'").Scan(&count).Error; err != nil {
				return fmt.Errorf("检查行动提示词列: %w", err)
			}
			if count > 0 {
				if err := conn.Exec("ALTER TABLE graphs DROP COLUMN action_prompt").Error; err != nil {
					return fmt.Errorf("移除行动提示词列: %w", err)
				}
			}
			if err := conn.Create(&model.SchemaVersion{Version: 27, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录表达提示词迁移版本: %w", err)
			}
		}
		if applied < 26 {
			// 引用从 Action 改为其他人的表达：保存来源表达版本、表达快照和观点。
			if !conn.Migrator().HasColumn(&model.ActionReference{}, "SourceExpressionVersionUUID") {
				if err := conn.Migrator().AddColumn(&model.ActionReference{}, "SourceExpressionVersionUUID"); err != nil {
					return fmt.Errorf("添加引用表达版本列: %w", err)
				}
			}
			if !conn.Migrator().HasColumn(&model.ActionReference{}, "Opinion") {
				if err := conn.Migrator().AddColumn(&model.ActionReference{}, "Opinion"); err != nil {
					return fmt.Errorf("添加引用观点列: %w", err)
				}
			}
			if !conn.Migrator().HasColumn(&model.GenerationSource{}, "Opinion") {
				if err := conn.Migrator().AddColumn(&model.GenerationSource{}, "Opinion"); err != nil {
					return fmt.Errorf("添加生成来源观点列: %w", err)
				}
			}
			for _, name := range []string{"ck_action_references", "ck_ai_generation_sources"} {
				if conn.Migrator().HasConstraint(&model.ActionReference{}, name) {
					if err := conn.Migrator().DropConstraint(&model.ActionReference{}, name); err != nil {
						return fmt.Errorf("移除旧引用约束 %s: %w", name, err)
					}
				}
			}
			if conn.Migrator().HasConstraint(&model.GenerationSource{}, "ck_ai_generation_sources") {
				if err := conn.Migrator().DropConstraint(&model.GenerationSource{}, "ck_ai_generation_sources"); err != nil {
					return fmt.Errorf("移除旧生成来源约束: %w", err)
				}
			}
			for _, statement := range []string{
				`UPDATE action_references r
				 JOIN action_document_states s ON s.node_uuid = r.source_node_uuid AND s.kind = 'expression'
				 JOIN action_document_versions v ON v.uuid = s.effective_version_uuid
				 SET r.source_expression_version_uuid = s.effective_version_uuid, r.snapshot = v.markdown`,
				`UPDATE ai_generation_sources g
				 JOIN action_document_states s ON s.node_uuid = g.source_node_uuid AND s.kind = 'expression'
				 JOIN action_document_versions v ON v.uuid = s.effective_version_uuid
				 SET g.source_expression_version_uuid = s.effective_version_uuid, g.snapshot = v.markdown`,
			} {
				if err := conn.Exec(statement).Error; err != nil {
					return fmt.Errorf("迁移引用表达快照: %w", err)
				}
			}
			for _, table := range []string{"action_references", "ai_generation_sources"} {
				var count int64
				if err := conn.Raw("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = 'reason'", table).Scan(&count).Error; err != nil {
					return fmt.Errorf("检查旧引用理由列: %w", err)
				}
				if count > 0 {
					if err := conn.Exec("UPDATE `" + table + "` SET opinion = COALESCE(opinion, reason)").Error; err != nil {
						return fmt.Errorf("迁移引用观点: %w", err)
					}
				}
			}
			for _, statement := range []string{
				"UPDATE action_references SET opinion = '未填写观点' WHERE stance <> 'adopt' AND opinion IS NULL",
				"UPDATE ai_generation_sources SET opinion = '未填写观点' WHERE stance <> 'adopt' AND opinion IS NULL",
			} {
				if err := conn.Exec(statement).Error; err != nil {
					return fmt.Errorf("补齐旧引用观点: %w", err)
				}
			}
			for _, table := range []string{"action_references", "ai_generation_sources"} {
				var count int64
				if err := conn.Raw("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = 'reason'", table).Scan(&count).Error; err != nil {
					return fmt.Errorf("检查旧引用理由列: %w", err)
				}
				if count > 0 {
					if err := conn.Exec("ALTER TABLE `" + table + "` DROP COLUMN reason").Error; err != nil {
						return fmt.Errorf("移除旧引用理由列: %w", err)
					}
				}
			}
			if err := conn.Exec("ALTER TABLE `action_references` ADD CONSTRAINT `ck_action_references` CHECK ((kind IN ('primary', 'citation')) AND (source_node_version > 0) AND (stance IN ('adopt', 'doubt', 'reject')) AND (kind <> 'citation' OR source_expression_version_uuid IS NOT NULL) AND (stance = 'adopt' OR (opinion IS NOT NULL AND CHAR_LENGTH(TRIM(opinion)) > 0)))").Error; err != nil {
				return fmt.Errorf("添加表达引用约束: %w", err)
			}
			if err := conn.Exec("ALTER TABLE `ai_generation_sources` ADD CONSTRAINT `ck_ai_generation_sources` CHECK ((kind IN ('primary', 'citation')) AND (source_node_version > 0) AND (stance IN ('adopt', 'doubt', 'reject')) AND (stance = 'adopt' OR (opinion IS NOT NULL AND CHAR_LENGTH(TRIM(opinion)) > 0)))").Error; err != nil {
				return fmt.Errorf("添加生成来源表达约束: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 26, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录表达引用迁移版本: %w", err)
			}
		}
		if applied < 25 {
			// v24 的模型已移除 AgreementPrompt，HasColumn 无法再识别旧列；直接按 information_schema 删除。
			var count int64
			if err := conn.Raw("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'graphs' AND column_name = 'agreement_prompt'").Scan(&count).Error; err != nil {
				return fmt.Errorf("检查图约定提示词列: %w", err)
			}
			if count > 0 {
				if err := conn.Exec("ALTER TABLE graphs DROP COLUMN agreement_prompt").Error; err != nil {
					return fmt.Errorf("移除图约定提示词列: %w", err)
				}
			}
			if err := conn.Create(&model.SchemaVersion{Version: 25, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录图提示词清理迁移版本: %w", err)
			}
		}
		if applied < 24 {
			// 引用模型不再使用约定；旧测试数据已清空，重建 action_references。
			for _, table := range []string{"ai_generation_sources", "ai_generation_messages", "ai_messages", "ai_generations", "ai_conversations", "action_document_versions", "action_document_states", "action_node_documents", "action_references"} {
				if err := conn.Exec("DROP TABLE IF EXISTS `" + table + "`").Error; err != nil {
					return fmt.Errorf("重建引用模型表 %s: %w", table, err)
				}
			}
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(
				&model.ActionReference{}, &model.DocumentVersion{}, &model.DocumentState{}, &model.NodeDocument{},
				&model.AIConversation{}, &model.AIMessage{}, &model.AIGeneration{}, &model.GenerationMessage{}, &model.GenerationSource{},
			); err != nil {
				return fmt.Errorf("创建引用模型表: %w", err)
			}
			if conn.Migrator().HasColumn(&model.Graph{}, "AgreementPrompt") {
				if err := conn.Migrator().DropColumn(&model.Graph{}, "AgreementPrompt"); err != nil {
					return fmt.Errorf("移除图约定提示词: %w", err)
				}
			}
			for _, statement := range []string{
				"DELETE FROM action_document_versions WHERE kind = 'agreement'",
				"DELETE FROM action_document_states WHERE kind = 'agreement'",
				"DELETE FROM action_node_documents WHERE kind = 'agreement'",
			} {
				if err := conn.Exec(statement).Error; err != nil {
					return fmt.Errorf("清理约定文档: %w", err)
				}
			}
			if err := conn.Create(&model.SchemaVersion{Version: 24, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录引用模型迁移版本: %w", err)
			}
		}
		if applied < 19 {
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(&model.ExpressionLike{}); err != nil {
				return fmt.Errorf("创建表达点赞表: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 19, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录表达点赞迁移版本: %w", err)
			}
		}
		if applied < 18 {
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(&model.ExpressionComment{}); err != nil {
				return fmt.Errorf("创建表达评论表: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 18, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录表达评论迁移版本: %w", err)
			}
		}
		if applied < 17 {
			if !conn.Migrator().HasColumn(&model.AIGeneration{}, "ExpressionTitle") {
				if err := conn.Migrator().AddColumn(&model.AIGeneration{}, "ExpressionTitle"); err != nil {
					return fmt.Errorf("增加生成表达标题列: %w", err)
				}
			}
			if err := conn.Create(&model.SchemaVersion{Version: 17, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录生成表达标题迁移版本: %w", err)
			}
		}
		if applied < 16 {
			if err := conn.Migrator().AlterColumn(&model.UserCredential{}, "Password"); err != nil {
				return fmt.Errorf("扩展测试账号密码列: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 16, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录测试账号密码迁移版本: %w", err)
			}
		}
		if applied < 15 {
			if !conn.Migrator().HasColumn(&model.ActionNode{}, "ExpressionTitle") {
				if err := conn.Migrator().AddColumn(&model.ActionNode{}, "ExpressionTitle"); err != nil {
					return fmt.Errorf("增加表达标题列: %w", err)
				}
			}
			if err := conn.Exec("UPDATE action_nodes SET expression_title = LEFT(title, 32) WHERE expression_title = ''").Error; err != nil {
				return fmt.Errorf("回填表达标题: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 15, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录表达标题迁移版本: %w", err)
			}
		}
		if applied < 14 {
			// 旧数据可能超过新上限；MySQL 严格模式下必须先截断才能缩小列。
			if err := conn.Exec(fmt.Sprintf("UPDATE graphs SET title = LEFT(title, %d) WHERE CHAR_LENGTH(title) > %d", constants.GraphTitleLimit, constants.GraphTitleLimit)).Error; err != nil {
				return fmt.Errorf("截断旧图标题: %w", err)
			}
			if err := conn.Exec(fmt.Sprintf("UPDATE graphs SET description = LEFT(description, %d) WHERE CHAR_LENGTH(description) > %d", constants.GraphDescriptionLimit, constants.GraphDescriptionLimit)).Error; err != nil {
				return fmt.Errorf("截断旧图简介: %w", err)
			}
			if err := conn.Migrator().AlterColumn(&model.Graph{}, "Title"); err != nil {
				return fmt.Errorf("调整图标题长度: %w", err)
			}
			if err := conn.Migrator().AlterColumn(&model.Graph{}, "Description"); err != nil {
				return fmt.Errorf("调整图简介长度: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 14, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录图资料长度迁移版本: %w", err)
			}
		}
		if applied < 12 {
			statements := []string{
				"UPDATE media_assets a JOIN users u ON u.avatar_asset_uuid = a.uuid OR u.cover_asset_uuid = a.uuid SET a.attached_type = 'profile', a.attached_uuid = u.uuid WHERE a.attached_uuid IS NULL AND a.status <> 'deleted'",
				"UPDATE media_assets a JOIN graphs g ON g.avatar_asset_uuid = a.uuid OR g.cover_asset_uuid = a.uuid SET a.attached_type = 'graph', a.attached_uuid = g.uuid WHERE a.attached_uuid IS NULL AND a.status <> 'deleted'",
				"UPDATE media_assets a JOIN action_images i ON i.asset_uuid = a.uuid SET a.attached_type = 'action', a.attached_uuid = i.node_uuid WHERE a.attached_uuid IS NULL AND a.status <> 'deleted'",
				"UPDATE media_assets a JOIN document_images i ON i.asset_uuid = a.uuid SET a.attached_type = 'document', a.attached_uuid = i.document_version_uuid WHERE a.attached_uuid IS NULL AND a.status <> 'deleted'",
				"UPDATE media_assets a JOIN profile_biography_images i ON i.asset_uuid = a.uuid SET a.attached_type = 'profile', a.attached_uuid = i.user_uuid WHERE a.attached_uuid IS NULL AND a.status <> 'deleted'",
			}
			for _, statement := range statements {
				if err := conn.Exec(statement).Error; err != nil {
					return fmt.Errorf("回填图片 owner: %w", err)
				}
			}
			if err := conn.Create(&model.SchemaVersion{Version: 12, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录图片 owner 回填版本: %w", err)
			}
		}
		if applied < 10 {
			if conn.Migrator().HasColumn(&model.UserCredential{}, "password_hash") {
				if conn.Migrator().HasConstraint(&model.UserCredential{}, "ck_user_credentials") {
					if err := conn.Migrator().DropConstraint(&model.UserCredential{}, "ck_user_credentials"); err != nil {
						return fmt.Errorf("移除旧密码检查约束: %w", err)
					}
				}
				// 旧值是 Argon2id，无法还原明文；demo 阶段统一覆盖为已知密码。
				if err := conn.Exec("UPDATE `user_credentials` SET `password_hash` = ?", constants.DemoPassword).Error; err != nil {
					return fmt.Errorf("重置 demo 密码: %w", err)
				}
				if err := conn.Migrator().RenameColumn(&model.UserCredential{}, "password_hash", "password"); err != nil {
					return fmt.Errorf("重命名密码列: %w", err)
				}
			}
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(&model.UserCredential{}); err != nil {
				return fmt.Errorf("切换 demo 密码列: %w", err)
			}
			if !conn.Migrator().HasConstraint(&model.UserCredential{}, "ck_user_credentials") {
				if err := conn.Exec("ALTER TABLE `user_credentials` ADD CONSTRAINT `ck_user_credentials` CHECK (CHAR_LENGTH(`password`) > 0 AND `auth_version` > 0)").Error; err != nil {
					return fmt.Errorf("添加 demo 密码检查约束: %w", err)
				}
			}
			if err := conn.Create(&model.SchemaVersion{Version: 10, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录 demo 明文密码迁移版本: %w", err)
			}
		}
		if applied < 35 {
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(&model.GraphProblem{}, &model.ProblemAnswer{}); err != nil {
				return fmt.Errorf("添加图下问题与回答表: %w", err)
			}
			var problemCol int64
			if err := conn.Raw("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'notifications' AND column_name = 'problem_uuid'").Scan(&problemCol).Error; err != nil {
				return fmt.Errorf("检查通知问题列: %w", err)
			}
			if problemCol == 0 {
				if err := conn.Exec("ALTER TABLE `notifications` ADD COLUMN `problem_uuid` char(36) CHARACTER SET ascii COLLATE ascii_bin NULL").Error; err != nil {
					return fmt.Errorf("添加通知问题列: %w", err)
				}
			}
			var problemIdx int64
			if err := conn.Raw("SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'notifications' AND index_name = 'ix_notifications_problem'").Scan(&problemIdx).Error; err != nil {
				return fmt.Errorf("检查通知问题索引: %w", err)
			}
			if problemIdx == 0 {
				if err := conn.Exec("CREATE INDEX `ix_notifications_problem` ON `notifications` (`problem_uuid`)").Error; err != nil {
					return fmt.Errorf("创建通知问题索引: %w", err)
				}
			}
			if conn.Migrator().HasConstraint(&model.Notification{}, "ck_notifications") {
				if err := conn.Migrator().DropConstraint(&model.Notification{}, "ck_notifications"); err != nil {
					return fmt.Errorf("移除旧通知约束: %w", err)
				}
			}
			if err := conn.Exec("ALTER TABLE `notifications` ADD CONSTRAINT `ck_notifications` CHECK (type IN ('expression_published', 'citation_created', 'problem_best_replaced'))").Error; err != nil {
				return fmt.Errorf("更新通知类型约束: %w", err)
			}
			var edgeIdxCols int64
			if err := conn.Raw("SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'action_references' AND index_name = 'uq_action_references_edge'").Scan(&edgeIdxCols).Error; err != nil {
				return fmt.Errorf("检查引用唯一索引: %w", err)
			}
			if edgeIdxCols > 0 && edgeIdxCols < 3 {
				if err := conn.Exec("DROP INDEX `uq_action_references_edge` ON `action_references`").Error; err != nil {
					return fmt.Errorf("移除旧引用唯一索引: %w", err)
				}
				edgeIdxCols = 0
			}
			if edgeIdxCols == 0 {
				if err := conn.Exec("CREATE UNIQUE INDEX `uq_action_references_edge` ON `action_references` (`target_node_uuid`, `source_node_uuid`, `kind`)").Error; err != nil {
					return fmt.Errorf("重建引用唯一索引: %w", err)
				}
			}
			if err := conn.Create(&model.SchemaVersion{Version: 35, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录问题域与自引用放开迁移版本: %w", err)
			}
		}
		if applied < 36 {
			if conn.Migrator().HasColumn(&model.GraphProblem{}, "description_markdown") {
				if err := conn.Migrator().DropColumn(&model.GraphProblem{}, "description_markdown"); err != nil {
					return fmt.Errorf("删除问题背景列: %w", err)
				}
			}
			if err := conn.Create(&model.SchemaVersion{Version: 36, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录问题正文迁移版本: %w", err)
			}
		}
		if applied < 37 {
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(&model.ProblemFollow{}); err != nil {
				return fmt.Errorf("创建话题关注表: %w", err)
			}
			if err := conn.Where("type = ?", "expression_published").Delete(&model.Notification{}).Error; err != nil {
				return fmt.Errorf("移除图关注产生的表达通知: %w", err)
			}
			if err := conn.Migrator().AlterColumn(&model.Notification{}, "NodeUUID"); err != nil {
				return fmt.Errorf("允许无回答节点的话题规则通知: %w", err)
			}
			if conn.Migrator().HasConstraint(&model.Notification{}, "ck_notifications") {
				if err := conn.Migrator().DropConstraint(&model.Notification{}, "ck_notifications"); err != nil {
					return fmt.Errorf("移除旧通知约束: %w", err)
				}
			}
			if err := conn.Exec("ALTER TABLE `notifications` ADD CONSTRAINT `ck_notifications` CHECK (type IN ('problem_answer_accepted', 'problem_rule_updated', 'citation_created', 'problem_best_replaced'))").Error; err != nil {
				return fmt.Errorf("更新话题通知约束: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 37, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录话题关注迁移版本: %w", err)
			}
		}
		if applied < 38 {
			if conn.Migrator().HasConstraint(&model.GraphProblem{}, "ck_graph_problems_citation_rule") {
				if err := conn.Migrator().DropConstraint(&model.GraphProblem{}, "ck_graph_problems_citation_rule"); err != nil {
					return fmt.Errorf("移除结构化问题引用规则约束: %w", err)
				}
			}
			if conn.Migrator().HasColumn(&model.GraphProblem{}, "citation_rule") {
				if err := conn.Migrator().DropColumn(&model.GraphProblem{}, "citation_rule"); err != nil {
					return fmt.Errorf("移除结构化问题引用规则: %w", err)
				}
			}
			if err := conn.Create(&model.SchemaVersion{Version: 38, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录问题 Markdown 规则迁移版本: %w", err)
			}
		}
		if applied < 39 {
			paperModels := []any{
				&model.PersonalAction{},
				&model.PersonalActionImage{},
				&model.Expression{},
				&model.ExpressionAction{},
				&model.ExpressionCitation{},
				&model.ExpressionConversation{},
				&model.ExpressionMessage{},
				&model.ExpressionGeneration{},
			}
			for _, table := range paperModels {
				if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(table); err != nil {
					return fmt.Errorf("创建论文平台新模型表 %T: %w", table, err)
				}
			}
			if err := conn.Create(&model.SchemaVersion{Version: 39, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录论文平台模型迁移版本: %w", err)
			}
		}
		if applied < 40 {
			if err := conn.Session(&gorm.Session{NewDB: true}).AutoMigrate(&model.ExpressionGeneration{}); err != nil {
				return fmt.Errorf("升级表达生成记录问题规则字段: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 40, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录表达生成问题规则迁移版本: %w", err)
			}
		}
		if applied < 41 {
			if err := conn.Session(&gorm.Session{NewDB: true}).AutoMigrate(&model.ExpressionGeneration{}); err != nil {
				return fmt.Errorf("升级表达生成记录图提示词说明字段: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 41, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录表达生成图提示词说明迁移版本: %w", err)
			}
		}
		if applied < 42 {
			if err := conn.Session(&gorm.Session{NewDB: true}).AutoMigrate(&model.GraphProblem{}); err != nil {
				return fmt.Errorf("升级问题类型字段: %w", err)
			}
			if err := conn.Model(&model.GraphProblem{}).Where("kind = '' OR kind IS NULL").Update("kind", "define").Error; err != nil {
				return fmt.Errorf("回填既有问题默认类型: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 42, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录问题类型迁移版本: %w", err)
			}
		}
		if applied < 43 {
			// 历史迁移版本 43 曾引入 user_expression_tags，该表已在版本 48 下线移除，新库仅保留版本记录以保持连续性。
			if err := conn.Create(&model.SchemaVersion{Version: 43, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录观点私有标签迁移版本: %w", err)
			}
		}
		if applied < 44 {
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(&model.MCPToken{}); err != nil {
				return fmt.Errorf("创建 MCP 个人访问令牌表: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 44, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录 MCP 个人访问令牌迁移版本: %w", err)
			}
		}
		if applied < 45 {
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs").AutoMigrate(&model.MCPDraft{}); err != nil {
				return fmt.Errorf("创建 MCP 待发布草稿表: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 45, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录 MCP 待发布草稿迁移版本: %w", err)
			}
		}
		if applied < 46 {
			if conn.Migrator().HasConstraint(&model.Notification{}, "ck_notifications") {
				if err := conn.Migrator().DropConstraint(&model.Notification{}, "ck_notifications"); err != nil {
					return fmt.Errorf("移除旧通知类型约束: %w", err)
				}
			}
			if err := conn.Exec("ALTER TABLE `notifications` ADD CONSTRAINT `ck_notifications` CHECK (type IN ('expression_published', 'problem_answer_accepted', 'problem_rule_updated', 'citation_created', 'problem_best_replaced'))").Error; err != nil {
				return fmt.Errorf("扩展通知类型约束: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 46, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录通知类型扩展迁移版本: %w", err)
			}
		}
		if applied < 47 {
			if err := conn.Session(&gorm.Session{NewDB: true}).AutoMigrate(&model.MCPToken{}); err != nil {
				return fmt.Errorf("扩展 MCP 令牌可复制明文列: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 47, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录 MCP 单令牌迁移版本: %w", err)
			}
		}
		if applied < 48 {
			if conn.Migrator().HasTable("user_expression_tags") {
				if err := conn.Exec("DROP TABLE IF EXISTS `user_expression_tags`").Error; err != nil {
					return fmt.Errorf("移除用户观点私有标签表: %w", err)
				}
			}
			if err := conn.Create(&model.SchemaVersion{Version: 48, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录下线观点私有标签迁移版本: %w", err)
			}
		}
		if applied < 49 {
			if err := conn.Session(&gorm.Session{NewDB: true}).Set("gorm:table_options", "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_0900_as_cs").AutoMigrate(&model.UserSkill{}, &model.ActionSkill{}); err != nil {
				return fmt.Errorf("创建个人 Skill 清单与行动关联表: %w", err)
			}
			if err := conn.Create(&model.SchemaVersion{Version: 49, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录个人 Skill 清单迁移版本: %w", err)
			}
		}
		if applied < 50 {
			if conn.Migrator().HasTable(&model.ExpressionCitation{}) {
				if conn.Migrator().HasConstraint(&model.ExpressionCitation{}, "ck_expression_citations") {
					if err := conn.Migrator().DropConstraint(&model.ExpressionCitation{}, "ck_expression_citations"); err != nil {
						return fmt.Errorf("移除旧引用表立场检查约束: %w", err)
					}
				}
				if conn.Migrator().HasColumn(&model.ExpressionCitation{}, "stance") {
					if err := conn.Migrator().DropColumn(&model.ExpressionCitation{}, "stance"); err != nil {
						return fmt.Errorf("移除引用表 stance 列: %w", err)
					}
				}
				if err := conn.Exec("ALTER TABLE `expression_citations` ADD CONSTRAINT `ck_expression_citations` CHECK (source_expression_uuid <> target_expression_uuid)").Error; err != nil {
					return fmt.Errorf("重建引用表防自环检查约束: %w", err)
				}
			}
			if err := conn.Create(&model.SchemaVersion{Version: 50, AppliedAt: time.Now().UTC()}).Error; err != nil {
				return fmt.Errorf("记录移除引用三态立场迁移版本: %w", err)
			}
		}
		return Check(ctx, conn)
	})
}

// shiftDatetimesToChina 把既有 DATETIME 墙钟从 UTC 平移到东八区。
func shiftDatetimesToChina(db *gorm.DB) error {
	type column struct {
		TableName  string `gorm:"column:TABLE_NAME"`
		ColumnName string `gorm:"column:COLUMN_NAME"`
	}
	var columns []column
	if err := db.Raw("SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.columns WHERE table_schema = DATABASE() AND data_type = 'datetime'").Scan(&columns).Error; err != nil {
		return fmt.Errorf("读取待平移时间列: %w", err)
	}
	for _, item := range columns {
		statement := fmt.Sprintf("UPDATE `%s` SET `%s` = DATE_ADD(`%s`, INTERVAL 8 HOUR) WHERE `%s` IS NOT NULL", item.TableName, item.ColumnName, item.ColumnName, item.ColumnName)
		if err := db.Exec(statement).Error; err != nil {
			return fmt.Errorf("平移时间列 %s.%s: %w", item.TableName, item.ColumnName, err)
		}
	}
	return nil
}

// Check 验证 schema 版本和模型表；不会自动修复或修改结构。
func Check(ctx context.Context, db *gorm.DB) error {
	db = db.WithContext(ctx)
	if !db.Migrator().HasTable(&model.SchemaVersion{}) {
		return fmt.Errorf("数据库尚未迁移，请先运行 manage migrate")
	}
	var versions []model.SchemaVersion
	if err := db.Order("version").Find(&versions).Error; err != nil {
		return err
	}
	if len(versions) != int(constants.LatestSchemaVersion) || versions[len(versions)-1].Version != constants.LatestSchemaVersion {
		return fmt.Errorf("数据库版本与应用不一致")
	}
	for _, table := range Models() {
		if !db.Migrator().HasTable(table) {
			return fmt.Errorf("数据库缺少模型表，迁移不完整")
		}
	}
	var foreignKeys int64
	if err := db.Table("information_schema.table_constraints").Where("constraint_schema = ? AND constraint_type = ?", db.Migrator().CurrentDatabase(), "FOREIGN KEY").Count(&foreignKeys).Error; err != nil {
		return fmt.Errorf("检查数据库外键: %w", err)
	}
	if foreignKeys != 0 {
		return fmt.Errorf("目标库包含外键，不符合 UUID 逻辑关联规范")
	}
	return nil
}
