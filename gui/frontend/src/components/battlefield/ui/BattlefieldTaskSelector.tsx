/**
 * 战场态势任务选择器（浅色主题版）
 * 用于在战场页面内选择关联的训练任务或进入演示模式
 */

import { useState, useEffect, useMemo } from 'react';
import {
  X,
  Search,
  Clock,
  Plane,
  Activity,
  Zap,
  Monitor,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';
import { trainingService } from '@/services/trainingService';
import type { TrainingTask } from '@/types';

interface BattlefieldTaskSelectorProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTask: (taskId: number) => void;
  onDemoMode: () => void;
  currentTaskId?: number;
}

const statusConfig: Record<string, { color: string; label: string; dot: string }> = {
  running: { color: 'text-green-600 bg-green-50 border-green-200', label: '运行中', dot: 'bg-green-500 animate-pulse' },
  completed: { color: 'text-blue-600 bg-blue-50 border-blue-200', label: '已完成', dot: 'bg-blue-500' },
  paused: { color: 'text-yellow-600 bg-yellow-50 border-yellow-200', label: '已暂停', dot: 'bg-yellow-500' },
  pending: { color: 'text-gray-500 bg-gray-50 border-gray-200', label: '等待中', dot: 'bg-gray-400' },
  failed: { color: 'text-red-600 bg-red-50 border-red-200', label: '失败', dot: 'bg-red-500' },
  stopped: { color: 'text-gray-500 bg-gray-50 border-gray-200', label: '已停止', dot: 'bg-gray-400' },
};

export default function BattlefieldTaskSelector({
  isOpen,
  onClose,
  onSelectTask,
  onDemoMode,
  currentTaskId,
}: BattlefieldTaskSelectorProps) {
  const [tasks, setTasks] = useState<TrainingTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'running' | 'completed'>('all');

  useEffect(() => {
    if (isOpen) {
      loadTasks();
    }
  }, [isOpen]);

  const loadTasks = async () => {
    setLoading(true);
    try {
      const result = await trainingService.getTasks({ page: 1, size: 100 });
      setTasks(result.items);
    } catch (error) {
      console.error('Failed to load tasks:', error);
      setTasks([]);
    } finally {
      setLoading(false);
    }
  };

  const filteredTasks = useMemo(() => {
    return tasks.filter(task => {
      if (filter === 'running' && task.status !== 'running') return false;
      if (filter === 'completed' && task.status !== 'completed') return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return (
          task.name.toLowerCase().includes(q) ||
          (task.description || '').toLowerCase().includes(q) ||
          task.algorithm.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tasks, filter, searchQuery]);

  const runningTasks = tasks.filter(t => t.status === 'running');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="w-full max-w-2xl max-h-[80vh] bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col mx-4">
        {/* 头部 */}
        <div className="p-6 bg-gray-50 border-b border-gray-100">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl shadow-lg shadow-blue-200">
                <Monitor className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-gray-800">选择数据源</h2>
                <p className="text-sm text-gray-500">连接训练任务查看实时态势 或进入演示模式</p>
              </div>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-gray-200 rounded-lg transition-colors">
              <X className="w-5 h-5 text-gray-400" />
            </button>
          </div>

          {/* 演示模式按钮 */}
          <button
            onClick={() => { onDemoMode(); onClose(); }}
            className="w-full p-4 rounded-xl bg-gradient-to-r from-purple-50 to-indigo-50 border border-purple-200 hover:border-purple-300 flex items-center gap-4 group transition-all duration-300"
          >
            <div className="p-3 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-xl shadow-lg shadow-purple-200 group-hover:shadow-purple-300 transition-shadow">
              <Zap className="w-6 h-6 text-white" />
            </div>
            <div className="flex-1 text-left">
              <div className="text-base font-bold text-purple-700">演示模式</div>
              <div className="text-sm text-gray-500">使用模拟数据体验战场态势可视化功能</div>
            </div>
            <ChevronRight className="w-5 h-5 text-purple-400 group-hover:translate-x-1 transition-transform" />
          </button>
        </div>

        {/* 搜索和过滤 */}
        <div className="p-4 border-b border-gray-100 space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="搜索任务名称、算法..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 transition-all"
            />
          </div>
          <div className="flex items-center gap-2">
            {[
              { id: 'all' as const, label: '全部', count: tasks.length },
              { id: 'running' as const, label: '运行中', count: runningTasks.length },
              { id: 'completed' as const, label: '已完成', count: tasks.filter(t => t.status === 'completed').length },
            ].map(f => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all border ${
                  filter === f.id
                    ? 'bg-blue-50 text-blue-600 border-blue-200'
                    : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
                }`}
              >
                {f.label} ({f.count})
              </button>
            ))}
            <div className="flex-1" />
            <button
              onClick={loadTasks}
              className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
              title="刷新"
            >
              <RefreshCw className={`w-4 h-4 text-gray-400 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* 任务列表 */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2 scrollbar-thin scrollbar-thumb-gray-200 scrollbar-track-transparent">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16">
              <RefreshCw className="w-8 h-8 text-gray-300 animate-spin mb-3" />
              <span className="text-sm text-gray-400">加载训练任务中...</span>
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16">
              <Activity className="w-10 h-10 text-gray-300 mb-3" />
              <span className="text-sm text-gray-400">
                {searchQuery ? '没有匹配的任务' : '暂无训练任务'}
              </span>
              <span className="text-xs text-gray-300 mt-1">请先在训练管理页面创建任务</span>
            </div>
          ) : (
            filteredTasks.map(task => {
              const status = statusConfig[task.status] || statusConfig.pending;
              const isSelected = currentTaskId === task.id;
              return (
                <button
                  key={task.id}
                  onClick={() => { onSelectTask(task.id); onClose(); }}
                  className={`w-full p-4 rounded-xl border text-left transition-all duration-200 group ${
                    isSelected
                      ? 'bg-blue-50 border-blue-200 ring-2 ring-blue-100'
                      : 'bg-white border-gray-200 hover:bg-gray-50 hover:border-gray-300 hover:shadow-sm'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`p-2 rounded-lg ${isSelected ? 'bg-blue-100' : 'bg-gray-100'} transition-colors`}>
                      <Plane className={`w-5 h-5 ${isSelected ? 'text-blue-500' : 'text-gray-400'}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-semibold text-gray-800 text-sm truncate">{task.name}</span>
                        {isSelected && (
                          <span className="px-1.5 py-0.5 text-xs bg-blue-100 text-blue-600 rounded font-medium">当前</span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-gray-400">
                        <span className="flex items-center gap-1">
                          <Activity className="w-3 h-3" />
                          {task.algorithm}
                        </span>
                        <span className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full border ${status.color}`}>
                          <div className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
                          {status.label}
                        </span>
                        {task.created_at && (
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {new Date(task.created_at).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                      {task.description && (
                        <p className="text-xs text-gray-400 mt-1.5 truncate">{task.description}</p>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-gray-500 group-hover:translate-x-0.5 transition-all flex-shrink-0 mt-1" />
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
