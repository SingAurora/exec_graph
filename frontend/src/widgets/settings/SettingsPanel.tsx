import {History, LockKeyhole, Palette, PanelsTopLeft, Server, UserRound} from 'lucide-react'
import {type SubmitEvent, useLayoutEffect, useRef, useState} from 'react'
import {AvatarEditor} from '../../features/profile/ui/AvatarEditor'
import {ProfileBackgroundEditor} from '../../features/profile/ui/ProfileBackgroundEditor'
import {MainlandLocationSelect} from '../../features/profile/ui/MainlandLocationSelect'
import {AccountSecurity} from '../../features/account-security/ui/AccountSecurity'
import {GenderMark} from '../../shared/ui/profile/GenderMark'
import {Select} from '../../shared/ui/select/Select'
import {TabsContent, TabsList, TabsRoot, TabsTrigger} from '../../shared/ui/tabs/Tabs'
import {useToast} from '../../shared/ui/toast/useToast'
import {HelpPopover} from '../../shared/ui/help/HelpPopover'
import type {UserProfile} from '../../entities/profile/model/types'
import {BIO_INPUT_PLACEHOLDER} from '../../entities/profile/model/defaults'
import {validateNickname} from '../../entities/profile/lib/name-validation'
import {stripUnsafeTextCharacters} from '../../shared/lib/text-input'
import {validateBiography} from '../../entities/profile/lib/bio-validation'
import { Switch } from '../../shared/ui/switch/Switch'
import {PROFILE_BIO_LIMIT} from '../../entities/profile/model/limits'
import {ComponentShowcase} from './components/ComponentShowcase'
import {AppearanceSettings} from './AppearanceSettings'
import {BackendServerSettings} from './BackendServerSettings'
import {VersionUpdates} from './VersionUpdates'

type SettingsPanelProps = {
    profile: UserProfile
    onSave: (profile: UserProfile) => void | Promise<void>
}

type SettingsTab = 'profile' | 'account' | 'preferences' | 'server' | 'components' | 'updates'
const categories = [
    {id: 'profile', label: '个人资料', icon: UserRound},
    {id: 'account', label: '账户安全', icon: LockKeyhole},
    {id: 'preferences', label: '界面外观', icon: Palette},
    {id: 'server', label: '服务配置', icon: Server},
    {id: 'components', label: '组件演示', icon: PanelsTopLeft},
    {id: 'updates', label: '版本更新', icon: History},
] as const

function isProfileDirty(draft: UserProfile, saved: UserProfile): boolean {
    return (
        draft.name.trim() !== saved.name.trim() ||
        draft.bio.trim() !== saved.bio.trim() ||
        (draft.bioMarkdown ?? false) !== (saved.bioMarkdown ?? false) ||
        draft.gender !== saved.gender ||
        (draft.avatar ?? '') !== (saved.avatar ?? '') ||
        (draft.backgroundImage ?? '') !== (saved.backgroundImage ?? '') ||
        (draft.location?.code ?? '') !== (saved.location?.code ?? '')
    )
}

/** Global preferences with consistent forms and retained tab drafts. */
export function SettingsPanel({profile, onSave}: SettingsPanelProps) {
    const [syncedProfile, setSyncedProfile] = useState(profile)
    const [draft, setDraft] = useState(profile)
    if (syncedProfile !== profile) {
        setSyncedProfile(profile)
        setDraft(profile)
    }
    const [backgroundLoading, setBackgroundLoading] = useState(false)
    const [saving, setSaving] = useState(false)
    const [activeTab, setActiveTab] = useState<SettingsTab>('profile')
    const contentRef = useRef<HTMLDivElement>(null)
    const scrollPositions = useRef<Partial<Record<SettingsTab, number>>>({})
    const {showToast} = useToast()
    const visibleCategories = categories.filter((category) => (category.id !== 'components' && category.id !== 'server') || profile.isTestAccount)
    const nameError = validateNickname(draft.name)
    const bioError = validateBiography(draft.bio)
    const bioLength = [...draft.bio.trim()].length
    const dirty = isProfileDirty(draft, profile)
    const update = <K extends keyof UserProfile>(key: K, value: UserProfile[K]) => setDraft((current) => ({...current, [key]: value}))
    const resetProfile = () => setDraft(profile)

    useLayoutEffect(() => {
        const frame = requestAnimationFrame(() => {
            if (contentRef.current) contentRef.current.scrollTop = scrollPositions.current[activeTab] ?? 0
        })
        return () => cancelAnimationFrame(frame)
    }, [activeTab])

    const switchTab = (next: SettingsTab) => {
        if (next === activeTab) return
        if (contentRef.current) scrollPositions.current[activeTab] = contentRef.current.scrollTop
        setActiveTab(next)
    }

    const saveProfile = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (!dirty || nameError || bioError || backgroundLoading || saving) return
        setSaving(true)
        try {
            await onSave({...draft, name: draft.name.trim(), bio: draft.bio.trim()})
        } catch (error) {
            showToast({kind: 'error', message: error instanceof Error ? error.message : '保存失败，请重试'})
        } finally {
            setSaving(false)
        }
    }
    return (
        <section className="flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:h-auto max-[800px]:overflow-visible">
            <TabsRoot
                value={activeTab}
                onValueChange={(value) => switchTab(value as SettingsTab)}
                className="flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible"
            >
                <div className="shrink-0 bg-paper pt-[23px] pb-1.5">
                    <TabsList showDivider={false} compact>
                        {visibleCategories.map((category) => {
                            const Icon = category.icon

                            return (
                                <TabsTrigger key={category.id} value={category.id}>
                                    <span className="inline-flex items-center gap-1.5">
                                        <Icon size={16}/>
                                        {category.label}
                                    </span>
                                </TabsTrigger>
                            )
                        })}
                    </TabsList>
                </div>
                <div ref={contentRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain list-scroll pb-16 max-[800px]:mr-0 max-[800px]:overflow-visible max-[800px]:pr-0">
                <TabsContent value="profile" keepMounted>
                    <div className="mt-7 grid grid-cols-[minmax(130px,1fr)_minmax(0,460px)] items-start gap-8 max-[720px]:grid-cols-1 max-[720px]:gap-5">
                        <div><h2 className="text-base font-semibold">公开资料</h2></div>
                        <form className="grid gap-5" onSubmit={saveProfile}>
                            <fieldset className="contents" disabled={saving}>
                                <AvatarEditor
                                    label="个人头像"
                                    value={draft.avatar}
                                    fallback={draft.name.slice(0, 1)}
                                    onChange={(avatar) => update('avatar', avatar)}
                                />
                                <ProfileBackgroundEditor
                                    label="主页头图"
                                    value={draft.backgroundImage}
                                    onChange={(image) => update('backgroundImage', image)}
                                    onLoadingChange={setBackgroundLoading}
                                />
                                <label className="form-field">
                                    <span>昵称</span>
                                    <input
                                        className="form-input"
                                        required
                                        value={draft.name}
                                        onChange={(event) => update('name', stripUnsafeTextCharacters(event.target.value))}
                                        placeholder="昵称"
                                    />
                                    {nameError && <span className="text-xs text-coral">{nameError}</span>}
                                </label>
                                <div className="form-field">
                                    <span>性别</span>
                                    <Select
                                        className="!h-10 w-full !border !border-line !bg-surface !text-sm !font-normal"
                                        label="性别"
                                        value={draft.gender}
                                        onValueChange={(value) => update('gender', value as UserProfile['gender'])}
                                        options={[
                                            {
                                                value: 'male',
                                                label: <span className="inline-flex items-center gap-1.5"><GenderMark gender="male"/>男</span>,
                                            },
                                            {
                                                value: 'female',
                                                label: <span className="inline-flex items-center gap-1.5"><GenderMark gender="female"/>女</span>,
                                            },
                                            {value: 'unknown', label: '不展示'},
                                        ]}
                                    />
                                </div>
                                <div className="form-field">
                                    <span>所在地</span>
                                    <MainlandLocationSelect
                                        value={draft.location}
                                        disabled={saving}
                                        onChange={(location) => update('location', location)}
                                    />
                                </div>
                                <div className="form-field">
                                    <div className="flex items-center gap-1">
                                        <label htmlFor="profile-biography">个人简介</label>
                                        <HelpPopover name="profile-biography" />
                                    </div>
                                    <textarea
                                        id="profile-biography"
                                        className="form-input min-h-36 max-h-72 resize-y overflow-y-auto leading-6"
                                        rows={5}
                                        value={draft.bio}
                                        onChange={(event) => update('bio', event.target.value)}
                                        placeholder={BIO_INPUT_PLACEHOLDER}
                                    />
                                    <div className="flex items-center justify-between gap-3 text-xs leading-5">
                                        <span className="text-coral">{bioError}</span>
                                        <span className={`shrink-0 tabular-nums ${bioError ? 'text-coral' : 'text-muted'}`}>
                                            {bioLength}/{PROFILE_BIO_LIMIT}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2 text-xs leading-5 text-muted">
                                        <Switch
                                            id="profile-bio-markdown"
                                            checked={draft.bioMarkdown ?? false}
                                            onCheckedChange={(checked) => update('bioMarkdown', checked)}
                                        />
                                        <label htmlFor="profile-bio-markdown">Markdown格式</label>
                                    </div>
                                </div>
                                <div className="flex items-center justify-end gap-2">
                                    {dirty && <span className="mr-auto text-xs text-muted">有未保存的更改</span>}
                                    <button
                                        className="quiet-button"
                                        type="button"
                                        disabled={!dirty || saving || backgroundLoading}
                                        onClick={resetProfile}
                                    >
                                        重置
                                    </button>
                                    <button
                                        className="primary-button"
                                        type="submit"
                                        disabled={!dirty || Boolean(nameError) || Boolean(bioError) || backgroundLoading || saving}
                                    >
                                        {saving ? '保存中…' : '保存资料'}
                                    </button>
                                </div>
                            </fieldset>
                        </form>
                    </div>
                </TabsContent>
                <TabsContent value="account" keepMounted>
                    <AccountSecurity email={profile.email}/>
                </TabsContent>
                <TabsContent value="preferences" keepMounted>
                    <AppearanceSettings/>
                </TabsContent>
                {profile.isTestAccount && (
                    <TabsContent value="server" keepMounted>
                        <BackendServerSettings/>
                    </TabsContent>
                )}
                <TabsContent value="components" keepMounted><ComponentShowcase/></TabsContent>
                <TabsContent value="updates" keepMounted><VersionUpdates/></TabsContent>
                </div>
            </TabsRoot>
        </section>
    )
}
