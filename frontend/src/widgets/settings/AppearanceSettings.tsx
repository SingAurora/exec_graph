import { Check, Moon, Sun } from 'lucide-react'
import { RadioGroup } from 'radix-ui'
import { GraphBackgroundSettings } from '../../features/graph-appearance/ui/GraphBackgroundSettings'
import { HelpPopover } from '../../shared/ui/help/HelpPopover'
import type { GraphBackgroundPreferences } from '../../shared/ui/graph-background/model'
import { useAppearanceStore, type Theme, type ThemePalette } from '../../features/appearance/model/appearance-store'

const themeOptions = [
    { value: 'light', label: '浅色', icon: Sun },
    { value: 'dark', label: '深色', icon: Moon },
] as const

const paletteOptions: {
    value: ThemePalette
    label: string
    description: string
    swatches: Record<Theme, [string, string, string]>
}[] = [
    {
        value: 'warm-green',
        label: '暖纸绿',
        description: '暖纸中性底，墨绿点缀',
        swatches: {
            light: ['#faf9f6', '#236b59', '#eceae3'],
            dark: ['#161615', '#6ec2a6', '#2d2b28'],
        },
    },
    {
        value: 'ink-paper',
        label: '墨水白',
        description: '极简纸白，炭黑墨水',
        swatches: {
            light: ['#fcfcfb', '#18181b', '#ecece9'],
            dark: ['#141415', '#f4f4f5', '#2b2b2f'],
        },
    },
    {
        value: 'slate-paper',
        label: '石板蓝',
        description: '暖纸底配沉静石板蓝',
        swatches: {
            light: ['#f9f9f7', '#2f5d7c', '#eaedf0'],
            dark: ['#15171a', '#79aed1', '#2a2f37'],
        },
    },
    {
        value: 'forest',
        label: '青雾绿',
        description: '原版柔和青绿纸感',
        swatches: {
            light: ['#f6f8f6', '#236b59', '#e5f0eb'],
            dark: ['#171c1a', '#78c8ad', '#263d34'],
        },
    },
]

type AppearanceSettingsViewProps = {
    theme: Theme
    onThemeChange: (theme: Theme) => void
    palette?: ThemePalette
    onPaletteChange?: (palette: ThemePalette) => void
    graphBackground: GraphBackgroundPreferences
    onGraphBackgroundChange: (preferences: GraphBackgroundPreferences) => void
    showActionGraphLegend: boolean
    onShowActionGraphLegendChange: (show: boolean) => void
}

/** 外观设置的纯展示组件；真实页面由 AppearanceSettings 注入全局 store。 */
export function AppearanceSettingsView({
                                           theme,
                                           onThemeChange,
                                           palette = 'warm-green',
                                           onPaletteChange,
                                           graphBackground,
                                           onGraphBackgroundChange,
                                           showActionGraphLegend,
                                           onShowActionGraphLegendChange,
                                       }: AppearanceSettingsViewProps) {

    return (
        <div className="mt-6 max-w-[880px] pb-8">
            <section className="flex items-center justify-between gap-8">
                <h2 id="interface-theme-title" className="text-base font-semibold">界面主题</h2>
                <RadioGroup.Root
                    className="grid w-52 max-w-full grid-cols-2 gap-2"
                    value={theme}
                    onValueChange={(value) => onThemeChange(value as Theme)}
                >
                    {themeOptions.map((option) => {
                        const Icon = option.icon

                        return (
                            <RadioGroup.Item
                                key={option.value}
                                value={option.value}
                                className="group flex h-9 items-center gap-2 rounded-md border border-line bg-surface px-3 text-left text-sm font-medium text-muted transition-colors hover:border-signal/50 data-[state=checked]:border-signal data-[state=checked]:bg-signal-soft data-[state=checked]:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                            >
                                <Icon size={15} strokeWidth={1.6} />
                                <span>{option.label}</span>
                                <RadioGroup.Indicator className="ml-auto">
                                    <Check size={12} />
                                </RadioGroup.Indicator>
                            </RadioGroup.Item>
                        )
                    })}
                </RadioGroup.Root>
            </section>
            <section className="mt-7 border-t border-line pt-5">
                <div className="mb-3.5 flex items-baseline justify-between gap-4">
                    <h2 id="interface-palette-title" className="text-base font-semibold">配色风格</h2>
                    <span className="text-xs text-muted">与浅色／深色独立组合</span>
                </div>
                <RadioGroup.Root
                    className="grid grid-cols-2 gap-2.5 max-[600px]:grid-cols-1"
                    value={palette}
                    onValueChange={(value) => onPaletteChange?.(value as ThemePalette)}
                >
                    {paletteOptions.map((option) => {
                        const swatches = option.swatches[theme]
                        return (
                            <RadioGroup.Item
                                key={option.value}
                                value={option.value}
                                className="group flex items-center gap-3 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-left transition-colors hover:border-signal/50 data-[state=checked]:border-signal data-[state=checked]:bg-signal-soft/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                            >
                                <span className="inline-flex shrink-0 items-center gap-1">
                                    {swatches.map((color, index) => (
                                        <span key={index} className="size-3.5 rounded-sm border border-line" style={{ backgroundColor: color }} />
                                    ))}
                                </span>
                                <span className="grid min-w-0 flex-1 gap-0.5">
                                    <strong className="truncate text-sm font-medium text-ink group-data-[state=checked]:text-signal">{option.label}</strong>
                                    <span className="truncate text-xs text-muted">{option.description}</span>
                                </span>
                                <RadioGroup.Indicator className="shrink-0 text-signal">
                                    <Check size={14} />
                                </RadioGroup.Indicator>
                            </RadioGroup.Item>
                        )
                    })}
                </RadioGroup.Root>
            </section>
            <section className="mt-7 border-t border-line pt-5">
                <div className="mb-4 flex items-center gap-1">
                    <h2 id="graph-appearance-title" className="text-base font-semibold">节点关系图</h2>
                    <HelpPopover name="graph-appearance" />
                </div>
                <GraphBackgroundSettings
                    preferences={graphBackground}
                    onChange={onGraphBackgroundChange}
                    showLegend={showActionGraphLegend}
                    onShowLegendChange={onShowActionGraphLegendChange}
                />
            </section>
        </div>
    )
}


/** 从全局外观 store 读取设置，避免从 App 一层层传 props。 */
export function AppearanceSettings() {
    const theme = useAppearanceStore((state) => state.theme)
    const onThemeChange = useAppearanceStore((state) => state.setTheme)
    const palette = useAppearanceStore((state) => state.palette)
    const onPaletteChange = useAppearanceStore((state) => state.setPalette)
    const graphBackground = useAppearanceStore((state) => state.graphBackground)
    const onGraphBackgroundChange = useAppearanceStore((state) => state.setGraphBackground)
    const showActionGraphLegend = useAppearanceStore((state) => state.showActionGraphLegend)
    const onShowActionGraphLegendChange = useAppearanceStore((state) => state.setShowActionGraphLegend)

    return (
        <AppearanceSettingsView
            theme={theme}
            onThemeChange={onThemeChange}
            palette={palette}
            onPaletteChange={onPaletteChange}
            graphBackground={graphBackground}
            onGraphBackgroundChange={onGraphBackgroundChange}
            showActionGraphLegend={showActionGraphLegend}
            onShowActionGraphLegendChange={onShowActionGraphLegendChange}
        />
    )
}
