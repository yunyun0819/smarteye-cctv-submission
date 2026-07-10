import { create } from 'zustand'

const KEY = 'smarteye_monitor'

const load = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} }
}
const persist = (data) => {
  try { localStorage.setItem(KEY, JSON.stringify(data)) } catch {}
}

const useMonitorStore = create((set, get) => {
  const { monitorOrder = [] } = load()
  return {
    monitorOrder, // [camId, ...] — 표시 순서 (camera_configs.cc_order)

    setMonitorOrder: (order) => {
      persist({ monitorOrder: order })
      set({ monitorOrder: order })
    },

    toggleCamera: (id) => {
      const order = get().monitorOrder
      const next = order.includes(id) ? order.filter(x => x !== id) : [...order, id]
      persist({ monitorOrder: next })
      set({ monitorOrder: next })
    },

    resetConfig: () => {
      persist({})
      set({ monitorOrder: [] })
    },
  }
})

export default useMonitorStore
