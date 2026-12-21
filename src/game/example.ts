import { gameHTML } from './export'
import { demo } from './rules'
export default gameHTML(demo)

import { islandHTML } from './isleExport'
import { defaults } from '../island'
export const isle = islandHTML(
  { ...demo, title: 'LUMEN ISLE', hp: 5, speed: 1000 },
  { ...defaults, hour: 16.8 },
)
import { village, villageActors } from './adventure'
export const town = islandHTML(
  {
    ...demo,
    title: '星灯りの村',
    brief:
      '左のミナに星の実を届け、右のルカの店で灯火を買おう。村に明かりを戻したら、金色の結晶を3個集めて帰還。',
    seconds: 150,
  },
  { ...defaults, places: village, actors: villageActors },
)
