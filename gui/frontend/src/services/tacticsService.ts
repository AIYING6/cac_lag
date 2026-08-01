import api from '@/lib/api'

export type TacticType =
  | 'OFFENSIVE'
  | 'DEFENSIVE'
  | 'EVASIVE'
  | 'COOPERATIVE'
  | 'RECONNAISSANCE'
  | 'AMBUSH'
  | 'PINCER'
  | 'DECOY'
  | 'SUPPORT'
  | 'DISENGAGE'

export interface TacticPrecondition {
  min_altitude: number
  max_altitude: number
  min_speed: number
  max_threat_level: number
  min_fuel_percent: number
  max_fuel_percent: number
  min_missiles: number
  requires_radar_lock: boolean
  requires_wingman: boolean
  max_enemies: number
  min_energy_advantage: number
}

export interface TacticAction {
  action_type: string
  parameters: Record<string, any>
  duration: number
  priority: number
}

export interface BehaviorTreeNode {
  id: string
  type: 'sequence' | 'selector' | 'parallel' | 'condition' | 'action' | 'decorator'
  name: string
  children?: BehaviorTreeNode[]
  parameters?: Record<string, any>
  description?: string
}

export interface Tactic {
  tactic_id: string
  name: string
  tactic_type: TacticType
  description: string
  preconditions: TacticPrecondition
  applicable_scenarios: string[]
  actions: TacticAction[]
  behavior_tree_id: string | null
  behavior_tree?: BehaviorTreeNode | null
  success_rate: number
  average_reward: number
  usage_count: number
  outcome_count: number
  elo_rating: number
  is_builtin: boolean
  deployed?: boolean
  tags?: string[]
  created_at?: string
  updated_at?: string
}

export interface TacticStats {
  total_count: number
  by_type: Record<TacticType, number>
  avg_success_rate: number
  top_rated: Tactic[]
  per_tactic?: Record<string, {
    usage_count: number
    win_count: number
    outcome_count: number
    success_rate: number
    average_reward: number
    elo_rating?: number | null
  }>
  scope?: 'global' | 'recent'
  task_id?: number | null
  updated_at?: string | null
}

export type TacticStatsScope = 'global' | 'recent'

interface TacticStatsScopeResponse {
  scope: TacticStatsScope
  task_id?: number | null
  updated_at?: string | null
  stats: Record<string, {
    tactic_id: string
    usage_count: number
    win_count: number
    outcome_count: number
    success_rate: number
    average_reward: number
    elo_rating?: number | null
  }>
}

export interface TacticCreate {
  tactic_id: string
  name: string
  tactic_type: TacticType
  description?: string
  behavior_tree_id?: string | null
  behavior_tree?: BehaviorTreeNode
  preconditions?: Partial<TacticPrecondition>
  applicable_scenarios?: string[]
  tags?: string[]
}

export interface TacticUpdate {
  name?: string
  description?: string
  tactic_type?: TacticType
  behavior_tree_id?: string | null
  behavior_tree?: BehaviorTreeNode
  preconditions?: Partial<TacticPrecondition>
  applicable_scenarios?: string[]
  tags?: string[]
}

export interface BehaviorTreeInfo {
  tree_id: string
  category: string
}

export interface ValidationIssue {
  severity: 'error' | 'warning' | 'info'
  field?: string
  message: string
}

export interface ValidationResult {
  valid: boolean
  issues: ValidationIssue[]
}

export interface TacticTypeOption {
  name: string
  value: TacticType
  description?: string
}

export interface DeployResponse {
  updated: string[]
  not_found: string[]
  deployed: boolean
  message: string
}

export interface TrainingCommandResponse {
  command_args: string
  deployed_count: number
  message?: string
}

export interface TacticConfigFile {
  name: string
  filename: string
  size: number
}

export const TACTIC_TYPE_CONFIG: Record<TacticType, {
  label: string
  color: string
  bgColor: string
  borderColor: string
  icon: string
  description: string
}> = {
  OFFENSIVE: {
    label: '进攻',
    color: 'text-red-600',
    bgColor: 'bg-red-50',
    borderColor: 'border-red-200',
    icon: '⚔️',
    description: '主动压制和夺取先手',
  },
  DEFENSIVE: {
    label: '防御',
    color: 'text-blue-600',
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-200',
    icon: '🛡️',
    description: '保护己方并降低损失',
  },
  EVASIVE: {
    label: '规避',
    color: 'text-yellow-600',
    bgColor: 'bg-yellow-50',
    borderColor: 'border-yellow-200',
    icon: '💨',
    description: '快速规避威胁保持生存',
  },
  COOPERATIVE: {
    label: '协同',
    color: 'text-purple-600',
    bgColor: 'bg-purple-50',
    borderColor: 'border-purple-200',
    icon: '🤝',
    description: '多机协同配合',
  },
  RECONNAISSANCE: {
    label: '侦察',
    color: 'text-cyan-600',
    bgColor: 'bg-cyan-50',
    borderColor: 'border-cyan-200',
    icon: '🔭',
    description: '获取态势和目标信息',
  },
  AMBUSH: {
    label: '伏击',
    color: 'text-orange-600',
    bgColor: 'bg-orange-50',
    borderColor: 'border-orange-200',
    icon: '🎯',
    description: '隐蔽接敌并突袭',
  },
  PINCER: {
    label: '钳形',
    color: 'text-pink-600',
    bgColor: 'bg-pink-50',
    borderColor: 'border-pink-200',
    icon: '🦀',
    description: '两侧夹击压缩敌方空间',
  },
  DECOY: {
    label: '诱饵',
    color: 'text-amber-600',
    bgColor: 'bg-amber-50',
    borderColor: 'border-amber-200',
    icon: '🎣',
    description: '诱导敌方暴露或分散',
  },
  SUPPORT: {
    label: '支援',
    color: 'text-green-600',
    bgColor: 'bg-green-50',
    borderColor: 'border-green-200',
    icon: '🧩',
    description: '支援友机和任务链路',
  },
  DISENGAGE: {
    label: '脱离',
    color: 'text-gray-600',
    bgColor: 'bg-gray-50',
    borderColor: 'border-gray-200',
    icon: '↩️',
    description: '有序脱离战斗保存战力',
  },
}

const DEFAULT_PRECONDITIONS: TacticPrecondition = {
  min_altitude: 1000,
  max_altitude: 15000,
  min_speed: 150,
  max_threat_level: 5,
  min_fuel_percent: 0.2,
  max_fuel_percent: 1.0,
  min_missiles: 0,
  requires_radar_lock: false,
  requires_wingman: false,
  max_enemies: 10,
  min_energy_advantage: -1,
}

const BUILTIN_TACTICS: Tactic[] = [
  {
    tactic_id: 'offensive_bvr',
    name: 'BVR进攻',
    tactic_type: 'OFFENSIVE',
    description: '中远距主动压制，优先抢占发射窗口。',
    preconditions: { ...DEFAULT_PRECONDITIONS, min_missiles: 1 },
    applicable_scenarios: ['1v1', '2v2', 'nvn'],
    actions: [],
    behavior_tree_id: 'offensive_bvr',
    behavior_tree: null,
    success_rate: 0.62,
    average_reward: 0.4,
    usage_count: 120,
    outcome_count: 120,
    elo_rating: 1100,
    is_builtin: true,
    deployed: false,
  },
  {
    tactic_id: 'defensive_notch',
    name: '防御横切',
    tactic_type: 'DEFENSIVE',
    description: '在威胁升高时机动脱离并压低被击中概率。',
    preconditions: { ...DEFAULT_PRECONDITIONS },
    applicable_scenarios: ['1v1', '2v2', 'nvn'],
    actions: [],
    behavior_tree_id: 'defensive_notch',
    behavior_tree: null,
    success_rate: 0.58,
    average_reward: 0.2,
    usage_count: 95,
    outcome_count: 95,
    elo_rating: 1040,
    is_builtin: true,
    deployed: false,
  },
  {
    tactic_id: 'cooperative_drag_bag',
    name: '协同诱导',
    tactic_type: 'COOPERATIVE',
    description: '一机诱导一机打击，提高编队整体效率。',
    preconditions: { ...DEFAULT_PRECONDITIONS, requires_wingman: true },
    applicable_scenarios: ['2v2', 'nvn'],
    actions: [],
    behavior_tree_id: 'cooperative_drag_bag',
    behavior_tree: null,
    success_rate: 0.55,
    average_reward: 0.25,
    usage_count: 60,
    outcome_count: 60,
    elo_rating: 1020,
    is_builtin: true,
    deployed: false,
  },
]

const memoryCustomTactics: Tactic[] = []

let predefinedCache: Tactic[] | null = null
let customCache: Tactic[] | null = null
let customCacheAt = 0
const CACHE_TTL = 5000

function isTacticType(value: string): value is TacticType {
  return Object.prototype.hasOwnProperty.call(TACTIC_TYPE_CONFIG, value)
}

function normalizeBehaviorTree(node: any): BehaviorTreeNode | null {
  if (!node || typeof node !== 'object') return null
  const rawType = String(node.type || 'sequence').toLowerCase()
  const typeMap: Record<string, BehaviorTreeNode['type']> = {
    sequence: 'sequence',
    selector: 'selector',
    parallel: 'parallel',
    condition: 'condition',
    action: 'action',
    decorator: 'decorator',
  }

  return {
    id: String(node.id || `node_${Math.random().toString(36).slice(2, 8)}`),
    type: typeMap[rawType] || 'sequence',
    name: String(node.name || node.type || 'Node'),
    description: node.description ? String(node.description) : undefined,
    parameters: node.parameters && typeof node.parameters === 'object' ? node.parameters : undefined,
    children: Array.isArray(node.children)
      ? node.children.map((c: any) => normalizeBehaviorTree(c)).filter(Boolean) as BehaviorTreeNode[]
      : undefined,
  }
}

function normalizePreconditions(raw: any): TacticPrecondition {
  const p = raw && typeof raw === 'object' ? raw : {}
  return {
    min_altitude: Number(p.min_altitude ?? DEFAULT_PRECONDITIONS.min_altitude),
    max_altitude: Number(p.max_altitude ?? DEFAULT_PRECONDITIONS.max_altitude),
    min_speed: Number(p.min_speed ?? DEFAULT_PRECONDITIONS.min_speed),
    max_threat_level: Number(p.max_threat_level ?? DEFAULT_PRECONDITIONS.max_threat_level),
    min_fuel_percent: Number(p.min_fuel_percent ?? DEFAULT_PRECONDITIONS.min_fuel_percent),
    max_fuel_percent: Number(p.max_fuel_percent ?? DEFAULT_PRECONDITIONS.max_fuel_percent),
    min_missiles: Number(p.min_missiles ?? DEFAULT_PRECONDITIONS.min_missiles),
    requires_radar_lock: Boolean(p.requires_radar_lock ?? DEFAULT_PRECONDITIONS.requires_radar_lock),
    requires_wingman: Boolean(p.requires_wingman ?? DEFAULT_PRECONDITIONS.requires_wingman),
    max_enemies: Number(p.max_enemies ?? DEFAULT_PRECONDITIONS.max_enemies),
    min_energy_advantage: Number(p.min_energy_advantage ?? DEFAULT_PRECONDITIONS.min_energy_advantage),
  }
}

function normalizeTactic(raw: any, isBuiltinFallback = false): Tactic {
  const typeRaw = String(raw?.tactic_type || 'OFFENSIVE').toUpperCase()
  const tactic_type: TacticType = isTacticType(typeRaw) ? typeRaw : 'OFFENSIVE'

  return {
    tactic_id: String(raw?.tactic_id || raw?.id || ''),
    name: String(raw?.name || raw?.tactic_id || 'Unnamed Tactic'),
    tactic_type,
    description: String(raw?.description || ''),
    preconditions: normalizePreconditions(raw?.preconditions),
    applicable_scenarios: Array.isArray(raw?.applicable_scenarios) ? raw.applicable_scenarios.map(String) : [],
    actions: Array.isArray(raw?.actions) ? raw.actions : [],
    behavior_tree_id: raw?.behavior_tree_id ? String(raw.behavior_tree_id) : null,
    behavior_tree: normalizeBehaviorTree(raw?.behavior_tree),
    success_rate: Number(raw?.success_rate ?? 0),
    average_reward: Number(raw?.average_reward ?? 0),
    usage_count: Number(raw?.usage_count ?? 0),
    outcome_count: Number(raw?.outcome_count ?? 0),
    elo_rating: Number(raw?.elo_rating ?? 1000),
    is_builtin: Boolean(raw?.is_builtin ?? isBuiltinFallback),
    deployed: Boolean(raw?.deployed ?? false),
    tags: Array.isArray(raw?.tags) ? raw.tags.map(String) : [],
    created_at: raw?.created_at ? String(raw.created_at) : undefined,
    updated_at: raw?.updated_at ? String(raw.updated_at) : undefined,
  }
}

function mergeAndSortTop(tactics: Tactic[]): Tactic[] {
  return [...tactics].sort((a, b) => b.elo_rating - a.elo_rating).slice(0, 5)
}

function renderYaml(value: any, indent = 0): string {
  const pad = ' '.repeat(indent)
  if (value === null || value === undefined) return 'null'
  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)

  if (Array.isArray(value)) {
    if (value.length === 0) return '[]'
    return value
      .map((item) => {
        const rendered = renderYaml(item, indent + 2)
        if (rendered.includes('\n')) {
          return `${pad}-\n${rendered}`
        }
        return `${pad}- ${rendered}`
      })
      .join('\n')
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value)
    if (entries.length === 0) return '{}'
    return entries
      .map(([k, v]) => {
        const rendered = renderYaml(v, indent + 2)
        if (rendered.includes('\n')) {
          return `${pad}${k}:\n${rendered}`
        }
        return `${pad}${k}: ${rendered}`
      })
      .join('\n')
  }

  return JSON.stringify(value)
}

async function fetchPredefinedTactics(): Promise<Tactic[]> {
  if (predefinedCache) return predefinedCache

  try {
    const { data } = await api.get('/api/v1/tactics/predefined')
    const list = Array.isArray(data?.tactics) ? data.tactics : []
    const normalized = list.map((item: any) => normalizeTactic(item, true))
    predefinedCache = normalized
    return normalized
  } catch {
    predefinedCache = BUILTIN_TACTICS
    return BUILTIN_TACTICS
  }
}

async function fetchCustomTactics(params?: {
  type?: TacticType
  search?: string
  sort_by?: string
  sort_order?: 'asc' | 'desc'
}): Promise<Tactic[]> {
  const now = Date.now()
  if (customCache && now - customCacheAt < CACHE_TTL && !params?.search && !params?.type) {
    return customCache
  }

  try {
    const { data } = await api.get('/api/v1/tactics/custom', { params })
    const list = Array.isArray(data?.tactics) ? data.tactics : []
    const normalized = list.map((item: any) => normalizeTactic(item, false))

    if (!params?.search && !params?.type) {
      customCache = normalized
      customCacheAt = now
    }

    return normalized
  } catch {
    return memoryCustomTactics
  }
}

async function fetchTacticStats(scope: TacticStatsScope): Promise<TacticStatsScopeResponse> {
  try {
    const { data } = await api.get('/api/v1/tactics/stats', { params: { scope } })
    const stats = (data && typeof data === 'object' && data.stats) ? data.stats : {}
    return {
      scope: (data?.scope as TacticStatsScope) || scope,
      task_id: data?.task_id ?? null,
      updated_at: data?.updated_at ?? null,
      stats,
    }
  } catch {
    return {
      scope,
      task_id: null,
      updated_at: null,
      stats: {},
    }
  }
}

function localSort(tactics: Tactic[], sortBy = 'created_at', sortOrder: 'asc' | 'desc' = 'desc') {
  const dir = sortOrder === 'asc' ? 1 : -1
  return [...tactics].sort((a, b) => {
    const av = (a as any)[sortBy]
    const bv = (b as any)[sortBy]

    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir
    const as = String(av ?? '')
    const bs = String(bv ?? '')
    if (as < bs) return -1 * dir
    if (as > bs) return 1 * dir
    return 0
  })
}

export const tacticsService = {
  async getTactics(params?: {
    type?: TacticType
    search?: string
    sort_by?: string
    sort_order?: 'asc' | 'desc'
  }): Promise<Tactic[]> {
    const predefined = await fetchPredefinedTactics()
    const custom = await fetchCustomTactics(params)

    let merged = [...predefined, ...custom]

    if (params?.type) {
      merged = merged.filter((t) => t.tactic_type === params.type)
    }

    if (params?.search?.trim()) {
      const q = params.search.trim().toLowerCase()
      merged = merged.filter(
        (t) => t.name.toLowerCase().includes(q) || t.tactic_id.toLowerCase().includes(q) || t.description.toLowerCase().includes(q),
      )
    }

    return localSort(merged, params?.sort_by, params?.sort_order)
  },

  async getTactic(tacticId: string): Promise<Tactic | null> {
    try {
      const { data } = await api.get(`/api/v1/tactics/custom/${tacticId}`)
      return normalizeTactic(data, false)
    } catch {
      const all = await this.getTactics()
      return all.find((t) => t.tactic_id === tacticId) || null
    }
  },

  async getTacticStats(scope: TacticStatsScope = 'global'): Promise<TacticStats> {
    const [tactics, statsResp] = await Promise.all([
      this.getTactics(),
      fetchTacticStats(scope),
    ])
    const by_type = Object.keys(TACTIC_TYPE_CONFIG).reduce((acc, key) => {
      acc[key as TacticType] = 0
      return acc
    }, {} as Record<TacticType, number>)

    tactics.forEach((t) => {
      by_type[t.tactic_type] += 1
    })

    const statsMap = statsResp?.stats || {}
    const enriched = tactics.map((t) => {
      const stat = statsMap[t.tactic_id]
      if (!stat) return t
      return {
        ...t,
        usage_count: Number(stat.usage_count ?? t.usage_count),
        outcome_count: Number(stat.outcome_count ?? t.outcome_count),
        success_rate: Number(stat.success_rate ?? t.success_rate),
        average_reward: Number(stat.average_reward ?? t.average_reward),
        elo_rating: Number(stat.elo_rating ?? t.elo_rating),
      }
    })

    const avg_success_rate = enriched.length
      ? enriched.reduce((sum, t) => sum + t.success_rate, 0) / enriched.length
      : 0

    return {
      total_count: enriched.length,
      by_type,
      avg_success_rate,
      top_rated: mergeAndSortTop(enriched),
      per_tactic: statsMap,
      scope: statsResp?.scope ?? scope,
      task_id: statsResp?.task_id ?? null,
      updated_at: statsResp?.updated_at ?? null,
    }
  },

  async createTactic(data: TacticCreate): Promise<Tactic> {
    const payload = {
      ...data,
      behavior_tree_id: data.behavior_tree_id ?? (data.behavior_tree ? data.tactic_id : null),
    }

    try {
      const { data: response } = await api.post('/api/v1/tactics/custom', payload)
      this.clearCache()
      return normalizeTactic(response, false)
    } catch (err: any) {
      if (memoryCustomTactics.some((t) => t.tactic_id === data.tactic_id)) {
        throw new Error('战术 ID 已存在')
      }

      const tactic = normalizeTactic(
        {
          ...payload,
          success_rate: 0,
          average_reward: 0,
          usage_count: 0,
          outcome_count: 0,
          elo_rating: 1000,
          is_builtin: false,
          deployed: false,
        },
        false,
      )
      memoryCustomTactics.push(tactic)
      this.clearCache()
      return tactic
    }
  },

  async updateTactic(tacticId: string, data: TacticUpdate): Promise<Tactic> {
    try {
      const { data: response } = await api.put(`/api/v1/tactics/custom/${tacticId}`, data)
      this.clearCache()
      return normalizeTactic(response, false)
    } catch (err: any) {
      if (err?.response?.status === 403) throw new Error('内置战术不可修改')

      const idx = memoryCustomTactics.findIndex((t) => t.tactic_id === tacticId)
      if (idx === -1) throw new Error('战术不存在')

      memoryCustomTactics[idx] = normalizeTactic({ ...memoryCustomTactics[idx], ...data }, false)
      this.clearCache()
      return memoryCustomTactics[idx]
    }
  },

  async deleteTactic(tacticId: string): Promise<{ message: string }> {
    try {
      const { data } = await api.delete(`/api/v1/tactics/custom/${tacticId}`)
      this.clearCache()
      return data
    } catch (err: any) {
      if (err?.response?.status === 403) throw new Error('内置战术不可删除')

      const idx = memoryCustomTactics.findIndex((t) => t.tactic_id === tacticId)
      if (idx === -1) throw new Error('战术不存在')

      memoryCustomTactics.splice(idx, 1)
      this.clearCache()
      return { message: `Tactic ${tacticId} deleted` }
    }
  },

  async duplicateTactic(sourceId: string, newId: string, newName: string): Promise<Tactic> {
    try {
      const { data } = await api.post(`/api/v1/tactics/custom/${sourceId}/duplicate`, undefined, {
        params: { new_id: newId, new_name: newName },
      })
      this.clearCache()
      return normalizeTactic(data, false)
    } catch (err: any) {
      if (err?.response?.status === 409) throw new Error('新战术 ID 已存在')

      const source = (await this.getTactics()).find((t) => t.tactic_id === sourceId)
      if (!source) throw new Error('源战术不存在')

      const duplicated = normalizeTactic(
        {
          ...source,
          tactic_id: newId,
          name: newName,
          is_builtin: false,
          deployed: false,
          usage_count: 0,
          outcome_count: 0,
          success_rate: 0,
          average_reward: 0,
        },
        false,
      )
      memoryCustomTactics.push(duplicated)
      this.clearCache()
      return duplicated
    }
  },

  async exportTacticYaml(tacticId: string): Promise<string> {
    const tactic = await this.getTactic(tacticId)
    if (!tactic) throw new Error('战术不存在')

    const payload = {
      tactic_id: tactic.tactic_id,
      name: tactic.name,
      tactic_type: tactic.tactic_type,
      description: tactic.description,
      behavior_tree_id: tactic.behavior_tree_id,
      behavior_tree: tactic.behavior_tree ?? undefined,
      preconditions: tactic.preconditions,
      applicable_scenarios: tactic.applicable_scenarios,
      tags: tactic.tags ?? [],
    }

    return `# tactic export\n${renderYaml(payload)}\n`
  },

  async getBehaviorTreeList(): Promise<BehaviorTreeInfo[]> {
    try {
      const { data } = await api.get('/api/v1/tactics/behavior-trees')
      return Array.isArray(data?.behavior_trees) ? data.behavior_trees : []
    } catch {
      const ids = new Set(
        BUILTIN_TACTICS.map((t) => t.behavior_tree_id).filter(Boolean) as string[],
      )
      return [...ids].map((tree_id) => ({ tree_id, category: 'builtin' }))
    }
  },

  async getTacticTypes(): Promise<TacticTypeOption[]> {
    try {
      const { data } = await api.get('/api/v1/tactics/types')
      const types = Array.isArray(data?.types) ? data.types : []
      return types
        .map((t: any) => ({
          name: String(t.name),
          value: String(t.value).toUpperCase(),
        }))
        .filter((t: any) => isTacticType(t.value))
        .map((t: any) => ({
          ...t,
          description: TACTIC_TYPE_CONFIG[t.value as TacticType].description,
        }))
    } catch {
      return (Object.keys(TACTIC_TYPE_CONFIG) as TacticType[]).map((value) => ({
        name: TACTIC_TYPE_CONFIG[value].label,
        value,
        description: TACTIC_TYPE_CONFIG[value].description,
      }))
    }
  },

  async listTacticConfigs(): Promise<TacticConfigFile[]> {
    const { data } = await api.get('/api/v1/tactics/configs')
    return Array.isArray(data?.configs) ? data.configs : []
  },

  async loadTacticsFromConfig(configName = 'default_tactics'): Promise<{
    config_name: string
    tactics: Tactic[]
    behavior_trees: string[]
    count: number
  }> {
    const { data } = await api.get('/api/v1/tactics/from-config', {
      params: { config_name: configName },
    })

    const tactics = Array.isArray(data?.tactics)
      ? data.tactics.map((item: any) => normalizeTactic({ ...item, is_builtin: true }, true))
      : []

    return {
      config_name: String(data?.config_name || configName),
      tactics,
      behavior_trees: Array.isArray(data?.behavior_trees) ? data.behavior_trees : [],
      count: Number(data?.count ?? tactics.length),
    }
  },

  async visualizeTactic(tacticId: string): Promise<{ tactic_id: string; text: string; graphviz: string }> {
    const { data } = await api.get(`/api/v1/tactics/visualize/${tacticId}`)
    return data
  },

  async validateTactic(payload: {
    tactic_id: string
    name: string
    tactic_type: TacticType
    description?: string
    behavior_tree_id?: string
    preconditions?: Partial<TacticPrecondition>
  }): Promise<ValidationResult> {
    try {
      const { data } = await api.post('/api/v1/tactics/validate', payload)
      return {
        valid: Boolean(data?.valid),
        issues: Array.isArray(data?.issues) ? data.issues : [],
      }
    } catch {
      const issues: ValidationIssue[] = []
      if (!payload.tactic_id || payload.tactic_id.trim().length < 2) {
        issues.push({ severity: 'error', field: 'tactic_id', message: '战术 ID 至少 2 个字符' })
      }
      if (!payload.name || !payload.name.trim()) {
        issues.push({ severity: 'error', field: 'name', message: '战术名称不能为空' })
      }
      return { valid: issues.length === 0, issues }
    }
  },

  async importTacticYaml(file: File): Promise<Tactic[]> {
    const formData = new FormData()
    formData.append('file', file)
    const { data } = await api.post('/api/v1/tactics/import-yaml', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })

    if (Array.isArray(data?.imported)) {
      return data.imported.map((item: any) => normalizeTactic(item, false))
    }
    return []
  },

  async batchDeleteTactics(tacticIds: string[]): Promise<{ deleted: string[]; skipped: string[] }> {
    try {
      const { data } = await api.post('/api/v1/tactics/batch-delete', tacticIds)
      this.clearCache()
      return {
        deleted: Array.isArray(data?.deleted) ? data.deleted : [],
        skipped: Array.isArray(data?.skipped) ? data.skipped : [],
      }
    } catch {
      const deleted: string[] = []
      const skipped: string[] = []
      for (const id of tacticIds) {
        try {
          await this.deleteTactic(id)
          deleted.push(id)
        } catch {
          skipped.push(id)
        }
      }
      return { deleted, skipped }
    }
  },

  async batchExportTacticsYaml(tacticIds: string[]): Promise<string> {
    const sections: string[] = [
      `# tactics export`,
      `# exported_at: ${new Date().toISOString()}`,
      'tactics:',
    ]

    for (const id of tacticIds) {
      const tactic = await this.getTactic(id)
      if (!tactic) continue
      const rendered = renderYaml({
        tactic_id: tactic.tactic_id,
        name: tactic.name,
        tactic_type: tactic.tactic_type,
        description: tactic.description,
        behavior_tree_id: tactic.behavior_tree_id,
        preconditions: tactic.preconditions,
        applicable_scenarios: tactic.applicable_scenarios,
      }, 2)
      sections.push(`  -\n${rendered}`)
    }

    return `${sections.join('\n')}\n`
  },

  clearCache() {
    predefinedCache = null
    customCache = null
    customCacheAt = 0
  },

  async deployTactics(tacticIds: string[], deployed = true): Promise<DeployResponse> {
    try {
      const { data } = await api.post('/api/v1/tactics/deploy', {
        tactic_ids: tacticIds,
        deployed,
      })
      this.clearCache()
      return data
    } catch {
      memoryCustomTactics.forEach((t) => {
        if (tacticIds.includes(t.tactic_id)) t.deployed = deployed
      })
      return {
        updated: tacticIds,
        not_found: [],
        deployed,
        message: `${deployed ? 'Deployed' : 'Undeployed'} ${tacticIds.length} tactics`,
      }
    }
  },

  async getDeployedTactics(): Promise<Tactic[]> {
    try {
      const { data } = await api.get('/api/v1/tactics/deployed')
      return Array.isArray(data?.tactics)
        ? data.tactics.map((item: any) => normalizeTactic(item, false))
        : []
    } catch {
      return memoryCustomTactics.filter((t) => t.deployed)
    }
  },

  async syncStats(stats: Array<Record<string, any>>): Promise<{ updated: number; total: number }> {
    const { data } = await api.post('/api/v1/tactics/sync-stats', { stats })
    this.clearCache()
    return {
      updated: Number(data?.updated ?? 0),
      total: Number(data?.total ?? stats.length),
    }
  },

  async getTrainingCommand(): Promise<TrainingCommandResponse> {
    try {
      const { data } = await api.get('/api/v1/tactics/training-command')
      return data
    } catch {
      const deployedCount = memoryCustomTactics.filter((t) => t.deployed).length
      if (!deployedCount) {
        return {
          command_args: '',
          deployed_count: 0,
          message: 'No tactics deployed. Deploy tactics first.',
        }
      }
      return {
        command_args: '--enable-tactics-module --use-custom-tactics',
        deployed_count: deployedCount,
        message: `${deployedCount} tactics will be loaded into training.`,
      }
    }
  },
}

export default tacticsService
