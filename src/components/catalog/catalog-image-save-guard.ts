import type { DragEvent, MouseEvent } from "react";

/**
 * Save/drag guard for published catalog imagery on PUBLIC surfaces.
 *
 * Spread these props on an <img> that shows a catalog model (or another
 * photo of a studio piece) to a visitor: the browser's "save image as"
 * context menu does not open over the image and the image cannot be
 * dragged out of the page. Viewing is untouched — clicks, zoom/expand
 * and gallery navigation keep working.
 *
 * This only removes the casual save/drag gesture. It is NOT access
 * control: the file stays reachable by its URL, through DevTools and by
 * screenshot. Admin and other signed-in work surfaces must not use it —
 * the owner legitimately saves images there.
 */
export const catalogImageSaveGuardProps = {
  draggable: false,
  onContextMenu: (event: MouseEvent<HTMLImageElement>) => {
    event.preventDefault();
  },
  onDragStart: (event: DragEvent<HTMLImageElement>) => {
    event.preventDefault();
  },
} as const;

/**
 * WebKit also gates image dragging on CSS, independently of the
 * `draggable` attribute, so guarded images carry this utility class
 * alongside the props above.
 */
export const catalogImageSaveGuardClassName = "[-webkit-user-drag:none]";
