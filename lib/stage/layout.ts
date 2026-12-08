export type PresenterShape = 'circle' | 'rect' | 'hidden';
export type Corner = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

export interface PresenterLayout {
  shape: PresenterShape;
  corner: Corner;
  /** Presenter width as a percentage of the stage width. */
  sizePct: number;
  /** 0.2 (faint) to 1 (solid). The orb is see-through by default so it never hides the slide. */
  opacity: number;
}

export const DEFAULT_LAYOUT: PresenterLayout = { shape: 'circle', corner: 'bottom-right', sizePct: 15, opacity: 0.55 };

const MIN_SIZE = 10;
const MAX_SIZE = 40;
const MIN_OPACITY = 0.2;

export function clampLayout(l: PresenterLayout): PresenterLayout {
  const size = Number.isFinite(l.sizePct) ? Math.min(MAX_SIZE, Math.max(MIN_SIZE, l.sizePct)) : DEFAULT_LAYOUT.sizePct;
  const opacity = Number.isFinite(l.opacity) ? Math.min(1, Math.max(MIN_OPACITY, l.opacity)) : DEFAULT_LAYOUT.opacity;
  return { ...l, sizePct: size, opacity };
}

/**
 * Inline style for the presenter box, positioned inside a relatively positioned stage.
 * Percent insets keep the layout identical at any stage size, so a recording looks like the preview.
 */
export function presenterStyle(layout: PresenterLayout): Record<string, string | number> {
  const l = clampLayout(layout);
  if (l.shape === 'hidden') return { display: 'none' };
  const [vertical, horizontal] = l.corner.split('-') as ['top' | 'bottom', 'left' | 'right'];
  return {
    position: 'absolute',
    [vertical]: '4%',
    [horizontal]: '2.5%',
    width: `${l.sizePct}%`,
    aspectRatio: l.shape === 'circle' ? '1 / 1' : '16 / 9',
    borderRadius: l.shape === 'circle' ? '50%' : '12px',
    overflow: 'hidden',
    opacity: l.opacity,
  };
}
