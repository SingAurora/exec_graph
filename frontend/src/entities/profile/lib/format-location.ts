import type { ProfileLocation } from '../model/types'

/** 公开资料中使用省、市、区县的紧凑显示格式，直接使用服务端返回的地区名称避免首屏引入全量区划表。 */
export function formatProfileLocation(location?: ProfileLocation | null): string {
  if (!location) return ''
  return [location.province, location.city, location.district].filter(Boolean).join(' · ')
}
