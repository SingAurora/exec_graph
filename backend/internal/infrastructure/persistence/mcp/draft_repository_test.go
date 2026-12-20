package mcp

import (
	"testing"

	app "github.com/singaurora/exec-graph/backend/internal/application/mcp"
)

func TestExtractDraftAssetUUIDs(t *testing.T) {
	actionDraft := app.StoredDraft{
		Kind: app.DraftKindAction,
		PayloadJSON: `{
			"title": "行动草稿",
			"markdown": "第一段\n![图1](asset:64350378-1bd2-4c38-a0d3-babd7a3c59dd)\n![图2](/api/commands/media/file?assetUuid=8D2FD733-53EB-4BF5-9D13-F09F940603F1)",
			"images": [
				{"assetUuid": "64350378-1bd2-4c38-a0d3-babd7a3c59dd", "altText": "重复不重复计入"},
				{"assetUuid": "invalid-id"}
			]
		}`,
	}
	got := extractDraftAssetUUIDs(actionDraft)
	if len(got) != 2 {
		t.Fatalf("expected 2 unique asset uuids, got %v", got)
	}
	if got[0] != "64350378-1bd2-4c38-a0d3-babd7a3c59dd" || got[1] != "8d2fd733-53eb-4bf5-9d13-f09f940603f1" {
		t.Fatalf("unexpected asset uuids: %v", got)
	}

	exprDraft := app.StoredDraft{
		Kind: app.DraftKindExpression,
		PayloadJSON: `{
			"graphUuid": "91abdc39-bddd-4315-8d94-bcec27f7b54b",
			"title": "观点草稿",
			"markdown": "正文 ![配图](/api/commands/media/file?assetUuid=65f91316-5dec-4c8f-b72a-af9e9c4ce374)"
		}`,
	}
	exprGot := extractDraftAssetUUIDs(exprDraft)
	if len(exprGot) != 1 || exprGot[0] != "65f91316-5dec-4c8f-b72a-af9e9c4ce374" {
		t.Fatalf("unexpected expression asset uuids: %v", exprGot)
	}
}
