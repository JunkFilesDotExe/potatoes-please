import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attachBoardPointerAdapter, type BoardPointerCallbacks } from './boardPointerAdapter';

type Listener = (event: unknown) => void;

class FakeTarget {
  private readonly listeners = new Map<string, Set<Listener>>();
  addEventListener(type: string, listener: Listener): void {
    const set = this.listeners.get(type) ?? new Set<Listener>();
    set.add(listener);
    this.listeners.set(type, set);
  }
  removeEventListener(type: string, listener: Listener): void {
    this.listeners.get(type)?.delete(listener);
  }
  dispatch(type: string, event: unknown): void {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }
}

class FakeCanvas extends FakeTarget {
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 400, height: 400 };
  }
  setPointerCapture(): void {}
  releasePointerCapture(): void {}
  hasPointerCapture(): boolean {
    return false;
  }
}

function pointer(x: number, y: number, timeStamp = 0) {
  return { pointerId: 1, pointerType: 'touch', clientX: x, clientY: y, timeStamp, buttons: 1 };
}

function createCallbacks(overrides: Partial<BoardPointerCallbacks> = {}) {
  const calls = {
    strokes: 0,
    carryStart: [] as [number, number][],
    carryEnd: [] as [number | null, number | null][],
  };
  const callbacks: BoardPointerCallbacks = {
    isInputBlocked: () => false,
    canCarry: () => true,
    onStrokeSegment: () => {
      calls.strokes += 1;
    },
    onCarryStart: (x, y) => {
      calls.carryStart.push([x, y]);
    },
    onCarryMove: () => {},
    onCarryEnd: (x, y) => {
      calls.carryEnd.push([x, y]);
    },
    onCursorMove: () => {},
    ...overrides,
  };
  return { calls, callbacks };
}

describe('attachBoardPointerAdapter', () => {
  let fakeWindow: FakeTarget;
  let canvas: FakeCanvas;

  beforeEach(() => {
    vi.useFakeTimers();
    fakeWindow = new FakeTarget();
    vi.stubGlobal('window', Object.assign(fakeWindow, { setTimeout, clearTimeout }));
    canvas = new FakeCanvas();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('scrapes once on a quick tap', () => {
    const { calls, callbacks } = createCallbacks();
    attachBoardPointerAdapter(canvas as unknown as HTMLCanvasElement, callbacks);
    canvas.dispatch('pointerdown', pointer(200, 200));
    fakeWindow.dispatch('pointerup', pointer(200, 200));
    expect(calls.strokes).toBe(1);
    expect(calls.carryStart).toHaveLength(0);
  });

  it('peels from the press point once the press moves', () => {
    const { calls, callbacks } = createCallbacks();
    attachBoardPointerAdapter(canvas as unknown as HTMLCanvasElement, callbacks);
    canvas.dispatch('pointerdown', pointer(200, 200, 0));
    canvas.dispatch('pointermove', pointer(230, 200, 16));
    vi.advanceTimersByTime(1000);
    fakeWindow.dispatch('pointerup', pointer(230, 200, 20));
    // The press point, then the segment to the new point; moving cancels the pick-up.
    expect(calls.strokes).toBe(2);
    expect(calls.carryStart).toHaveLength(0);
  });

  it('picks the tuber up when a press holds still, and drops it where released', () => {
    const { calls, callbacks } = createCallbacks();
    attachBoardPointerAdapter(canvas as unknown as HTMLCanvasElement, callbacks);
    canvas.dispatch('pointerdown', pointer(200, 200));
    vi.advanceTimersByTime(500);
    expect(calls.carryStart).toEqual([[200, 200]]);
    canvas.dispatch('pointermove', pointer(120, 520));
    fakeWindow.dispatch('pointerup', pointer(110, 530));
    expect(calls.carryEnd).toEqual([[110, 530]]);
    expect(calls.strokes).toBe(0);
  });

  it('cancels a carry when the pointer is cancelled', () => {
    const { calls, callbacks } = createCallbacks();
    attachBoardPointerAdapter(canvas as unknown as HTMLCanvasElement, callbacks);
    canvas.dispatch('pointerdown', pointer(200, 200));
    vi.advanceTimersByTime(500);
    fakeWindow.dispatch('pointercancel', pointer(200, 200));
    expect(calls.carryEnd).toEqual([[null, null]]);
  });

  it('never picks up when carrying is not allowed', () => {
    const { calls, callbacks } = createCallbacks({ canCarry: () => false });
    attachBoardPointerAdapter(canvas as unknown as HTMLCanvasElement, callbacks);
    canvas.dispatch('pointerdown', pointer(200, 200));
    vi.advanceTimersByTime(800);
    fakeWindow.dispatch('pointerup', pointer(200, 200));
    expect(calls.carryStart).toHaveLength(0);
    expect(calls.strokes).toBe(1);
  });
});
