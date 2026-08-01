import { useState, useEffect } from 'react'
import { X, Save, Loader2, Rocket } from 'lucide-react'
import toast from 'react-hot-toast'
import equipmentService from '@/services/equipmentService'
import type { MissileModel, MissileModelCreate, MissileModelUpdate } from '@/services/equipmentService'

interface MissileModelEditorProps {
  model: MissileModel | null
  onClose: () => void
  onSave: (model: MissileModel) => void
}

const MISSILE_TYPES = [
  { value: 'aam', label: '空对空 (AAM)' },
  { value: 'agm', label: '空对地 (AGM)' },
  { value: 'sam', label: '地对空 (SAM)' },
]

const GUIDANCE_TYPES = [
  { value: 'active', label: '主动制导' },
  { value: 'semi-active', label: '半主动制导' },
  { value: 'infrared', label: '红外制导' },
]

interface MissileFormData {
  name: string
  display_name: string
  description: string
  missile_type: string
  guidance: string
  max_speed?: number
  max_range?: number
  min_range?: number
  max_g?: number
  seeker_fov?: number
  seeker_range?: number
  warhead_weight?: number
  kill_radius?: number
  is_active: boolean
}

export default function MissileModelEditor({ model, onClose, onSave }: MissileModelEditorProps) {
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState<MissileFormData>({
    name: '',
    display_name: '',
    description: '',
    missile_type: 'aam',
    guidance: 'active',
    max_range: undefined,
    max_speed: undefined,
    min_range: undefined,
    max_g: undefined,
    seeker_fov: undefined,
    seeker_range: undefined,
    warhead_weight: undefined,
    kill_radius: undefined,
    is_active: true,
  })

  const parseOptionalNumber = (value: string): number | undefined => {
    if (value.trim() === '') return undefined
    const num = Number(value)
    return Number.isFinite(num) ? num : undefined
  }

  useEffect(() => {
    if (model) {
      setFormData({
        name: model.name,
        display_name: model.display_name || '',
        description: model.description || '',
        missile_type: model.missile_type || 'aam',
        guidance: model.guidance || 'active',
        max_range: model.max_range,
        max_speed: model.max_speed,
        min_range: model.min_range,
        max_g: model.max_g,
        seeker_fov: model.seeker_fov,
        seeker_range: model.seeker_range,
        warhead_weight: model.warhead_weight,
        kill_radius: model.kill_radius,
        is_active: model.is_active !== false,
      })
    }
  }, [model])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!model && !formData.name) {
      toast.error('请填写模型代码')
      return
    }
    if (!formData.display_name) {
      toast.error('请填写显示名称')
      return
    }

    setLoading(true)

    try {
      let savedModel: MissileModel
      if (model) {
        const updateData: MissileModelUpdate = {
          display_name: formData.display_name,
          description: formData.description || undefined,
          missile_type: formData.missile_type,
          guidance: formData.guidance,
          max_speed: formData.max_speed,
          max_range: formData.max_range,
          min_range: formData.min_range,
          max_g: formData.max_g,
          seeker_fov: formData.seeker_fov,
          seeker_range: formData.seeker_range,
          warhead_weight: formData.warhead_weight,
          kill_radius: formData.kill_radius,
          is_active: formData.is_active,
        }
        savedModel = await equipmentService.updateMissileModel(model.id, updateData)
        toast.success('导弹模型更新成功')
      } else {
        const createData: MissileModelCreate = {
          name: formData.name,
          display_name: formData.display_name,
          description: formData.description || undefined,
          missile_type: formData.missile_type,
          guidance: formData.guidance,
          max_speed: formData.max_speed,
          max_range: formData.max_range,
          min_range: formData.min_range,
          max_g: formData.max_g,
          seeker_fov: formData.seeker_fov,
          seeker_range: formData.seeker_range,
          warhead_weight: formData.warhead_weight,
          kill_radius: formData.kill_radius,
        }
        savedModel = await equipmentService.createMissileModel(createData)
        toast.success('导弹模型创建成功')
      }
      onSave(savedModel)
      onClose()
    } catch (error: any) {
      console.error('Failed to save missile model:', error)
      toast.error(error?.response?.data?.detail || '保存失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* 头部 */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-red-100 rounded-lg">
              <Rocket className="w-6 h-6 text-red-600" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">
                {model ? '编辑导弹模型' : '创建导弹模型'}
              </h2>
              <p className="text-sm text-gray-500">配置导弹性能参数</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 内容 */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6">
          <div className="space-y-6">
            {/* 基本信息 */}
            <div className="grid grid-cols-2 gap-4">
              {!model && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    代码名称 <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                    placeholder="aim-9l"
                  />
                </div>
              )}
              <div className={model ? 'col-span-2' : ''}>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  显示名称 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.display_name || ''}
                  onChange={(e) => setFormData({ ...formData, display_name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                  placeholder="AIM-9L 响尾蛇"
                />
              </div>
            </div>

            {/* 分类信息 */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">类型</label>
                <select
                  value={formData.missile_type || 'aam'}
                  onChange={(e) => setFormData({ ...formData, missile_type: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                >
                  {MISSILE_TYPES.map(t => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">制导方式</label>
                <select
                  value={formData.guidance || 'active'}
                  onChange={(e) => setFormData({ ...formData, guidance: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                >
                  {GUIDANCE_TYPES.map(t => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* 描述 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">描述</label>
              <textarea
                value={formData.description || ''}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                rows={3}
                placeholder="导弹描述信息..."
              />
            </div>

            {/* 性能参数 */}
            <div className="border-t border-gray-200 pt-4">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">性能参数</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    最大射程 (km)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.max_range ?? ''}
                    onChange={(e) => setFormData({ ...formData, max_range: parseOptionalNumber(e.target.value) })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                    placeholder="18"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    最大速度 (m/s)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.max_speed ?? ''}
                    onChange={(e) => setFormData({ ...formData, max_speed: parseOptionalNumber(e.target.value) })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                    placeholder="850"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    杀伤半径 (m)
                  </label>
                  <input
                    type="number"
                    value={formData.kill_radius ?? ''}
                    onChange={(e) => setFormData({ ...formData, kill_radius: parseOptionalNumber(e.target.value) })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                    placeholder="10"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    最大过载 (G)
                  </label>
                  <input
                    type="number"
                    value={formData.max_g ?? ''}
                    onChange={(e) => setFormData({ ...formData, max_g: parseOptionalNumber(e.target.value) })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                    placeholder="30"
                  />
                </div>
              </div>
            </div>

            {/* 扩展参数 */}
            <div className="border-t border-gray-200 pt-4">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">扩展参数</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">最小射程 (km)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.min_range ?? ''}
                    onChange={(e) => setFormData({ ...formData, min_range: parseOptionalNumber(e.target.value) })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                    placeholder="0.3"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">导引头视场角 (°)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.seeker_fov ?? ''}
                    onChange={(e) => setFormData({ ...formData, seeker_fov: parseOptionalNumber(e.target.value) })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                    placeholder="40"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">导引头距离 (km)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.seeker_range ?? ''}
                    onChange={(e) => setFormData({ ...formData, seeker_range: parseOptionalNumber(e.target.value) })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                    placeholder="18"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">战斗部质量 (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.warhead_weight ?? ''}
                    onChange={(e) => setFormData({ ...formData, warhead_weight: parseOptionalNumber(e.target.value) })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                    placeholder="10"
                  />
                </div>
              </div>
            </div>

            {/* 状态 */}
            <div className="border-t border-gray-200 pt-4">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={formData.is_active !== false}
                  onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                  className="w-4 h-4 text-red-600 rounded focus:ring-2 focus:ring-red-500"
                />
                <span className="text-sm font-medium text-gray-700">启用模型</span>
              </label>
            </div>
          </div>
        </form>

        {/* 底部按钮 */}
        <div className="flex items-center justify-end gap-3 p-6 border-t border-gray-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
          >
            取消
          </button>
          <button
            type="submit"
            onClick={handleSubmit}
            disabled={loading}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                保存中...
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                保存
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
