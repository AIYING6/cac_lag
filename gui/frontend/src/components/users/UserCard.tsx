import { 
  Mail, 
  Calendar, 
  Clock, 
  MoreHorizontal, 
  Edit3, 
  Key, 
  Trash2, 
  CheckCircle2, 
  XCircle,
  Shield,
  ShieldAlert,
  Loader2
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { User } from '@/types'
import { useState, useRef, useEffect } from 'react'
import { resolveApiAssetUrl } from '@/utils/url'

interface UserCardProps {
  user: User
  currentUser: User | null
  getRoleConfig: (role?: string) => any
  onEdit: (user: User) => void
  onResetPassword: (user: User) => void
  onDelete: (userId: number) => void
  onToggleStatus: (userId: number, isActive: boolean) => void
  isDeleting?: boolean
  isTogglingStatus?: boolean
}

export function UserCard({
  user,
  currentUser,
  getRoleConfig,
  onEdit,
  onResetPassword,
  onDelete,
  onToggleStatus,
  isDeleting,
  isTogglingStatus
}: UserCardProps) {
  const [showMenu, setShowMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const isCurrentUser = user.id === currentUser?.id
  const roleConfig = getRoleConfig(user.role)
  const RoleIcon = roleConfig.icon
  const avatarUrl = resolveApiAssetUrl(user.avatar)

  // Click outside to close menu
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowMenu(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [menuRef])

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      whileHover={{ y: -4, transition: { duration: 0.2 } }}
      className={`relative bg-white rounded-2xl border transition-all duration-300 group
        ${user.is_active ? 'border-gray-100 shadow-sm hover:shadow-xl hover:border-blue-100' : 'border-gray-200 bg-gray-50/50 opacity-75'}`}
    >
      <div className="p-6">
        {/* Header: Avatar & Menu */}
        <div className="flex justify-between items-start mb-4">
          <div className="relative">
            <motion.div 
              whileHover={{ scale: 1.05 }}
              className={`w-16 h-16 rounded-2xl shadow-sm overflow-hidden 
                ${user.is_active ? 'bg-gradient-to-br from-blue-500 to-indigo-600' : 'bg-gray-300'}`}
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={user.username}
                  className={`w-full h-full object-cover ${!user.is_active && 'grayscale'}`}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xl font-bold text-white">
                  {user.username.charAt(0).toUpperCase()}
                </div>
              )}
            </motion.div>
            
            {/* Status Dot */}
            <button
              type="button"
              onClick={() => {
                if (isCurrentUser || isTogglingStatus) return
                onToggleStatus(user.id, !user.is_active)
              }}
              disabled={isCurrentUser || isTogglingStatus}
              className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 border-white flex items-center justify-center shadow-sm transition-transform
              ${user.is_active ? 'bg-emerald-500' : 'bg-rose-500'}
              ${isCurrentUser ? 'cursor-not-allowed opacity-80' : 'cursor-pointer hover:scale-110'}
              ${isTogglingStatus ? 'cursor-wait' : ''}`}
              title={
                isCurrentUser
                  ? '不能操作自己的账号状态'
                  : user.is_active
                    ? '点击禁用账号'
                    : '点击启用账号'
              }
            >
              {isTogglingStatus ? (
                <Loader2 className="w-3 h-3 text-white animate-spin" />
              ) : user.is_active ? (
                <CheckCircle2 className="w-3 h-3 text-white" />
              ) : (
                <XCircle className="w-3 h-3 text-white" />
              )}
            </button>
          </div>

          {!isCurrentUser && (
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setShowMenu(!showMenu)}
                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-50 rounded-lg transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100"
              >
                <MoreHorizontal className="w-5 h-5" />
              </button>
              
              <AnimatePresence>
                {showMenu && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 10 }}
                    className="absolute right-0 top-full mt-1 w-40 bg-white rounded-xl shadow-xl border border-gray-100 z-20 py-1 overflow-hidden origin-top-right"
                  >
                    <button
                      onClick={() => { onEdit(user); setShowMenu(false) }}
                      className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                    >
                      <Edit3 className="w-4 h-4 text-blue-500" />
                      编辑资料
                    </button>
                    <button
                      onClick={() => { onResetPassword(user); setShowMenu(false) }}
                      className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                    >
                      <Key className="w-4 h-4 text-amber-500" />
                      重置密码
                    </button>
                    <div className="h-px bg-gray-50 my-1" />
                    <button
                      onClick={() => { onToggleStatus(user.id, !user.is_active); setShowMenu(false) }}
                      disabled={isTogglingStatus}
                      className={`w-full px-4 py-2 text-left text-sm hover:bg-gray-50 flex items-center gap-2
                        ${user.is_active ? 'text-amber-600' : 'text-emerald-600'}`}
                    >
                      {user.is_active ? (
                        <>
                          <ShieldAlert className="w-4 h-4" />
                          禁用账号
                        </>
                      ) : (
                        <>
                          <Shield className="w-4 h-4" />
                          启用账号
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => { onDelete(user.id); setShowMenu(false) }}
                      disabled={isDeleting}
                      className="w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                    >
                      <Trash2 className="w-4 h-4" />
                      删除用户
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Info */}
        <div className="mb-4">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="text-lg font-bold text-gray-900 truncate" title={user.username}>{user.username}</h3>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${roleConfig.color} flex items-center gap-1 uppercase tracking-wider`}>
              <RoleIcon className="w-3 h-3" />
              {roleConfig.label}
            </span>
          </div>
          <p className="text-sm text-gray-500 truncate">{user.full_name || '未设置姓名'}</p>
        </div>

        {/* Details */}
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 text-sm text-gray-600 bg-gray-50/50 p-2 rounded-lg border border-transparent group-hover:border-gray-100 transition-colors">
            <div className="p-1 bg-white rounded-md shadow-sm text-gray-400">
              <Mail className="w-3.5 h-3.5" />
            </div>
            <span className="truncate flex-1 text-xs">{user.email || '无邮箱'}</span>
            {user.is_verified && (
              <span title="邮箱已验证">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              </span>
            )}
          </div>
          
          <div className="flex items-center justify-between text-[11px] text-gray-400 pt-2 border-t border-gray-50">
            <div className="flex items-center gap-1.5" title="注册时间">
              <Calendar className="w-3 h-3" />
              {user.created_at && !isNaN(new Date(user.created_at).getTime())
                ? new Date(user.created_at).toLocaleDateString()
                : '-'}
            </div>
            <div className="flex items-center gap-1.5" title="上次登录">
              <Clock className="w-3 h-3" />
              {user.last_login_at && !isNaN(new Date(user.last_login_at).getTime())
                ? new Date(user.last_login_at).toLocaleDateString()
                : '未登录'}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  )
}
