package media

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/bootstrap/config"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/database"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/schema"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"gorm.io/gorm"
)

func TestRealMediaUsageWindows(t *testing.T) {
	if os.Getenv("EXEC_GRAPH_INTEGRATION") != "1" {
		t.Skip("显式启用后才连接真实 MySQL")
	}
	c, err := config.Load(config.Path())
	if err != nil {
		t.Fatal(err)
	}
	c.Database.Schema = "eg_usage_" + strings.ReplaceAll(id.New(), "-", "")
	if err := database.CreateSchema(c.Database); err != nil {
		t.Fatal(err)
	}
	db, err := database.Open(c.Database)
	if err != nil {
		t.Fatal(err)
	}
	check := func(result *gorm.DB) {
		t.Helper()
		if result.Error != nil {
			t.Fatal(result.Error)
		}
	}
	t.Cleanup(func() {
		defer database.Close(db)
		check(db.Exec("DROP DATABASE `" + c.Database.Schema + "`"))
	})
	if err := db.AutoMigrate(&model.MediaAsset{}, &model.MediaRetention{}); err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 1, 2, 8, 0, 20, 0, time.FixedZone("CST", 8*60*60))
	owner, other, size := id.New(), id.New(), uint64(100)
	add := func(user string, created time.Time, managed, deleted bool) {
		t.Helper()
		asset := model.MediaAsset{UUID: id.New(), OwnerUUID: user, ObjectKey: "test/" + id.New(), Status: "pending", ByteSize: &size, CreatedAt: created.UTC()}
		if deleted {
			asset.Status, asset.DeletedAt = "deleted", &now
		}
		check(db.Create(&asset))
		if managed {
			check(db.Create(&model.MediaRetention{AssetUUID: asset.UUID, RetainUntil: now.Add(time.Hour).UTC(), NextAttemptAt: now.Add(time.Hour).UTC()}))
		}
	}
	add(owner, now.Add(-61*time.Second), true, false)
	add(owner, now.Add(-50*time.Second), true, false)
	add(owner, now.Add(-20*time.Second), true, false)
	add(owner, now.Add(-time.Second), true, true)
	add(owner, now.Add(-time.Second), false, false) // 演示导入没有生命周期登记。
	add(other, now.Add(-time.Second), true, false)
	for _, tc := range []struct {
		at            time.Time
		daily, minute int64
	}{
		{now, 2, 3},
		{now.Add(41 * time.Second), 2, 1},
		{now.Add(24 * time.Hour), 0, 0},
	} {
		out, err := usage(db, owner, tc.at)
		if err != nil || out.DailyRequests != tc.daily || out.MinuteRequests != tc.minute || out.StorageBytes != 300 {
			t.Fatalf("UTC／滚动窗口、删除计数、账号或演示隔离不正确: %+v %v", out, err)
		}
	}
}

func TestPersonalActionImagePublicReference(t *testing.T) {
	if os.Getenv("EXEC_GRAPH_INTEGRATION") != "1" {
		t.Skip("显式启用后才连接真实 MySQL")
	}
	c, err := config.Load(config.Path())
	if err != nil {
		t.Fatal(err)
	}
	c.Database.Schema = "eg_media_ref_" + strings.ReplaceAll(id.New(), "-", "")
	if err := database.CreateSchema(c.Database); err != nil {
		t.Fatal(err)
	}
	db, err := database.Open(c.Database)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		defer database.Close(db)
		_ = db.Exec("DROP DATABASE `" + c.Database.Schema + "`").Error
	})
	if err := schema.Migrate(context.Background(), db); err != nil {
		t.Fatal(err)
	}

	now := time.Now().UTC()
	ownerUUID, actionUUID, assetUUID := id.New(), id.New(), id.New()
	mime, size, w, h := "image/jpeg", uint64(512), uint32(800), uint32(600)
	sha := make([]byte, 32)
	if err := db.Create(&model.User{UUID: ownerUUID, Name: "配图作者", Gender: "unknown", Version: 1, CreatedAt: now, UpdatedAt: now}).Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Create(&model.PersonalAction{UUID: actionUUID, AuthorUUID: ownerUUID, Title: "行动实测", Markdown: "带图行动", Version: 1, CreatedAt: now, UpdatedAt: now}).Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Create(&model.MediaAsset{
		UUID: assetUUID, OwnerUUID: ownerUUID, ObjectKey: "demo/v1/demo-cycling.jpg",
		Status: "ready", MIMEType: &mime, ByteSize: &size, Width: &w, Height: &h, SHA256: sha,
		CreatedAt: now, UpdatedAt: now,
	}).Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Create(&model.PersonalActionImage{ActionUUID: actionUUID, AssetUUID: &assetUUID, Position: 1, AltText: "骑行实测"}).Error; err != nil {
		t.Fatal(err)
	}

	repo := New(db)
	f, err := repo.File(context.Background(), assetUUID)
	if err != nil {
		t.Fatalf("File failed: %v", err)
	}
	if !f.Public {
		t.Fatalf("expected personal action image to be publicly readable, got Public=false")
	}

	// 软删行动后公开可读性关闭，但清理保护仍命中
	if err := db.Model(&model.PersonalAction{}).Where("uuid = ?", actionUUID).Update("deleted_at", now).Error; err != nil {
		t.Fatal(err)
	}
	f2, err := repo.File(context.Background(), assetUUID)
	if err != nil {
		t.Fatalf("File after soft delete failed: %v", err)
	}
	if f2.Public {
		t.Fatalf("expected soft-deleted personal action image not to be public")
	}
	protected, err := references(db, assetUUID, false)
	if err != nil || !protected {
		t.Fatalf("expected retention check to still protect soft-deleted action image, protected=%v err=%v", protected, err)
	}
}
