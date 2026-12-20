package id

import (
	"fmt"
	"strconv"
	"strings"
)

// FormatCode 将数据库自增主键编码为带前缀的稳定短编号（如 E38、A12）。
func FormatCode(prefix byte, num uint64) string {
	if num == 0 {
		return ""
	}
	return fmt.Sprintf("%c%d", prefix, num)
}

// ParseCode 解析大小写不敏感的短编号（允许可选 # 前缀，如 E38、e38、#E38），返回对应的正整数 ID。
func ParseCode(prefix byte, raw string) (uint64, bool) {
	s := strings.TrimSpace(raw)
	s = strings.TrimPrefix(s, "#")
	if len(s) < 2 {
		return 0, false
	}
	first := s[0]
	upper := prefix
	if upper >= 'a' && upper <= 'z' {
		upper -= 'a' - 'A'
	}
	if first >= 'a' && first <= 'z' {
		first -= 'a' - 'A'
	}
	if first != upper {
		return 0, false
	}
	digits := s[1:]
	if digits[0] == '0' {
		return 0, false
	}
	for i := 0; i < len(digits); i++ {
		if digits[i] < '0' || digits[i] > '9' {
			return 0, false
		}
	}
	num, err := strconv.ParseUint(digits, 10, 64)
	if err != nil || num == 0 {
		return 0, false
	}
	return num, true
}

// ValidOrCode 校验输入是否为合法 UUID 或指定前缀的短编号。
func ValidOrCode(prefix byte, raw string) bool {
	if Valid(raw) {
		return true
	}
	_, ok := ParseCode(prefix, raw)
	return ok
}
