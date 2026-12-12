package catalogue

import (
	"context"

	app "github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
)

// ProfileCitationNetwork 聚合指定用户与其他有效用户之间的跨引文图引用互动频次，按互动次数降序返回前 N 位。
func (r *Repository) ProfileCitationNetwork(ctx context.Context, userUUID string) (app.ProfileCitationNetworkView, error) {
	out := app.ProfileCitationNetworkView{Peers: []app.ProfileCitationPeerView{}}
	if userUUID == "" {
		return out, nil
	}

	type peerRow struct {
		PeerUUID         string `gorm:"column:peer_uuid"`
		InteractionCount int    `gorm:"column:interaction_count"`
	}
	var rows []peerRow
	if err := r.db.WithContext(ctx).
		Table("expression_citations AS ec").
		Select("CASE WHEN se.author_uuid = ? THEN te.author_uuid ELSE se.author_uuid END AS peer_uuid, COUNT(*) AS interaction_count", userUUID).
		Joins("JOIN graphs rg ON rg.uuid = ec.graph_uuid AND rg.deleted_at IS NULL").
		Joins("JOIN expressions se ON se.uuid = ec.source_expression_uuid AND se.deleted_at IS NULL").
		Joins("JOIN expressions te ON te.uuid = ec.target_expression_uuid AND te.deleted_at IS NULL").
		Where("(se.author_uuid = ? OR te.author_uuid = ?) AND se.author_uuid <> te.author_uuid", userUUID, userUUID).
		Group("peer_uuid").
		Order("interaction_count DESC, peer_uuid ASC").
		Scan(&rows).Error; err != nil {
		return out, err
	}
	if len(rows) == 0 {
		return out, nil
	}

	peerIDs := make([]string, 0, len(rows))
	for _, row := range rows {
		if row.PeerUUID != "" {
			peerIDs = append(peerIDs, row.PeerUUID)
		}
	}
	var users []model.User
	if err := r.db.WithContext(ctx).
		Where("uuid IN ? AND disabled_at IS NULL", peerIDs).
		Find(&users).Error; err != nil {
		return out, err
	}
	userByID := make(map[string]model.User, len(users))
	for _, u := range users {
		userByID[u.UUID] = u
	}

	peers := make([]app.ProfileCitationPeerView, 0, min(len(rows), constants.ProfileCitationNetworkPeerLimit))
	for _, row := range rows {
		u, ok := userByID[row.PeerUUID]
		if !ok {
			continue
		}
		out.TotalPeers++
		out.TotalInteractions += row.InteractionCount
		if len(peers) < constants.ProfileCitationNetworkPeerLimit {
			avatar := ""
			if url := MediaURL(u.AvatarAssetUUID); url != nil {
				avatar = *url
			}
			peers = append(peers, app.ProfileCitationPeerView{
				UUID:             u.UUID,
				Name:             u.Name,
				Avatar:           avatar,
				InteractionCount: row.InteractionCount,
			})
		}
	}
	out.Peers = peers
	return out, nil
}
