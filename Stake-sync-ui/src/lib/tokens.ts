import { isDark } from './theme'

// Mirrors @theme in index.css; GSAP needs literal values to interpolate colors.
const light = { tile: '#e3e7ee', cobalt: '#2b54f5', gold: '#e8a400', miss: '#e0464b', line: '#dce0e8' }
const dark = { tile: '#262a35', cobalt: '#3d63f7', gold: '#f0ad12', miss: '#ec5a5a', line: '#2d3240' }

/** Read at animation time, so tweens use the theme on screen. */
export const color = {
  get tile() {
    return (isDark() ? dark : light).tile
  },
  get cobalt() {
    return (isDark() ? dark : light).cobalt
  },
  get gold() {
    return (isDark() ? dark : light).gold
  },
  get miss() {
    return (isDark() ? dark : light).miss
  },
  get line() {
    return (isDark() ? dark : light).line
  },
}
