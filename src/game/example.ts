import { gameHTML } from './export'
import { demo } from './rules'
export default gameHTML(demo)

import { islandHTML } from './isleExport'
import { defaults } from '../island'
export const isle = islandHTML(
  { ...demo, title: 'LUMEN ISLE', hp: 5, speed: 1000 },
  { ...defaults, hour: 16.8 },
)
