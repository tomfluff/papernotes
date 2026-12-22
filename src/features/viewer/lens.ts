import { create } from 'zustand';
import { announce } from '@/app/store';
import { settingsNow, useSettings } from '@/app/settings';

/** Lens state that is not a setting: whether it is on, and where the pointer was last. */
export const useLens = create<{ on: boolean; pointer: { clientX: number; clientY: number } | null }>()(() => ({ on: false, pointer: null }));

export const lens = {
  /** Set by the viewer: redraws the lens at the last pointer position. */
  redraw: () => {},
  toggle(force?: boolean) {
    const on = force ?? !useLens.getState().on;
    useLens.setState({ on });
    announce(on ? `Lens on, ${settingsNow().lensZoom} times. Move the pointer over the page.` : 'Lens off.');
  },
  zoomBy(delta: number) {
    useSettings.getState().set({ lensZoom: Math.min(8, Math.max(1.5, settingsNow().lensZoom + delta)) });
  },
};
