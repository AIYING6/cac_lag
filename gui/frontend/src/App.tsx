import React, { Suspense, lazy, Component, ErrorInfo, ReactNode } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useAuthStore } from './store/authStore'

// Layouts
import AuthLayout from './components/layouts/AuthLayout'
import DashboardLayout from './components/layouts/DashboardLayout'
import SplashScreen from './components/SplashScreen'
import BattlefieldCommandPage from './pages/BattlefieldCommandPage'

// 加载中占位组件
const LoadingFallback = () => {
  const [showTimeout, setShowTimeout] = React.useState(false)
  
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setShowTimeout(true)
    }, 10000)
    
    return () => clearTimeout(timer)
  }, [])
  
  return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="text-center">
        <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-4"></div>
        <p className="text-gray-600">加载中...</p>
        {showTimeout && (
          <div className="mt-4 text-sm text-red-600">
            <p>加载时间较长，请检查网络连接或刷新页面</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              刷新页面
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// 错误边界组件
class ErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; error?: Error }
> {
  constructor(props: { children: ReactNode }) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('页面加载错误:', error, errorInfo)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex items-center justify-center min-h-screen bg-gray-50">
          <div className="text-center max-w-md p-6">
            <div className="text-red-600 text-6xl mb-4">⚠️</div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">页面加载失败</h2>
            <p className="text-gray-600 mb-4">
              {this.state.error?.message || '加载页面时发生错误'}
            </p>
            <button
              onClick={() => {
                this.setState({ hasError: false, error: undefined })
                window.location.reload()
              }}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              刷新页面
            </button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

// 懒加载页面
const LoginPage = lazy(() => import('./pages/LoginPage'))
const RegisterPage = lazy(() => import('./pages/RegisterPage'))
const TasksPage = lazy(() => import('./pages/TasksPage'))
const CreateTaskPage = lazy(() => import('./pages/CreateTaskPage'))
const TaskDetailPage = lazy(() => import('./pages/TaskDetailPage'))
const ProfilePage = lazy(() => import('./pages/ProfilePage'))
const ScenariosPage = lazy(() => import('./pages/ScenariosPage'))
const ScenarioEditorPage = lazy(() => import('./pages/ScenarioEditorPage'))
const ModelsPage = lazy(() => import('./pages/ModelsPage'))
const TacticsPage = lazy(() => import('./pages/TacticsPage'))
const MapDynamicPlotPage = lazy(() => import('./pages/MapDynamicPlotPage'))
const UsersPage = lazy(() => import('./pages/UsersPage'))
const EmailVerifyPage = lazy(() => import('./pages/EmailVerifyPage'))

function shouldSkipSplash(search: string) {
  const params = new URLSearchParams(search)
  return params.get('embedded') === '1' || params.get('skipSplash') === '1'
}

// Protected Route Component
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuthStore()
  
  const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null
  
  React.useEffect(() => {
    if (!token && isAuthenticated) {
      useAuthStore.getState().clearAuth()
    }
  }, [token, isAuthenticated])
  
  if (!token) {
    return <Navigate to="/login" replace />
  }
  
  return <>{children}</>
}

function App() {
  const location = useLocation()
  const skipSplash = React.useMemo(() => shouldSkipSplash(location.search), [location.search])
  
  // 使用 localStorage 判断是否为首次访问，只在首次访问时显示启动页面
  const [showSplash, setShowSplash] = React.useState(() => {
    if (skipSplash) return false
    const hasSeenSplash = localStorage.getItem('hasSeenSplash')
    return !hasSeenSplash
  })

  const handleSplashClose = () => {
    setShowSplash(false)
    localStorage.setItem('hasSeenSplash', 'true')
  }

  React.useEffect(() => {
    if (skipSplash) {
      setShowSplash(false)
    }
  }, [skipSplash])

  React.useEffect(() => {
    console.log('✅ App 组件已渲染')
  }, [])
  
  return (
    <ErrorBoundary>
      {showSplash ? (
        <SplashScreen onClose={handleSplashClose} />
      ) : (
        <Suspense fallback={<LoadingFallback />}>
        <Routes>
          {/* 公开路由 - 认证页面 */}
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>

          {/* 公开路由 - 邮箱验证（允许未登录访问） */}
          <Route path="/verify-email" element={<EmailVerifyPage />} />

          {/* 受保护路由 */}
          <Route
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<Navigate to="/tasks" replace />} />
            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/tasks/create" element={<CreateTaskPage />} />
            <Route path="/tasks/:taskId" element={<TaskDetailPage />} />
            <Route path="/scenarios" element={<ScenariosPage />} />
            <Route path="/scenarios/editor" element={<ScenarioEditorPage />} />
            <Route path="/scenarios/editor/:path" element={<ScenarioEditorPage />} />
            <Route path="/models" element={<ModelsPage />} />
            <Route path="/tactics" element={<TacticsPage />} />
            <Route path="/battlefield" element={<BattlefieldCommandPage />} />
            <Route path="/map-dynamic-plot" element={<MapDynamicPlotPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/users" element={<UsersPage />} />
          </Route>

          {/* 默认重定向 */}
          <Route path="*" element={<Navigate to="/tasks" replace />} />
        </Routes>
        </Suspense>
      )}
    </ErrorBoundary>
  )
}

export default App
