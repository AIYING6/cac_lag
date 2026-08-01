import { useState, useEffect } from 'react'
import { 
  User as UserIcon, 
  Mail, 
  Phone, 
  FileText, 
  Save, 
  Loader2,
  Edit3,
  AlertCircle
} from 'lucide-react'
import { motion } from 'framer-motion'
import toast from 'react-hot-toast'
import { User } from '@/types'

// 邮箱格式验证
const isValidEmail = (email: string): boolean => {
  if (!email) return true // 允许为空
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}

export interface BasicInfoData {
  full_name: string
  email: string
  bio: string
  phone: string
}

interface BasicInfoFormProps {
  user: User | null
  isLoading: boolean
  onSubmit: (data: BasicInfoData) => void
}

export function BasicInfoForm({ user, isLoading, onSubmit }: BasicInfoFormProps) {
  const [formData, setFormData] = useState<BasicInfoData>({
    full_name: '',
    email: '',
    bio: '',
    phone: '',
  })
  const [isDirty, setIsDirty] = useState(false)
  const [focusedField, setFocusedField] = useState<string | null>(null)

  // 当 user 数据加载或更新时，同步到表单（如果用户没有正在编辑）
  useEffect(() => {
    if (!user) return
    if (isDirty) return // 防止用户输入时被覆盖
    
    setFormData({
      full_name: user.full_name || '',
      email: user.email || '',
      bio: user.bio || '',
      phone: user.phone || '',
    })
  }, [user, isDirty])

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    setIsDirty(true)
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    })
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    
    // 前端邮箱格式验证
    const trimmedEmail = formData.email.trim()
    if (trimmedEmail && !isValidEmail(trimmedEmail)) {
      toast.error('请输入有效的邮箱地址')
      return
    }
    
    onSubmit({
      full_name: formData.full_name.trim(),
      email: trimmedEmail,
      bio: formData.bio.trim(),
      phone: formData.phone.trim(),
    })
    // isDirty 重置由父组件通过 key 控制（成功后重新挂载组件）
  }

  // 检查邮箱格式是否有效
  const emailError = formData.email.trim() && !isValidEmail(formData.email.trim())

  const containerVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { duration: 0.4, ease: 'easeOut' as const }
    }
  }

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-4"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InputField
            id="username"
            label="用户名"
            value={user?.username || ''}
            disabled={true}
            icon={UserIcon}
            helperText="用户名用于系统唯一标识，不可修改"
          />

          <InputField
            id="full_name"
            name="full_name"
            label="姓名"
            value={formData.full_name}
            onChange={handleChange}
            onFocus={() => setFocusedField('full_name')}
            onBlur={() => setFocusedField(null)}
            isFocused={focusedField === 'full_name'}
            disabled={isLoading}
            icon={UserIcon}
            placeholder="您的姓名"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <InputField
              id="email"
              name="email"
              type="email"
              label="邮箱地址"
              value={formData.email}
              onChange={handleChange}
              onFocus={() => setFocusedField('email')}
              onBlur={() => setFocusedField(null)}
              isFocused={focusedField === 'email'}
              disabled={isLoading}
              icon={Mail}
              placeholder="your@email.com"
              hasError={!!emailError}
              helperText={emailError ? '邮箱格式不正确' : undefined}
            />

            <InputField
              id="phone"
              name="phone"
              type="tel"
              label="手机号码"
              value={formData.phone}
              onChange={handleChange}
              onFocus={() => setFocusedField('phone')}
              onBlur={() => setFocusedField(null)}
              isFocused={focusedField === 'phone'}
              disabled={isLoading}
              icon={Phone}
              placeholder="联系电话"
            />
          </div>

          <div>
            <label htmlFor="bio" className="block text-sm font-medium text-slate-400 mb-1.5 ml-1">
              个人简介
            </label>
            <div className="relative group transition-all duration-200">
              <FileText className={`absolute left-3 top-3 w-4 h-4 transition-colors ${focusedField === 'bio' ? 'text-cyan-400' : 'text-slate-500'}`} />
              <textarea
                id="bio"
                name="bio"
                rows={2}
                value={formData.bio}
                onChange={handleChange}
                onFocus={() => setFocusedField('bio')}
                onBlur={() => setFocusedField(null)}
                className={`w-full pl-10 pr-4 py-3 border rounded-xl resize-none outline-none transition-all duration-200 bg-slate-900/50 text-slate-200
                  ${focusedField === 'bio' 
                    ? 'border-cyan-500 bg-slate-800' 
                    : 'border-slate-600/50 hover:border-slate-500/50'
                  }
                  ${isLoading ? 'opacity-60 cursor-not-allowed' : ''}
                `}
                placeholder="简单介绍一下自己..."
                maxLength={500}
                disabled={isLoading}
              />
              <div className="absolute bottom-3 right-3 text-xs text-slate-500 bg-slate-800/80 px-1.5 py-0.5 rounded backdrop-blur-sm border border-slate-600/50">
                {formData.bio.length}/500
              </div>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="submit"
              disabled={isLoading || !isDirty || !!emailError}
              className={`
                inline-flex items-center gap-2 px-5 py-2 rounded-lg font-medium transition-all shadow-md text-sm
                ${isLoading || !isDirty || emailError
                  ? 'bg-slate-700 text-slate-500 cursor-not-allowed shadow-none'
                  : 'bg-cyan-500 hover:bg-cyan-600 text-white'
                }
              `}
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  保存中...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  保存更改
                </>
              )}
            </motion.button>
          </div>
        </form>
      </motion.div>
  )
}

interface InputFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string
  icon: React.ComponentType<{ className?: string }>
  helperText?: string
  isFocused?: boolean
  hasError?: boolean
}

function InputField({ label, icon: Icon, helperText, isFocused, hasError, className, disabled, ...props }: InputFieldProps) {
  return (
    <div>
      <label htmlFor={props.id} className="block text-sm font-medium text-slate-400 mb-2 ml-1">
        {label}
      </label>
      <div className="relative group transition-all duration-200">
        <Icon className={`absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 transition-colors ${
          hasError ? 'text-red-400' : isFocused ? 'text-cyan-400' : 'text-slate-500'
        }`} />
        <input
          {...props}
          disabled={disabled}
          className={`
            w-full pl-10 pr-4 py-2.5 border rounded-xl outline-none transition-all duration-200 bg-slate-900/50
            ${hasError
              ? 'border-red-500 bg-slate-900/50'
              : isFocused 
                ? 'border-cyan-500 bg-slate-800' 
                : 'border-slate-600/50 hover:border-slate-500/50'
            }
            ${disabled ? 'bg-slate-800/50 text-slate-500 cursor-not-allowed border-slate-700/50' : 'text-slate-200'}
            ${className || ''}
          `}
        />
      </div>
      {helperText && (
        <p className={`text-xs mt-1.5 ml-1 flex items-center gap-1 ${hasError ? 'text-red-400' : 'text-slate-500'}`}>
          {hasError && <AlertCircle className="w-3 h-3" />}
          {helperText}
        </p>
      )}
    </div>
  )
}
