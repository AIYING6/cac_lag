import { useState } from 'react'
import { 
  Lock, 
  Eye, 
  EyeOff, 
  ShieldCheck,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertCircle
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import toast from 'react-hot-toast'
import { PasswordChangeRequest } from '@/types'

interface SecurityFormProps {
  isLoading: boolean
  onSubmit: (data: PasswordChangeRequest) => void
}

export function SecurityForm({ isLoading, onSubmit }: SecurityFormProps) {
  const [passwordData, setPasswordData] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  })
  
  const [showCurrentPassword, setShowCurrentPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [focusedField, setFocusedField] = useState<string | null>(null)

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPasswordData({
      ...passwordData,
      [e.target.name]: e.target.value,
    })
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    
    if (passwordData.new_password !== passwordData.confirm_password) {
      toast.error('两次输入的新密码不一致')
      return
    }
    
    if (passwordData.new_password.length < 6) {
      toast.error('新密码长度至少为6位')
      return
    }

    if (passwordData.current_password === passwordData.new_password) {
      toast.error('新密码不能与当前密码相同')
      return
    }

    onSubmit({
      current_password: passwordData.current_password,
      new_password: passwordData.new_password,
    })
  }

  const isPasswordValid = passwordData.new_password.length >= 6
  const isPasswordMatch = passwordData.new_password === passwordData.confirm_password && passwordData.new_password !== ''
  const canSubmit = 
    passwordData.current_password && 
    passwordData.new_password && 
    passwordData.confirm_password && 
    isPasswordValid && 
    isPasswordMatch

  const containerVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { duration: 0.4, delay: 0.1, ease: 'easeOut' as const }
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
        <PasswordInput
          id="current_password"
          name="current_password"
          label="当前密码"
          value={passwordData.current_password}
          onChange={handleChange}
          showPassword={showCurrentPassword}
          onTogglePassword={() => setShowCurrentPassword(!showCurrentPassword)}
          onFocus={() => setFocusedField('current_password')}
          onBlur={() => setFocusedField(null)}
          isFocused={focusedField === 'current_password'}
          disabled={isLoading}
          placeholder="输入当前使用的密码"
        />

        <div className="space-y-3 pt-3 border-t border-dashed border-slate-600/50">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <PasswordInput
              id="new_password"
              name="new_password"
              label="新密码"
              value={passwordData.new_password}
              onChange={handleChange}
              showPassword={showNewPassword}
              onTogglePassword={() => setShowNewPassword(!showNewPassword)}
              onFocus={() => setFocusedField('new_password')}
              onBlur={() => setFocusedField(null)}
              isFocused={focusedField === 'new_password'}
              disabled={isLoading}
              placeholder="至少6位字符"
            />

            <PasswordInput
              id="confirm_password"
              name="confirm_password"
              label="确认新密码"
              value={passwordData.confirm_password}
              onChange={handleChange}
              showPassword={showConfirmPassword}
              onTogglePassword={() => setShowConfirmPassword(!showConfirmPassword)}
              onFocus={() => setFocusedField('confirm_password')}
              onBlur={() => setFocusedField(null)}
              isFocused={focusedField === 'confirm_password'}
              disabled={isLoading}
              placeholder="再次输入新密码"
            />
          </div>

          {/* 密码强度/匹配提示 */}
          <div className="flex flex-wrap gap-2">
            <ValidationBadge
              isValid={passwordData.new_password.length >= 6}
              text="长度至少6位"
            />
            
            <AnimatePresence>
              {passwordData.confirm_password && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                >
                  <ValidationBadge
                    isValid={isPasswordMatch}
                    text={isPasswordMatch ? '密码匹配' : '密码不匹配'}
                    isError={!isPasswordMatch}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={isLoading || !canSubmit}
            className={`
              inline-flex items-center gap-2 px-5 py-2 rounded-lg font-medium transition-all shadow-md text-sm
              ${isLoading || !canSubmit
                ? 'bg-slate-700 text-slate-500 cursor-not-allowed shadow-none'
                : 'bg-orange-500 hover:bg-orange-600 text-white'
              }
            `}
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                修改中...
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                修改密码
              </>
            )}
          </motion.button>
        </div>
      </form>
    </motion.div>
  )
}

interface PasswordInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string
  showPassword: boolean
  onTogglePassword: () => void
  isFocused?: boolean
}

function PasswordInput({
  label,
  showPassword,
  onTogglePassword,
  isFocused,
  className,
  disabled,
  ...props
}: PasswordInputProps) {
  return (
    <div>
      <label htmlFor={props.id} className="block text-sm font-medium text-slate-400 mb-2 ml-1">
        {label}
      </label>
      <div className="relative group transition-all duration-200">
        <Lock className={`absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 transition-colors ${isFocused ? 'text-orange-400' : 'text-slate-500'}`} />
        <input
          {...props}
          type={showPassword ? 'text' : 'password'}
          disabled={disabled}
          className={`
            w-full pl-10 pr-12 py-2.5 border rounded-xl outline-none transition-all duration-200 bg-slate-900/50
            ${isFocused
              ? 'border-orange-500 bg-slate-800'
              : 'border-slate-600/50 hover:border-slate-500/50'
            }
            ${disabled ? 'bg-slate-800/50 text-slate-500 cursor-not-allowed border-slate-700/50' : 'text-slate-200'}
            ${className || ''}
          `}
        />
        <button
          type="button"
          onClick={onTogglePassword}
          className="absolute right-3 top-1/2 transform -translate-y-1/2 text-slate-500 hover:text-slate-300 focus:outline-none p-1 rounded-md hover:bg-slate-700/50 transition-colors"
          tabIndex={-1}
        >
          {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
        </button>
      </div>
    </div>
  )
}

function ValidationBadge({ isValid, text, isError }: { isValid: boolean; text: string; isError?: boolean }) {
  const colorClass = isError
    ? 'bg-red-500/10 text-red-400 border-red-500/30'
    : isValid
      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
      : 'bg-slate-500/10 text-slate-400 border-slate-500/30'

  const Icon = isError ? XCircle : isValid ? CheckCircle2 : AlertCircle

  return (
    <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${colorClass} transition-colors duration-300`}>
      <Icon className="w-3.5 h-3.5" />
      <span>{text}</span>
    </div>
  )
}
