package action

import (
	"regexp"
	"strings"

	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

var (
	assetReferencePattern = regexp.MustCompile(`\(asset:([0-9a-fA-F-]{36})\)`)
	markdownImagePattern  = regexp.MustCompile(`!\[([^\[\]\r\n]*)\]\(asset:([0-9a-fA-F-]{36})\)`)
)

const actionImageAltMaxRunes = 500

// validateGenerationImages 保证发布时提交的图片与生成正文中的图片引用完全一致。
func validateGenerationImages(markdown string, images []ImageInput) error {
	matches := assetReferencePattern.FindAllStringSubmatch(markdown, -1)
	if len(matches) != len(images) {
		return fault.New(fault.Conflict, "配图与生成正文不一致，请重新整理")
	}
	for i, match := range matches {
		if !strings.EqualFold(match[1], images[i].AssetID) {
			return fault.New(fault.Conflict, "配图与生成正文不一致，请重新整理")
		}
	}
	return nil
}

// extractActionImages 按文档顺序提取行动正文引用的站内图片（去重，上限 12 张）。
func extractActionImages(markdown string) ([]ImageInput, error) {
	matches := markdownImagePattern.FindAllStringSubmatch(markdown, -1)
	if len(matches) == 0 {
		return nil, nil
	}
	images := make([]ImageInput, 0, len(matches))
	seen := make(map[string]bool, len(matches))
	for _, match := range matches {
		assetID := strings.ToLower(match[2])
		if !id.Valid(assetID) || seen[assetID] {
			continue
		}
		seen[assetID] = true
		if len(images) >= constants.ActionImageLimit {
			return nil, fault.New(fault.Invalid, "行动配图最多支持 12 张")
		}
		alt := strings.TrimSpace(match[1])
		runes := []rune(alt)
		if len(runes) > actionImageAltMaxRunes {
			alt = string(runes[:actionImageAltMaxRunes])
		}
		images = append(images, ImageInput{AssetID: assetID, Alt: alt})
	}
	return images, nil
}

func imageAssetPointers(images []ImageInput) []*string {
	pointers := make([]*string, 0, len(images))
	for i := range images {
		idCopy := images[i].AssetID
		pointers = append(pointers, &idCopy)
	}
	return pointers
}
