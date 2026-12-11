import React, { useEffect, useRef, useState } from 'react';

interface StepScrubberProps {
  step: number;
  maxStep: number;
  isPlaying: boolean;
  onStepChange: (nextStep: number) => void;
  onTogglePlay: () => void;
  onReset: () => void;
}

export const StepScrubber: React.FC<StepScrubberProps> = ({
  step,
  maxStep,
  isPlaying,
  onStepChange,
  onTogglePlay,
  onReset
}) => {
  const [draftValue, setDraftValue] = useState(String(step));
  const [isEditing, setIsEditing] = useState(false);
  const [scrubDelta, setScrubDelta] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const dragRef = useRef<{
    active: boolean;
    dragging: boolean;
    startX: number;
    startStep: number;
    pointerId: number;
  } | null>(null);

  useEffect(() => {
    if (!isEditing) {
      setDraftValue(String(step));
    }
  }, [step, isEditing]);

  const clampStep = (value: number) => Math.max(0, Math.min(maxStep, Math.round(value)));

  // Global keyboard arrow shortcuts when user is not typing inside an input.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        onStepChange(clampStep(step + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onStepChange(clampStep(step - 1));
      } else if (e.key === ' ') {
        e.preventDefault();
        onTogglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLInputElement>) => {
    if (e.button !== 0 || isEditing) return;
    e.preventDefault();
    dragRef.current = {
      active: true,
      dragging: false,
      startX: e.clientX,
      startStep: step,
      pointerId: e.pointerId
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLInputElement>) => {
    const drag = dragRef.current;
    if (!drag || !drag.active) return;

    const dx = e.clientX - drag.startX;
    if (!drag.dragging && Math.abs(dx) > 4) {
      drag.dragging = true;
      e.currentTarget.setPointerCapture(drag.pointerId);
      e.currentTarget.blur();
    }
    if (!drag.dragging) return;

    // Distance-proportional step delta: 10px per step near center, accelerating smoothly on wider drags.
    const rawDelta = (dx / 11) * (1 + Math.abs(dx) / 160);
    const stepDelta = Math.round(rawDelta);
    const next = clampStep(drag.startStep + stepDelta);
    setScrubDelta(next - drag.startStep);
    onStepChange(next);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLInputElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.dragging) {
      e.preventDefault();
      if (e.currentTarget.hasPointerCapture(drag.pointerId)) {
        e.currentTarget.releasePointerCapture(drag.pointerId);
      }
    } else {
      // Short click without drag: focus input box for direct typing.
      setIsEditing(true);
      setDraftValue(String(step));
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
    dragRef.current = null;
    setScrubDelta(null);
  };

  const commitDraft = () => {
    setIsEditing(false);
    const parsed = Number(draftValue);
    if (!Number.isNaN(parsed) && Number.isFinite(parsed)) {
      onStepChange(clampStep(parsed));
    } else {
      setDraftValue(String(step));
    }
  };

  return (
    <div className="step-scrubber" role="region" aria-label="Control global pași simulare">
      <button
        type="button"
        className="scrubber-btn"
        onClick={onReset}
        disabled={step === 0}
        title="Resetează la pasul 0"
        aria-label="Pasul 0"
      >
        ⏮
      </button>

      <button
        type="button"
        className="scrubber-btn"
        onClick={() => onStepChange(clampStep(step - 1))}
        disabled={step <= 0}
        title="Pas înapoi (←)"
        aria-label="Pas înapoi"
      >
        ◀
      </button>

      <div className={`scrubber-input-wrap${scrubDelta !== null ? ' is-scrubbing' : ''}`}>
        <span className="scrubber-label">Pas</span>
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          className="scrubber-input"
          value={draftValue}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onChange={e => {
            const val = e.target.value;
            setDraftValue(val);
            const parsed = Number(val);
            if (val.trim() !== '' && !Number.isNaN(parsed)) {
              onStepChange(clampStep(parsed));
            }
          }}
          onFocus={() => setIsEditing(true)}
          onBlur={commitDraft}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              commitDraft();
              e.currentTarget.blur();
            } else if (e.key === 'Escape') {
              setIsEditing(false);
              setDraftValue(String(step));
              e.currentTarget.blur();
            }
          }}
          title="Click pentru a tasta pasul sau trage stânga/dreapta (drag) pentru a naviga prin pași"
          aria-label="Pas curent"
        />
        <span className="scrubber-total">/ {maxStep}</span>
        {scrubDelta !== null && (
          <span className="scrub-delta-pill">
            {scrubDelta >= 0 ? `+${scrubDelta}` : scrubDelta}
          </span>
        )}
      </div>

      <button
        type="button"
        className="scrubber-btn"
        onClick={() => onStepChange(clampStep(step + 1))}
        disabled={step >= maxStep}
        title="Pas înainte (→)"
        aria-label="Pas înainte"
      >
        ▶
      </button>

      <button
        type="button"
        className={`scrubber-btn scrubber-play${isPlaying ? ' is-playing' : ''}`}
        onClick={onTogglePlay}
        title={isPlaying ? 'Pauză (Space)' : 'Rulează automat (Space)'}
        aria-label={isPlaying ? 'Pauză' : 'Redă'}
      >
        {isPlaying ? '⏸' : '▶ Auto'}
      </button>
    </div>
  );
};
