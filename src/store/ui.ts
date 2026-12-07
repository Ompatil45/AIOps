import { create } from 'zustand'

type Toast = { id: number; message: string; tone: 'ok' | 'critical' | 'info' }
type Ui = {
  plant: string; line: string; theme: 'light' | 'dark'; toasts: Toast[];
  setPlant: (plant: string) => void; setLine: (line: string) => void; setTheme: (theme: Ui['theme']) => void;
  notify: (message: string, tone?: Toast['tone']) => void; dismiss: (id: number) => void;
}
let sequence = 0
export const useUi = create<Ui>((set) => ({
  plant: '', line: '', theme: 'light', toasts: [],
  setPlant: (plant) => set({ plant, line: '' }),
  setLine: (line) => set({ line }),
  setTheme: (theme) => { document.documentElement.dataset.theme = theme; localStorage.setItem('aiops:theme', theme); set({ theme }) },
  notify: (message, tone = 'ok') => {
    const id = ++sequence
    set(({ toasts }) => ({ toasts: [...toasts.slice(-3), { id, message, tone }] }))
    setTimeout(() => set(({ toasts }) => ({ toasts: toasts.filter((item) => item.id !== id) })), 6000)
  },
  dismiss: (id) => set(({ toasts }) => ({ toasts: toasts.filter((item) => item.id !== id) })),
}))

