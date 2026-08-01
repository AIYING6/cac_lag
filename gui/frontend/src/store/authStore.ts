import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User } from '@/types'

interface AuthState {
  user: User | null
  accessToken: string | null
  refreshToken: string | null
  isAuthenticated: boolean
  
  // Actions
  setAuth: (user: User, accessToken: string, refreshToken: string) => void
  clearAuth: () => void
  updateUser: (user: Partial<User>) => void
  checkAuth: () => boolean
  syncTokensFromStorage: () => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,

      setAuth: (user, accessToken, refreshToken) => {
        localStorage.setItem('access_token', accessToken)
        localStorage.setItem('refresh_token', refreshToken)
        set({
          user,
          accessToken,
          refreshToken,
          isAuthenticated: true,
        })
      },

      clearAuth: () => {
        localStorage.removeItem('access_token')
        localStorage.removeItem('refresh_token')
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          isAuthenticated: false,
        })
      },

      updateUser: (updatedUser) =>
        set((state) => ({
          user: state.user ? { ...state.user, ...updatedUser } : null,
        })),

      checkAuth: () => {
        const token = localStorage.getItem('access_token')
        const state = get()
        const isAuth = !!token
        
        if (isAuth !== state.isAuthenticated) {
          set({ isAuthenticated: isAuth })
          if (!token) {
            set({
              user: null,
              accessToken: null,
              refreshToken: null,
              isAuthenticated: false,
            })
          }
        }
        
        // 同步 localStorage 中可能被拦截器刷新的 token
        if (isAuth) {
          const currentAccess = localStorage.getItem('access_token')
          const currentRefresh = localStorage.getItem('refresh_token')
          if (currentAccess !== state.accessToken || currentRefresh !== state.refreshToken) {
            set({
              accessToken: currentAccess,
              refreshToken: currentRefresh,
            })
          }
        }
        
        return isAuth
      },

      /**
       * 从 localStorage 同步 token 到 store。
       * 当 api.ts 拦截器自动刷新 token 后，调用此方法让 store 保持一致。
       */
      syncTokensFromStorage: () => {
        const access = localStorage.getItem('access_token')
        const refresh = localStorage.getItem('refresh_token')
        const state = get()
        if (access && access !== state.accessToken) {
          set({
            accessToken: access,
            refreshToken: refresh,
            isAuthenticated: true,
          })
        } else if (!access && state.isAuthenticated) {
          set({
            user: null,
            accessToken: null,
            refreshToken: null,
            isAuthenticated: false,
          })
        }
      },
    }),
    {
      name: 'auth-storage',
      onRehydrateStorage: () => (state) => {
        if (state) {
          const token = localStorage.getItem('access_token')
          const isAuth = !!token
          if (isAuth !== state.isAuthenticated) {
            state.isAuthenticated = isAuth
            if (!token) {
              state.user = null
              state.accessToken = null
              state.refreshToken = null
              state.isAuthenticated = false
            }
          }
          // 从 localStorage 同步最新 token
          if (token) {
            state.accessToken = token
            state.refreshToken = localStorage.getItem('refresh_token')
          }
        }
      },
    }
  )
)

// 监听 localStorage 变化（跨 tab / 拦截器刷新时自动同步）
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'access_token' || e.key === 'refresh_token') {
      useAuthStore.getState().syncTokensFromStorage()
    }
  })

  // 定期同步（捕获同标签页内 api 拦截器刷新的 token）
  setInterval(() => {
    useAuthStore.getState().syncTokensFromStorage()
  }, 10000)
}
