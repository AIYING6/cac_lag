import { useState, useEffect } from 'react'
import { X, Save, Loader2, Plane } from 'lucide-react'
import toast from 'react-hot-toast'
import equipmentService from '@/services/equipmentService'
import type { AircraftModel, AircraftModelCreate, AircraftModelUpdate } from '@/services/equipmentService'

interface AircraftModelEditorProps {
  model: AircraftModel | null
  onClose: () => void
  onSave: (model: AircraftModel) => void
}

const AIRCRAFT_TYPES = [
  { value: 'fixed_wing', label: '固定翼' },
  { value: 'rotary_wing', label: '旋翼' },
]

const GENERATIONS = [
  { value: '3rd', label: '第三代' },
  { value: '4th', label: '第四代' },
  { value: '4.5th', label: '四代半' },
  { value: '5th', label: '第五代' },
]

export default function AircraftModelEditor({ model, onClose, onSave }: AircraftModelEditorProps) {
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState<AircraftModelCreate & { is_active?: boolean }>({
    name: '',
    display_name: '',
    description: '',
    aircraft_type: 'fixed_wing',
    generation: '4th',
    jsbsim_model: '',
    max_speed: undefined,
    max_altitude: undefined,
    max_g: undefined,
    max_turn_rate: undefined,
    max_missiles: 4,
    radar_range: undefined,
    radar_fov: undefined,
    image_url: '',
  })

  useEffect(() => {
    if (model) {
      setFormData({
        name: model.name,
        display_name: model.display_name || '',
        description: model.description || '',
        aircraft_type: model.aircraft_type || 'fixed_wing',
        generation: model.generation || '4th',
        jsbsim_model: model.jsbsim_model || '',
        max_speed: model.max_speed,
        max_altitude: model.max_altitude,
        max_g: model.max_g,
        max_turn_rate: model.max_turn_rate,
        max_missiles: model.max_missiles || 4,
        radar_range: model.radar_range,
        radar_fov: model.radar_fov,
        image_url: model.image_url || '',
        is_active: model.is_active !== false,
      })
    }
  }, [model])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!formData.name) {
      toast.error('请填写模型代码')
      return
    }
    if (!formData.display_name) {
      toast.error('请填写显示名称')
      return
    }

    setLoading(true)

    try {
      let savedModel: AircraftModel
      if (model) {
        const updateData: AircraftModelUpdate = {
          display_name: formData.display_name,
          description: formData.description,
          aircraft_type: formData.aircraft_type,
          generation: formData.generation,
          jsbsim_model: formData.jsbsim_model,
          max_speed: formData.max_speed,
          max_altitude: formData.max_altitude,
          max_g: formData.max_g,
          max_turn_rate: formData.max_turn_rate,
          max_missiles: formData.max_missiles,
          radar_range: formData.radar_range,
          radar_fov: formData.radar_fov,
          image_url: formData.image_url,
          is_active: formData.is_active,
        }
        savedModel = await equipmentService.updateAircraftModel(model.id, updateData)
        toast.success('飞机模型更新成功')
      } else {
        savedModel = await equipmentService.createAircraftModel(formData)
        toast.success('飞机模型创建成功')
      }
      onSave(savedModel)
      onClose()
    } catch (error: any) {
      console.error('Failed to save aircraft model:', error)
      toast.error(error?.response?.data?.detail || '保存失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* 头部 */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <Plane className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">
                {model ? '编辑飞机模型' : '创建飞机模型'}
              </h2>
              <p className="text-sm text-gray-500">配置飞机性能参数</p>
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
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  代码名称 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={!!model}
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
                  placeholder="f16"
                />
                {model && <p className="text-xs text-gray-500 mt-1">创建后不可修改</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  显示名称 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.display_name || ''}
                  onChange={(e) => setFormData({ ...formData, display_name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="F-16 战隼"
                />
              </div>
            </div>

            {/* 分类信息 */}
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">飞机类型</label>
                <select
                  value={formData.aircraft_type || 'fixed_wing'}
                  onChange={(e) => setFormData({ ...formData, aircraft_type: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {AIRCRAFT_TYPES.map(t => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">代际</label>
                <select
                  value={formData.generation || '4th'}
                  onChange={(e) => setFormData({ ...formData, generation: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {GENERATIONS.map(g => (
                    <option key={g.value} value={g.value}>{g.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">JSBSim模型</label>
                <input
                  type="text"
                  value={formData.jsbsim_model || ''}
                  onChange={(e) => setFormData({ ...formData, jsbsim_model: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="f16"
                />
              </div>
            </div>

            {/* 描述 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">描述</label>
              <textarea
                value={formData.description || ''}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                rows={3}
                placeholder="飞机描述信息..."
              />
            </div>

            {/* 性能参数 */}
            <div className="border-t border-gray-200 pt-4">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">性能参数</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    最大速度 (m/s)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.max_speed || ''}
                    onChange={(e) => setFormData({ ...formData, max_speed: e.target.value ? parseFloat(e.target.value) : undefined })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="600"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    最大高度 (m)
                  </label>
                  <input
                    type="number"
                    value={formData.max_altitude || ''}
                    onChange={(e) => setFormData({ ...formData, max_altitude: e.target.value ? parseFloat(e.target.value) : undefined })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="15000"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    最大过载 (G)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.max_g || ''}
                    onChange={(e) => setFormData({ ...formData, max_g: e.target.value ? parseFloat(e.target.value) : undefined })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="9"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    最大转弯率 (°/s)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.max_turn_rate || ''}
                    onChange={(e) => setFormData({ ...formData, max_turn_rate: e.target.value ? parseFloat(e.target.value) : undefined })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="20"
                  />
                </div>
              </div>
            </div>

            {/* 武器和雷达 */}
            <div className="border-t border-gray-200 pt-4">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">武器与雷达</h3>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    最大挂载导弹数
                  </label>
                  <input
                    type="number"
                    value={formData.max_missiles || ''}
                    onChange={(e) => setFormData({ ...formData, max_missiles: e.target.value ? parseInt(e.target.value) : undefined })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="6"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    雷达探测距离 (km)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.radar_range || ''}
                    onChange={(e) => setFormData({ ...formData, radar_range: e.target.value ? parseFloat(e.target.value) : undefined })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="150"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    雷达视场角 (°)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.radar_fov || ''}
                    onChange={(e) => setFormData({ ...formData, radar_fov: e.target.value ? parseFloat(e.target.value) : undefined })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="120"
                  />
                </div>
              </div>
            </div>

            {/* 图片URL */}
            <div className="border-t border-gray-200 pt-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                图片URL
              </label>
              <input
                type="text"
                value={formData.image_url || ''}
                onChange={(e) => setFormData({ ...formData, image_url: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="https://example.com/f16.jpg"
              />
            </div>

            {/* 状态 */}
            {model && (
              <div className="border-t border-gray-200 pt-4">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.is_active !== false}
                    onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                    className="w-4 h-4 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
                  />
                  <span className="text-sm font-medium text-gray-700">启用模型</span>
                </label>
              </div>
            )}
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
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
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
