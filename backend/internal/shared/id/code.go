package id

import (
	"crypto/rand"
	"fmt"
)

const (
	nodeCodeUpper = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
	nodeCodeLower = "abcdefghijklmnopqrstuvwxyz"
	nodeCodeDigit = "0123456789"
	nodeCodeAll   = nodeCodeUpper + nodeCodeLower + nodeCodeDigit
)

// NewNodeCode 生成 6 位展示标识，保证同时包含大写、小写和数字。
func NewNodeCode() (string, error) {
	raw := make([]byte, 6)
	if _, err := rand.Read(raw); err != nil {
		return "", fmt.Errorf("生成节点标识: %w", err)
	}
	out := []byte{
		nodeCodeUpper[int(raw[0])%len(nodeCodeUpper)],
		nodeCodeLower[int(raw[1])%len(nodeCodeLower)],
		nodeCodeDigit[int(raw[2])%len(nodeCodeDigit)],
		nodeCodeAll[int(raw[3])%len(nodeCodeAll)],
		nodeCodeAll[int(raw[4])%len(nodeCodeAll)],
		nodeCodeAll[int(raw[5])%len(nodeCodeAll)],
	}
	for i := len(out) - 1; i > 0; i-- {
		j := int(raw[i]) % (i + 1)
		out[i], out[j] = out[j], out[i]
	}
	return string(out), nil
}
