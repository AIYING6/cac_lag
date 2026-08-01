/**
 * 服务层统一导出
 */

export { authService } from './authService'
export { trainingService } from './trainingService'
export { scenarioService } from './scenarioService'
export { tacticsService } from './tacticsService'
export { clusterControlService } from './clusterControlService'

// 导入服务用于默认导出
import { authService } from './authService'
import { trainingService } from './trainingService'
import { scenarioService } from './scenarioService'
import { tacticsService } from './tacticsService'
import { clusterControlService } from './clusterControlService'

// 导出所有服务
export default {
  auth: authService,
  training: trainingService,
  scenario: scenarioService,
  tactics: tacticsService,
  cluster: clusterControlService,
}
