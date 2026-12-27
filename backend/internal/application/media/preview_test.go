package media

import (
	"bytes"
	"context"
	"errors"
	"image"
	"image/color"
	"image/png"
	"strings"
	"testing"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

func encodeTestPNG(t *testing.T, w, h int) []byte {
	t.Helper()
	img := image.NewNRGBA(image.Rect(0, 0, w, h))
	var seed uint32 = 0x12345678
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			seed ^= seed << 13
			seed ^= seed >> 17
			seed ^= seed << 5
			img.SetNRGBA(x, y, color.NRGBA{
				R: uint8(seed),
				G: uint8(seed >> 8),
				B: uint8(seed >> 16),
				A: 255,
			})
		}
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

type fakeStore struct {
	assets     map[string]AttachmentInfo
	files      map[string]File
	candidates []string
	deletedIDs []string
}

func newFakeStore() *fakeStore {
	return &fakeStore{
		assets: map[string]AttachmentInfo{},
		files:  map[string]File{},
	}
}

func (f *fakeStore) Reserve(_ context.Context, actor identity.Actor, upload Upload, _ Limits) error {
	f.assets[upload.AssetID] = AttachmentInfo{
		AssetID: upload.AssetID,
		OwnerID: actor.UserID,
		Status:  "pending",
	}
	f.files[upload.AssetID] = File{
		ObjectKey: upload.ObjectKey,
		MIMEType:  upload.MIMEType,
		OwnerID:   actor.UserID,
		Public:    false,
	}
	return nil
}

func (f *fakeStore) Complete(_ context.Context, _ identity.Actor, uuid string) error {
	info := f.assets[uuid]
	info.Status = "ready"
	f.assets[uuid] = info
	return nil
}

func (f *fakeStore) Retain(_ context.Context, _ identity.Actor, _ []string, _ time.Time) error {
	return nil
}

func (f *fakeStore) File(_ context.Context, uuid string) (File, error) {
	file, ok := f.files[uuid]
	if !ok {
		return File{}, fault.New(fault.NotFound, "图片不存在")
	}
	return file, nil
}

func (f *fakeStore) InspectAttachment(_ context.Context, uuid string) (AttachmentInfo, error) {
	info, ok := f.assets[uuid]
	if !ok {
		return AttachmentInfo{}, fault.New(fault.NotFound, "图片不存在")
	}
	return info, nil
}

func (f *fakeStore) Candidates(_ context.Context, _ time.Time) ([]string, error) {
	return f.candidates, nil
}

func (f *fakeStore) Claim(_ context.Context, uuid string, _ time.Time) (*CleanupTarget, error) {
	file, ok := f.files[uuid]
	if !ok {
		return nil, nil
	}
	return &CleanupTarget{AssetID: uuid, ObjectKey: file.ObjectKey}, nil
}

func (f *fakeStore) FinishDelete(_ context.Context, uuid string, _ time.Time) error {
	f.deletedIDs = append(f.deletedIDs, uuid)
	return nil
}

type fakeObjects struct {
	blobs   map[string][]byte
	deleted []string
}

func newFakeObjects() *fakeObjects {
	return &fakeObjects{blobs: map[string][]byte{}}
}

func (f *fakeObjects) Key(uuid, format string) (string, error) {
	ext := map[string]string{"jpeg": ".jpg", "png": ".png", "webp": ".webp"}[format]
	return "exec-graph/test/media/" + uuid + ext, nil
}

func (f *fakeObjects) Put(_ context.Context, key, _ string, body []byte) error {
	f.blobs[key] = append([]byte(nil), body...)
	return nil
}

func (f *fakeObjects) Read(_ context.Context, key string) ([]byte, error) {
	b, ok := f.blobs[key]
	if !ok {
		return nil, errors.New("not found")
	}
	return b, nil
}

func (f *fakeObjects) Delete(_ context.Context, key string) error {
	f.deleted = append(f.deleted, key)
	delete(f.blobs, key)
	return nil
}

func TestBuildPreviewAndLazyBackfillAndPrune(t *testing.T) {
	small := encodeTestPNG(t, 64, 48)
	if _, ok := buildPreview(small); ok {
		t.Fatal("小图不应生成预览图")
	}

	large := encodeTestPNG(t, 1920, 1080)
	preview, ok := buildPreview(large)
	if !ok {
		t.Fatal("大图应生成压缩预览图")
	}
	if len(preview) >= len(large) {
		t.Fatalf("预览图体积未缩小: preview=%d orig=%d", len(preview), len(large))
	}
	cfg, format, err := image.DecodeConfig(bytes.NewReader(preview))
	if err != nil || format != "jpeg" || cfg.Width != constants.ImagePreviewMaxSide || cfg.Height != 720 {
		t.Fatalf("预览图规格不符: format=%s %dx%d err=%v", format, cfg.Width, cfg.Height, err)
	}

	store := newFakeStore()
	objects := newFakeObjects()
	svc := New(store, objects, Limits{})
	actor := identity.Actor{UserID: id.New()}

	uploaded, err := svc.Upload(context.Background(), actor, large)
	if err != nil {
		t.Fatalf("上传大图失败: %v", err)
	}
	origKey := store.files[uploaded.AssetID].ObjectKey
	previewKey := PreviewKey(origKey)
	if _, ok := objects.blobs[previewKey]; !ok {
		t.Fatalf("上传时未写入预览图: %s", previewKey)
	}

	// 模拟存量老图（删除预览对象）后请求 preview，应惰性补齐并写回存储。
	delete(objects.blobs, previewKey)
	gotBody, gotMime, _, err := svc.FileVariant(context.Background(), uploaded.AssetID, actor.UserID, "preview")
	if err != nil || gotMime != "image/jpeg" || len(gotBody) == 0 {
		t.Fatalf("惰性生成预览图失败: mime=%s len=%d err=%v", gotMime, len(gotBody), err)
	}
	if _, ok := objects.blobs[previewKey]; !ok {
		t.Fatal("惰性生成后未回写预览图对象")
	}
	if _, _, _, err := svc.FileVariant(context.Background(), uploaded.AssetID, actor.UserID, "invalid"); err == nil {
		t.Fatal("非法 variant 未报错")
	}

	// Prune 应同时删除原图和预览图。
	store.candidates = []string{uploaded.AssetID}
	report, err := svc.Prune(context.Background(), time.Now().UTC())
	if err != nil || report.Deleted != 1 {
		t.Fatalf("回收失败: %+v err=%v", report, err)
	}
	if _, exists := objects.blobs[origKey]; exists {
		t.Fatal("回收后原图仍存在")
	}
	if _, exists := objects.blobs[previewKey]; exists {
		t.Fatal("回收后预览图仍存在")
	}
}

func TestPrepareOwnedMarkdownClonesCrossOwnerAssets(t *testing.T) {
	store := newFakeStore()
	objects := newFakeObjects()
	svc := New(store, objects, Limits{})
	actor := identity.Actor{UserID: id.New()}

	imgBytes := encodeTestPNG(t, 120, 80)
	actionImg, err := svc.Upload(context.Background(), actor, imgBytes)
	if err != nil {
		t.Fatal(err)
	}
	unattachedImg, err := svc.Upload(context.Background(), actor, imgBytes)
	if err != nil {
		t.Fatal(err)
	}

	// actionImg 已绑定到某条行动，unattachedImg 未绑定。
	info := store.assets[actionImg.AssetID]
	info.AttachedType = "personal_action"
	info.AttachedUUID = id.New()
	info.Public = true
	store.assets[actionImg.AssetID] = info
	file := store.files[actionImg.AssetID]
	file.Public = true
	store.files[actionImg.AssetID] = file

	draftID := id.New()
	md := "![行动截图](/api/commands/media/file?assetUuid=" + actionImg.AssetID + ")\n![新上传图](/api/commands/media/file?assetUuid=" + unattachedImg.AssetID + ")"
	rewritten, err := svc.PrepareOwnedMarkdown(context.Background(), actor, md, OwnerRef{Type: "draft", UUID: draftID})
	if err != nil {
		t.Fatalf("PrepareOwnedMarkdown 失败: %v", err)
	}
	if strings.Contains(rewritten, actionImg.AssetID) {
		t.Fatalf("已绑定行动的图片未被自动克隆替换: %s", rewritten)
	}
	if !strings.Contains(rewritten, unattachedImg.AssetID) {
		t.Fatalf("未绑定新图不应被多余克隆: %s", rewritten)
	}
	extracted := ExtractMarkdownAssetUUIDs(rewritten)
	if len(extracted) != 2 {
		t.Fatalf("改写后应包含 2 个独立 assetUuid，实际: %v", extracted)
	}
	if extracted[0] == actionImg.AssetID || extracted[0] == unattachedImg.AssetID {
		t.Fatalf("克隆后的新资产 UUID 不应等于原资产: %v", extracted)
	}
}
