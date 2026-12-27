package media

import (
	"context"
	"regexp"
	"strings"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

var internalMediaAssetPattern = regexp.MustCompile(`/api/commands/media/file\?(?:[^"'\s)>]*&)?assetUuid=([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})`)

// ExtractMarkdownAssetUUIDs 提取正文（含 html-widget 内）引用的全部去重站内图片 UUID（小写规范化）。
func ExtractMarkdownAssetUUIDs(markdown string) []string {
	matches := internalMediaAssetPattern.FindAllStringSubmatch(markdown, -1)
	if len(matches) == 0 {
		return nil
	}
	seen := make(map[string]struct{}, len(matches))
	out := make([]string, 0, len(matches))
	for _, m := range matches {
		if len(m) < 2 {
			continue
		}
		uuid := strings.ToLower(strings.TrimSpace(m[1]))
		if !id.Valid(uuid) {
			continue
		}
		if _, dup := seen[uuid]; dup {
			continue
		}
		seen[uuid] = struct{}{}
		out = append(out, uuid)
	}
	return out
}

// PrepareOwnedMarkdown 确保正文里引用的站内图片都满足单 owner 隔离：
//   - 本人未绑定资产或已属于 allowedOwners 的资产保持原样；
//   - 已归属其他行动/观点（或他人已公开）的可读资产自动克隆独立副本，并把正文中的旧 UUID 替换为新副本 UUID；
//   - 无权访问或已失效的资产不克隆，留待后续渲染按失效处理而不破坏单 owner 约束。
func (s *Service) PrepareOwnedMarkdown(ctx context.Context, actor identity.Actor, markdown string, allowedOwners ...OwnerRef) (string, error) {
	if s == nil || markdown == "" {
		return markdown, nil
	}
	assetIDs := ExtractMarkdownAssetUUIDs(markdown)
	if len(assetIDs) == 0 {
		return markdown, nil
	}
	replacements := make(map[string]string)
	for _, assetID := range assetIDs {
		info, err := s.store.InspectAttachment(ctx, assetID)
		if err != nil {
			continue
		}
		if info.OwnerID == actor.UserID && ((info.AttachedUUID == "" && !info.Public) || matchesAllowedOwner(info, allowedOwners)) {
			continue
		}
		if !info.Public && info.OwnerID != actor.UserID {
			continue
		}
		cloned, err := s.Clone(ctx, actor, assetID)
		if err != nil {
			return "", err
		}
		replacements[assetID] = cloned.AssetID
	}
	if len(replacements) == 0 {
		return markdown, nil
	}
	rewritten := internalMediaAssetPattern.ReplaceAllStringFunc(markdown, func(segment string) string {
		m := internalMediaAssetPattern.FindStringSubmatch(segment)
		if len(m) < 2 {
			return segment
		}
		oldID := m[1]
		newID, ok := replacements[strings.ToLower(oldID)]
		if !ok {
			return segment
		}
		return strings.Replace(segment, oldID, newID, 1)
	})
	return rewritten, nil
}

func matchesAllowedOwner(info AttachmentInfo, allowed []OwnerRef) bool {
	for _, ref := range allowed {
		if ref.Type != "" && ref.UUID != "" && info.AttachedType == ref.Type && info.AttachedUUID == ref.UUID {
			return true
		}
	}
	return false
}
