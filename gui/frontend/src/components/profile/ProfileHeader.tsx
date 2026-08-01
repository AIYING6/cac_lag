import { useRef } from 'react'
import { 
  Camera, 
  Trash2, 
  Calendar, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  Shield, 
  Loader2,
  Mail,
  User as UserIcon,
  Crown,
  Code2
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import toast from 'react-hot-toast'
import { User } from '@/types'
import { resolveApiAssetUrl } from '@/utils/url'

interface ProfileHeaderProps {
  user: User | null
  isUploadingAvatar: boolean
  isDeletingAvatar: boolean
  isRequestingEmailVerification?: boolean
  onUploadAvatar: (file: File) => void
  onDeleteAvatar: () => void
  onRequestEmailVerification?: () => void
}

export function ProfileHeader({
  user,
  isUploadingAvatar,
  isDeletingAvatar,
  isRequestingEmailVerification = false,
  onUploadAvatar,
  onDeleteAvatar,
  onRequestEmailVerification
}: ProfileHeaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleAvatarClick = () => {
    fileInputRef.current?.click()
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      // 前端验证：文件类型
      if (!file.type.startsWith('image/')) {
        toast.error('请选择图片文件')
        e.target.value = ''
        return
      }
      // 前端验证：文件大小 (5MB)
      if (file.size > 5 * 1024 * 1024) {
        toast.error('图片大小不能超过 5MB')
        e.target.value = ''
        return
      }
      onUploadAvatar(file)
    }
    e.target.value = ''
  }

  const avatarUrl = resolveApiAssetUrl(user?.avatar)

  const getRoleConfig = (role?: string) => {
    switch (role) {
      case 'admin':
        return {
          label: '管理员',
          color: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
          icon: Crown
        }
      case 'developer':
        return {
          label: '开发者',
          color: 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30',
          icon: Code2
        }
      default:
        return {
          label: '用户',
          color: 'bg-slate-500/20 text-slate-400 border-slate-500/30',
          icon: UserIcon
        }
    }
  }

  const roleConfig = getRoleConfig(user?.role)
  const RoleIcon = roleConfig.icon

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="bg-slate-800/80 backdrop-blur-sm rounded-2xl border border-slate-700/50 overflow-hidden shadow-xl"
    >
      {/* 顶部背景图 - 使用系统渐变风格 */}
      <div className="h-32 bg-gradient-to-r from-blue-600 via-cyan-600 to-teal-600 relative overflow-hidden">
        <div className="absolute inset-0 bg-grid-white/[0.05] bg-[length:24px_24px]" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />
        <div className="absolute -bottom-8 -right-8 w-64 h-64 bg-white/10 rounded-full blur-3xl" />
        <div className="absolute -top-8 -left-8 w-64 h-64 bg-white/10 rounded-full blur-3xl" />
      </div>
      
      <div className="px-6 pb-5">
        <div className="relative flex flex-col md:flex-row justify-between items-end -mt-12 mb-4 gap-4">
          <div className="flex flex-col md:flex-row items-center md:items-end gap-6 w-full md:w-auto">
            {/* 头像区域 */}
            <div className="relative group">
              <motion.div
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="w-24 h-24 rounded-xl border-4 border-slate-800 shadow-xl bg-slate-800 flex items-center justify-center overflow-hidden cursor-pointer relative z-10"
                onClick={handleAvatarClick}
              >
                <AnimatePresence mode="wait">
                  {avatarUrl ? (
                    <motion.img 
                      key="avatar"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      src={avatarUrl} 
                      alt="头像" 
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <motion.div
                      key="placeholder"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="w-full h-full bg-gradient-to-br from-cyan-500 to-cyan-600 flex items-center justify-center"
                    >
                      <span className="text-4xl font-bold text-white">
                        {user?.username?.charAt(0)?.toUpperCase() || 'U'}
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>
                
                {/* 上传遮罩 */}
                <div className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 backdrop-blur-[2px]">
                  {isUploadingAvatar ? (
                    <Loader2 className="w-8 h-8 text-white animate-spin" />
                  ) : (
                    <>
                      <Camera className="w-8 h-8 text-white mb-1" />
                      <span className="text-xs text-white font-medium">更换头像</span>
                    </>
                  )}
                </div>
              </motion.div>

              {/* 删除头像按钮 */}
              <AnimatePresence>
                {user?.avatar && (
                  <motion.button
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0, opacity: 0 }}
                    onClick={(e) => {
                      e.stopPropagation()
                      onDeleteAvatar()
                    }}
                    disabled={isDeletingAvatar}
                    className="absolute -bottom-2 -right-2 p-2 bg-slate-700 rounded-full text-red-400 hover:text-red-300 hover:bg-red-500/10 border border-slate-600 shadow-lg transition-colors z-20 group/delete"
                    title="删除头像"
                  >
                    {isDeletingAvatar ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4 transition-transform group-hover/delete:scale-110" />
                    )}
                  </motion.button>
                )}
              </AnimatePresence>
              
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            {/* 用户基本信息 */}
            <div className="text-center md:text-left mb-1 space-y-1.5">
              <div className="flex flex-col md:flex-row items-center gap-3">
                <h1 className="text-3xl font-bold text-slate-100 tracking-tight">{user?.username}</h1>
                <div className="flex items-center gap-2">
                  <span className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border shadow-sm ${roleConfig.color}`}>
                    <RoleIcon className="w-3.5 h-3.5" />
                    {roleConfig.label}
                  </span>
                  <span className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border shadow-sm ${
                    user?.is_active
                      ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                      : 'bg-rose-500/20 text-rose-400 border-rose-500/30'
                  }`}>
                    <Shield className="w-3.5 h-3.5" />
                    {user?.is_active ? '状态正常' : '已禁用'}
                  </span>
                </div>
              </div>
              <div className="flex flex-col md:flex-row items-center gap-2 text-xs text-slate-400">
                <div className="flex items-center gap-2 px-3 py-1 rounded-lg bg-slate-700/50 border border-slate-600/50">
                  <Mail className="w-4 h-4 text-slate-500" />
                  <span className="font-medium">{user?.email || '未设置邮箱'}</span>
                </div>
                <div className="flex items-center gap-2 px-3 py-1 rounded-lg bg-slate-700/50 border border-slate-600/50">
                  <span className="w-4 h-4 flex items-center justify-center font-mono text-xs font-bold text-slate-500 border border-slate-500 rounded bg-slate-800">ID</span>
                  <span className="font-mono text-slate-400">#{user?.id}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 详细信息网格 */}
        <div className="grid grid-cols-3 gap-3">
          <StatCard 
            icon={Calendar}
            iconColor="text-blue-500"
            label="注册时间"
            value={user?.created_at ? new Date(user.created_at).toLocaleDateString('zh-CN') : 'N/A'}
            delay={0.1}
          />
          <StatCard 
            icon={Clock}
            iconColor="text-purple-500"
            label="上次登录"
            value={user?.last_login_at ? new Date(user.last_login_at).toLocaleString('zh-CN') : '首次登录'}
            delay={0.2}
          />
          <StatCard 
            icon={user?.is_verified ? CheckCircle2 : XCircle}
            iconColor={user?.is_verified ? 'text-emerald-500' : 'text-amber-500'}
            label="邮箱验证"
            value={user?.is_verified ? '已验证' : '未验证'}
            valueColor={user?.is_verified ? 'text-emerald-400' : 'text-amber-400'}
            delay={0.3}
          />
        </div>

        {/* 邮箱验证操作 */}
        {user?.email && !user.is_verified && onRequestEmailVerification && (
          <div className="mt-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30">
            <div className="text-sm">
              <p className="font-semibold text-amber-400">邮箱尚未验证</p>
              <p className="text-amber-300/80">生成验证链接后打开页面完成验证。</p>
            </div>
            <button
              type="button"
              onClick={onRequestEmailVerification}
              disabled={isRequestingEmailVerification}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 border border-amber-500/30 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
            >
              {isRequestingEmailVerification ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  生成中...
                </>
              ) : (
                <>
                  <Mail className="w-4 h-4" />
                  生成验证链接
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </motion.div>
  )
}

interface StatCardProps {
  icon: React.ComponentType<{ className?: string }>
  iconColor: string
  label: string
  value: string
  valueColor?: string
  delay: number
}

function StatCard({ icon: Icon, iconColor, label, value, valueColor = 'text-slate-200', delay }: StatCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4 }}
      className="flex items-center gap-3 p-3 rounded-xl bg-slate-700/30 border border-slate-600/30 hover:bg-slate-700/50 transition-colors"
    >
      <div className="p-2 bg-slate-800 rounded-lg shadow-sm border border-slate-600/50">
        <Icon className={`w-4 h-4 ${iconColor}`} />
      </div>
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-slate-500 mb-0.5">{label}</p>
        <p className={`text-xs font-semibold truncate ${valueColor}`}>{value}</p>
      </div>
    </motion.div>
  )
}
