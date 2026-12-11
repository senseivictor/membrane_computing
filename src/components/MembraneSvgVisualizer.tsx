import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GenCellVisualSnapshot,
  KnapsackConfig,
  ObjectCellVisualSnapshot,
  ProteinCompoundSnapshot,
  SimulationStepSnapshot
} from '../simulation/knapsackSimulation';

interface MembraneSvgVisualizerProps {
  snapshot: SimulationStepSnapshot;
  config: KnapsackConfig;
  selectedCellId: string | null;
  onSelectCell: (cellId: string | null) => void;
}

interface ViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

const DEFAULT_VIEWBOX: ViewBox = { x: -560, y: -480, w: 1120, h: 960 };

/** Deterministic hash in [0, 1) for stable Brownian offsets per step and ID. */
function hash01(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

function getPhaseColor(phase: GenCellVisualSnapshot['phase']): string {
  switch (phase) {
    case 'initial':
      return '#60a5fa';
    case 'dividing_diffusing':
    case 'dividing_bound':
      return '#38bdf8';
    case 'counting_saturation':
    case 'dissolving_objects':
      return '#facc15';
    case 'weight_filtering':
      return '#fb923c';
    case 'apoptosis':
    case 'acid_dissolving':
      return '#ef4444';
    case 'value_evaluating':
    case 'value_equilibrium':
      return '#34d399';
  }
}

function getComboAccentColor(chemicalResistance: number): string {
  if (chemicalResistance >= 5) return '#10b981';
  if (chemicalResistance >= 3) return '#22d3ee';
  if (chemicalResistance >= 1) return '#a78bfa';
  return '#64748b';
}

function describeObjectCell(
  parentCell: GenCellVisualSnapshot,
  objCell: ObjectCellVisualSnapshot
): { title: string; badge: string; description: string } {
  const status = objCell.divSelectBound
    ? 'Tokenul T_div_select s-a legat de receptorul div_select, declanșând diviziunea celulei părinte.'
    : objCell.divSelectHidden
      ? 'Receptorul div_select este ascuns (obiect deja decis într-o rundă anterioară) și emite semnalul T_DNA spre E_DNA.'
      : 'Receptorul div_select este liber și așteaptă tokenul T_div_select prin mișcare browniană.';
  return {
    title: `${objCell.id} (în ${parentCell.id})`,
    badge: `Obiect ${objCell.label}`,
    description: `${status} Conține ${objCell.weightCount} tokeni T_weight, ${objCell.valueIonCount} ioni acizi T_ion și un token T_DNA_${objCell.name}.`
  };
}

export const MembraneSvgVisualizer: React.FC<MembraneSvgVisualizerProps> = ({
  snapshot,
  config,
  selectedCellId,
  onSelectCell
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [viewBox, setViewBox] = useState<ViewBox>(DEFAULT_VIEWBOX);
  const viewBoxRef = useRef<ViewBox>(DEFAULT_VIEWBOX);
  const animFrameRef = useRef<number | null>(null);
  const panStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    startVb: ViewBox;
  } | null>(null);
  const [containerSize, setContainerSize] = useState({ width: 1000, height: 700 });

  useEffect(() => {
    viewBoxRef.current = viewBox;
  }, [viewBox]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(entries => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setContainerSize({ width, height });
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const animateViewBoxTo = useCallback((target: ViewBox, durationMs = 380) => {
    if (animFrameRef.current !== null) cancelAnimationFrame(animFrameRef.current);
    const start = { ...viewBoxRef.current };
    const t0 = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - t0) / durationMs);
      const ease = 1 - Math.pow(1 - progress, 3);
      const next: ViewBox = {
        x: start.x + (target.x - start.x) * ease,
        y: start.y + (target.y - start.y) * ease,
        w: start.w + (target.w - start.w) * ease,
        h: start.h + (target.h - start.h) * ease
      };
      viewBoxRef.current = next;
      setViewBox(next);
      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(tick);
      } else {
        animFrameRef.current = null;
      }
    };
    animFrameRef.current = requestAnimationFrame(tick);
  }, []);

  useEffect(() => {
    return () => {
      if (animFrameRef.current !== null) cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  const computeFramedViewBox = useCallback(
    (cx: number, cy: number, radius: number, topHeadroomFactor = 0.55): ViewBox => {
      const aspect = Math.max(0.4, containerSize.width / Math.max(1, containerSize.height));
      const h = radius * (2 + topHeadroomFactor + 0.35);
      const w = h * aspect;
      return {
        x: cx - w / 2,
        y: cy - radius * (1 + topHeadroomFactor),
        w,
        h
      };
    },
    [containerSize]
  );

  // Locate selected cell (skin, GEN cell, or nested object cell) in current snapshot.
  const selectedTarget = useMemo(() => {
    if (!selectedCellId) return null;
    if (selectedCellId === 'Cell_skin') {
      return {
        kind: 'skin' as const,
        id: 'Cell_skin',
        cx: 0,
        cy: 0,
        radius: snapshot.skinRadius,
        title: 'Cell_skin (Membrana exterioară)',
        badge: `Pas ${snapshot.step}`,
        description: snapshot.skinDescription
      };
    }

    for (const cell of snapshot.cells) {
      if (cell.id === selectedCellId) {
        return {
          kind: 'gen' as const,
          id: cell.id,
          cx: cell.x,
          cy: cell.y,
          radius: cell.radius,
          title: `${cell.id} · ${cell.dnaMask}`,
          badge: cell.phaseLabel,
          description: cell.description,
          cell
        };
      }
      const objIndex = cell.objectCells.findIndex(o => `${cell.id}::${o.id}` === selectedCellId);
      if (objIndex >= 0) {
        const objCell = cell.objectCells[objIndex];
        const pos = getObjectCellPosition(cell, objIndex, cell.objectCells.length);
        const info = describeObjectCell(cell, objCell);
        return {
          kind: 'object' as const,
          id: selectedCellId,
          cx: cell.x + pos.x,
          cy: cell.y + pos.y,
          radius: pos.r,
          title: info.title,
          badge: info.badge,
          description: info.description
        };
      }
    }
    return null;
  }, [selectedCellId, snapshot]);

  const zoomToCell = useCallback(
    (id: string | null) => {
      onSelectCell(id);
      if (!id || id === 'Cell_skin') {
        animateViewBoxTo(computeFramedViewBox(0, 0, snapshot.skinRadius, 0.35));
        return;
      }
      for (const cell of snapshot.cells) {
        if (cell.id === id) {
          animateViewBoxTo(computeFramedViewBox(cell.x, cell.y, cell.radius, 0.72));
          return;
        }
        const objIndex = cell.objectCells.findIndex(o => `${cell.id}::${o.id}` === id);
        if (objIndex >= 0) {
          const pos = getObjectCellPosition(cell, objIndex, cell.objectCells.length);
          animateViewBoxTo(computeFramedViewBox(cell.x + pos.x, cell.y + pos.y, pos.r, 0.9));
          return;
        }
      }
    },
    [animateViewBoxTo, computeFramedViewBox, onSelectCell, snapshot]
  );

  // Keyboard Escape resets zoom to Cell_skin.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedCellId) {
        zoomToCell(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedCellId, zoomToCell]);

  // Wheel zoom centered at cursor position.
  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ry = (e.clientY - rect.top) / Math.max(1, rect.height);
    const factor = e.deltaY > 0 ? 1.14 : 1 / 1.14;
    const vb = viewBoxRef.current;
    const newW = Math.max(24, Math.min(3500, vb.w * factor));
    const newH = Math.max(20, Math.min(3000, vb.h * factor));
    const next: ViewBox = {
      x: vb.x + (vb.w - newW) * rx,
      y: vb.y + (vb.h - newH) * ry,
      w: newW,
      h: newH
    };
    viewBoxRef.current = next;
    setViewBox(next);
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    panStateRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      startVb: { ...viewBoxRef.current }
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pan = panStateRef.current;
    if (!pan || !pan.active) return;
    const dxPx = e.clientX - pan.startX;
    const dyPx = e.clientY - pan.startY;
    if (Math.hypot(dxPx, dyPx) > 4) {
      pan.moved = true;
    }
    if (!pan.moved) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const scaleX = pan.startVb.w / Math.max(1, rect.width);
    const scaleY = pan.startVb.h / Math.max(1, rect.height);
    const next: ViewBox = {
      ...pan.startVb,
      x: pan.startVb.x - dxPx * scaleX,
      y: pan.startVb.y - dyPx * scaleY
    };
    viewBoxRef.current = next;
    setViewBox(next);
  };

  const handlePointerUp = () => {
    if (panStateRef.current) {
      panStateRef.current.active = false;
    }
  };

  // Project cell top coordinate to HTML overlay pixels so the 1-2 sentence text stays crisp at any zoom.
  const calloutPosition = useMemo(() => {
    if (!selectedTarget) return null;
    // Account for preserveAspectRatio="xMidYMid meet"
    const scale = Math.min(containerSize.width / viewBox.w, containerSize.height / viewBox.h);
    const renderedW = viewBox.w * scale;
    const renderedH = viewBox.h * scale;
    const offsetX = (containerSize.width - renderedW) / 2;
    const offsetY = (containerSize.height - renderedH) / 2;

    const screenX = offsetX + (selectedTarget.cx - viewBox.x) * scale;
    const screenTopY = offsetY + (selectedTarget.cy - selectedTarget.radius - viewBox.y) * scale;
    return {
      left: Math.max(185, Math.min(containerSize.width - 185, screenX)),
      top: Math.max(92, Math.min(containerSize.height - 60, screenTopY - 12))
    };
  }, [containerSize, selectedTarget, viewBox]);

  const zoomRatio = DEFAULT_VIEWBOX.h / viewBox.h;

  return (
    <div className="svg-stage" ref={containerRef}>
      <svg
        ref={svgRef}
        className="membrane-svg"
        viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`}
        preserveAspectRatio="xMidYMid meet"
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <defs>
          <radialGradient id="skinGradient" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#0f172a" stopOpacity="0.95" />
            <stop offset="80%" stopColor="#090d16" stopOpacity="0.98" />
            <stop offset="100%" stopColor="#1e293b" stopOpacity="0.85" />
          </radialGradient>
          <filter id="glowSoft" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Outer Cell_skin membrane */}
        <g
          className="cell-clickable"
          onClick={e => {
            if (panStateRef.current?.moved) return;
            e.stopPropagation();
            zoomToCell('Cell_skin');
          }}
        >
          <circle
            cx={0}
            cy={0}
            r={snapshot.skinRadius}
            fill="url(#skinGradient)"
            stroke={selectedCellId === 'Cell_skin' ? '#93c5fd' : '#334155'}
            strokeWidth={selectedCellId === 'Cell_skin' ? 4 : 3}
          />
          <circle
            cx={0}
            cy={0}
            r={snapshot.skinRadius - 8}
            fill="none"
            stroke="#1e293b"
            strokeWidth={1.5}
            strokeDasharray="6 6"
          />
          <text
            x={0}
            y={-snapshot.skinRadius + 24}
            textAnchor="middle"
            fill="#94a3b8"
            fontSize={15}
            fontFamily="Consolas, monospace"
            fontWeight={600}
          >
            {snapshot.skinAcidity > 0
              ? `Cell_skin · Aciditate: ${snapshot.skinAcidity.toFixed(2)}`
              : 'Cell_skin'}
          </text>
        </g>

        {/* Protein compounds PC_val_DNA floating & competing in Cell_skin */}
        <g>
          {snapshot.compounds.map(compound => (
            <CompoundNode key={compound.id} compound={compound} zoomRatio={zoomRatio} />
          ))}
        </g>

        {/* Living GEN cells inside Cell_skin */}
        <g>
          {snapshot.cells.map(cell => (
            <GenCellNode
              key={cell.id}
              cell={cell}
              step={snapshot.step}
              config={config}
              zoomRatio={zoomRatio}
              isSelected={selectedCellId === cell.id}
              selectedObjectId={selectedCellId?.startsWith(`${cell.id}::`) ? selectedCellId.split('::')[1] : null}
              onSelectGen={() => {
                if (panStateRef.current?.moved) return;
                zoomToCell(cell.id);
              }}
              onSelectObject={objId => {
                if (panStateRef.current?.moved) return;
                zoomToCell(`${cell.id}::${objId}`);
              }}
            />
          ))}
        </g>
      </svg>

      {/* Top-right Zoom & Navigation controls */}
      <div className="svg-toolbar">
        <button
          className="toolbar-btn"
          onClick={() => zoomToCell(null)}
          title="Resetează zoom pe Cell_skin (Esc)"
        >
          Reset zoom (skin)
        </button>
        <span className="zoom-badge">{zoomRatio.toFixed(1)}×</span>
      </div>

      {/* 1-2 sentence status callout anchored directly ABOVE the zoomed/selected cell */}
      {selectedTarget && calloutPosition && (
        <div
          className="cell-callout"
          style={{
            left: `${calloutPosition.left}px`,
            top: `${calloutPosition.top}px`
          }}
        >
          <div className="cell-callout-header">
            <span className="cell-callout-title">{selectedTarget.title}</span>
            <span className="cell-callout-badge">{selectedTarget.badge}</span>
            <button
              className="cell-callout-close"
              onClick={() => zoomToCell(null)}
              title="Înapoi la Cell_skin"
            >
              ×
            </button>
          </div>
          <p className="cell-callout-text">{selectedTarget.description}</p>
        </div>
      )}

      {/* Missing/divided/destroyed cell notice if user scrubbed past a cell's lifetime */}
      {selectedCellId && !selectedTarget && (
        <div className="cell-missing-banner">
          <span>
            Celula <strong>{selectedCellId.split('::')[0]}</strong> nu există la pasul {snapshot.step} (s-a divizat sau a intrat în apoptoză).
          </span>
          <button className="toolbar-btn" onClick={() => zoomToCell(null)}>
            Vezi Cell_skin
          </button>
        </div>
      )}
    </div>
  );
};

function getObjectCellPosition(cell: GenCellVisualSnapshot, index: number, total: number) {
  const orbit = total === 1 ? 0 : cell.radius * 0.36;
  const r = total === 1 ? cell.radius * 0.34 : cell.radius * 0.25;
  const angle = -Math.PI / 2 + (index * Math.PI * 2) / Math.max(1, total);
  return {
    x: Math.cos(angle) * orbit,
    y: Math.sin(angle) * orbit - cell.radius * 0.05,
    r
  };
}

const CompoundNode: React.FC<{ compound: ProteinCompoundSnapshot; zoomRatio: number }> = ({
  compound,
  zoomRatio
}) => {
  const isDestabilized = compound.status === 'destabilized';
  const color = getComboAccentColor(compound.chemicalResistance);
  const r = 13 + Math.min(6, compound.chemicalResistance * 0.7);

  return (
    <g
      transform={`translate(${compound.x}, ${compound.y})`}
      opacity={isDestabilized ? 0.45 : 0.95}
    >
      <circle
        r={r}
        fill={isDestabilized ? '#7f1d1d' : color}
        fillOpacity={isDestabilized ? 0.35 : 0.24}
        stroke={isDestabilized ? '#ef4444' : color}
        strokeWidth={isDestabilized ? 2 : 1.8}
        strokeDasharray={isDestabilized ? '3 3' : undefined}
      />
      {/* Inner core protein dot */}
      <circle r={r * 0.42} fill={isDestabilized ? '#ef4444' : color} />
      {zoomRatio >= 0.8 && (
        <text
          y={r + 10}
          textAnchor="middle"
          fill={isDestabilized ? '#fca5a5' : '#e2e8f0'}
          fontSize={Math.max(6.5, 9 / Math.min(2.2, Math.sqrt(zoomRatio)))}
          fontFamily="Consolas, monospace"
        >
          PC_val[{compound.dnaMask}] Rez={compound.chemicalResistance}
        </text>
      )}
      {isDestabilized && (
        <path
          d={`M ${-r * 0.6} ${-r * 0.6} L ${r * 0.6} ${r * 0.6} M ${r * 0.6} ${-r * 0.6} L ${-r * 0.6} ${r * 0.6}`}
          stroke="#fca5a5"
          strokeWidth={1.4}
        />
      )}
      <title>
        {`${compound.id} (${compound.comboLabel}) | V=${compound.value}, W=${compound.weight}, Aciditate=${compound.acidity}, Rezistență=${compound.chemicalResistance} | ${isDestabilized ? 'Se dizolvă (mediu prea acid)' : 'Activ'}`}
      </title>
    </g>
  );
};

const GenCellNode: React.FC<{
  cell: GenCellVisualSnapshot;
  step: number;
  config: KnapsackConfig;
  zoomRatio: number;
  isSelected: boolean;
  selectedObjectId: string | null;
  onSelectGen: () => void;
  onSelectObject: (objId: string) => void;
}> = ({ cell, step, zoomRatio, isSelected, selectedObjectId, onSelectGen, onSelectObject }) => {
  const phaseColor = getPhaseColor(cell.phase);
  const r = cell.radius;
  const enzymeR = Math.max(6.5, r * 0.135);
  const tokenR = Math.max(2.1, r * 0.036);

  // Acidity cytoplasm tint for cells in value evaluation.
  const acidityAlpha =
    cell.phase === 'value_evaluating' || cell.phase === 'value_equilibrium'
      ? Math.min(0.32, 0.08 + cell.totalValue * 0.032)
      : 0.06;
  const fillTint =
    cell.phase === 'apoptosis' || cell.phase === 'acid_dissolving'
      ? 'rgba(239, 68, 68, 0.22)'
      : cell.phase === 'value_evaluating' || cell.phase === 'value_equilibrium'
        ? `rgba(244, 63, 94, ${acidityAlpha})`
        : 'rgba(15, 23, 42, 0.78)';

  // Place enzymes in clean bottom/perimeter slots inside GEN cell.
  const enzymeDivCount = cell.enzymes.find(e => e.id === 'E_div_count');
  const enzymeWeight = cell.enzymes.find(e => e.id === 'E_weight_count');
  const enzymeValFactory = cell.enzymes.find(e => e.id === 'E_val_factory');

  const enzymeSlots = {
    E_div_count: { x: -r * 0.52, y: r * 0.44 },
    E_weight_count: { x: 0, y: r * 0.58 },
    E_val_factory: { x: r * 0.52, y: r * 0.42 }
  };

  // Object cell positions
  const objectPositions = cell.objectCells.map((_, i) => getObjectCellPosition(cell, i, cell.objectCells.length));

  // Unbound / drifting tokens inside GEN (bound T_div_count, T_weight, T_DNA sit on their enzyme receptors;
  // bound T_div_select sits on its bound object cell receptor!).
  const freeDriftingTokens = cell.freeTokens.filter(t => !t.boundTo);
  const boundDivSelect = cell.freeTokens.find(t => t.kind === 'div_select' && t.boundTo);

  return (
    <g
      transform={`translate(${cell.x}, ${cell.y})`}
      className="cell-clickable"
      onClick={e => {
        e.stopPropagation();
        onSelectGen();
      }}
    >
      {/* GEN cell membrane circle */}
      <circle
        r={r}
        fill={fillTint}
        stroke={isSelected ? '#ffffff' : phaseColor}
        strokeWidth={isSelected ? 3.2 : 2.1}
        strokeDasharray={cell.phase === 'apoptosis' || cell.phase === 'acid_dissolving' ? '5 3' : undefined}
      />

      {/* Acidity sensor on GEN cell membrane (appears at value evaluation step) */}
      {cell.hasAciditySensor && (
        <g transform={`translate(${r * 0.74}, ${-r * 0.67})`}>
          <circle
            r={Math.max(4.5, r * 0.095)}
            fill={cell.phase === 'acid_dissolving' ? '#ef4444' : '#14b8a6'}
            stroke="#f8fafc"
            strokeWidth={1.2}
          />
          {(zoomRatio >= 1.0 || r > 80) && (
            <text
              x={Math.max(6, r * 0.13)}
              y={3}
              fill={cell.phase === 'acid_dissolving' ? '#fca5a5' : '#5eead4'}
              fontSize={Math.max(4.5, Math.min(9.5, r * 0.11))}
              fontFamily="Consolas, monospace"
              fontWeight={700}
            >
              S:{cell.chemicalResistance}
            </text>
          )}
          <title>{`Senzor aciditate (Rezistență chimică: ${cell.chemicalResistance})`}</title>
        </g>
      )}

      {/* Cell ID & phase label inside top rim */}
      <text
        y={-r + Math.max(10, r * 0.14)}
        textAnchor="middle"
        fill={phaseColor}
        fontSize={Math.max(5.5, Math.min(13, r * 0.115))}
        fontFamily="Consolas, monospace"
        fontWeight={700}
      >
        {cell.id.replace('Cell_', '')} [{cell.dnaMask}]
      </text>

      {/* Nested Object Cells (before T_eval dissolution) */}
      {cell.objectCells.map((objCell, idx) => {
        const pos = objectPositions[idx];
        const isObjSelected = selectedObjectId === objCell.id;
        return (
          <g
            key={objCell.id}
            transform={`translate(${pos.x}, ${pos.y})`}
            className="cell-clickable"
            onClick={e => {
              e.stopPropagation();
              onSelectObject(objCell.id);
            }}
          >
            <circle
              r={pos.r}
              fill="rgba(30, 41, 59, 0.82)"
              stroke={isObjSelected ? '#ffffff' : objCell.divSelectBound ? '#38bdf8' : '#64748b'}
              strokeWidth={isObjSelected ? 2.2 : 1.3}
            />
            {/* div_select receptor on top-left rim (hidden once decided!) */}
            {!objCell.divSelectHidden && (
              <circle
                cx={-pos.r * 0.72}
                cy={-pos.r * 0.72}
                r={Math.max(2.2, pos.r * 0.14)}
                fill={objCell.divSelectBound ? '#38bdf8' : '#0f172a'}
                stroke="#38bdf8"
                strokeWidth={1.1}
              />
            )}
            {/* eval receptor on top-right rim */}
            <circle
              cx={pos.r * 0.72}
              cy={-pos.r * 0.72}
              r={Math.max(2.0, pos.r * 0.13)}
              fill={objCell.evalBound ? '#facc15' : '#0f172a'}
              stroke="#facc15"
              strokeWidth={1.1}
            />
            <text
              y={-pos.r + Math.max(6, pos.r * 0.34)}
              textAnchor="middle"
              fill="#cbd5e1"
              fontSize={Math.max(4, Math.min(10, pos.r * 0.3))}
              fontFamily="Consolas, monospace"
              fontWeight={600}
            >
              {objCell.label}
            </text>

            {/* Inner small tokens inside object cell: T_weight (orange), T_ion (rose), T_DNA (violet) */}
            {Array.from({ length: objCell.weightCount }).map((_, wi) => {
              const a = (wi / Math.max(1, objCell.weightCount)) * Math.PI * 1.2 + Math.PI * 0.9;
              const dist = pos.r * 0.42;
              return (
                <circle
                  key={`w-${wi}`}
                  cx={Math.cos(a) * dist}
                  cy={Math.sin(a) * dist + pos.r * 0.08}
                  r={Math.max(1.4, pos.r * 0.11)}
                  fill="#fb923c"
                />
              );
            })}
            {Array.from({ length: objCell.valueIonCount }).map((_, vi) => {
              const a = (vi / Math.max(1, objCell.valueIonCount)) * Math.PI * 1.1 - Math.PI * 0.25;
              const dist = pos.r * 0.42;
              return (
                <circle
                  key={`v-${vi}`}
                  cx={Math.cos(a) * dist}
                  cy={Math.sin(a) * dist + pos.r * 0.1}
                  r={Math.max(1.4, pos.r * 0.11)}
                  fill="#f43f5e"
                />
              );
            })}
            {objCell.hasDnaToken && (
              <circle
                cx={0}
                cy={pos.r * 0.48}
                r={Math.max(1.6, pos.r * 0.12)}
                fill="#a78bfa"
              />
            )}
          </g>
        );
      })}

      {/* Docked T_div_select on bound object cell receptor */}
      {boundDivSelect && (() => {
        const targetIdx = cell.objectCells.findIndex(o => o.id === boundDivSelect.boundTo);
        if (targetIdx < 0) return null;
        const pos = objectPositions[targetIdx];
        return (
          <g transform={`translate(${pos.x - pos.r * 0.82}, ${pos.y - pos.r * 0.82})`}>
            <circle r={tokenR * 1.35} fill="#38bdf8" stroke="#e0f2fe" strokeWidth={0.9} />
          </g>
        );
      })()}

      {/* Enzymes (Larger colored circles with receptor dots) */}
      {enzymeDivCount && (
        <EnzymeNode
          cx={enzymeSlots.E_div_count.x}
          cy={enzymeSlots.E_div_count.y}
          r={enzymeR}
          color="#06b6d4"
          boundColor="#34d399"
          label="E_div"
          boundCount={enzymeDivCount.boundCount}
          capacity={enzymeDivCount.capacity}
          showLabel={zoomRatio >= 1.1 || r > 100}
        />
      )}

      {enzymeWeight && (
        <EnzymeNode
          cx={enzymeSlots.E_weight_count.x}
          cy={enzymeSlots.E_weight_count.y}
          r={enzymeR}
          color={enzymeWeight.boundCount >= enzymeWeight.capacity ? '#ef4444' : '#f59e0b'}
          boundColor={enzymeWeight.boundCount >= enzymeWeight.capacity ? '#fca5a5' : '#fb923c'}
          label="E_w"
          boundCount={enzymeWeight.boundCount}
          capacity={enzymeWeight.capacity}
          showLabel={zoomRatio >= 1.1 || r > 100}
        />
      )}

      {enzymeValFactory && (
        <EnzymeNode
          cx={enzymeSlots.E_val_factory.x}
          cy={enzymeSlots.E_val_factory.y}
          r={enzymeR * 0.95}
          color="#ec4899"
          boundColor="#fbcfe8"
          label="E_val"
          boundCount={cell.phase === 'value_evaluating' || cell.phase === 'value_equilibrium' ? 1 : 0}
          capacity={1}
          showLabel={zoomRatio >= 1.1 || r > 100}
        />
      )}

      {/* Free / Brownian drifting tokens inside GEN (smaller circles!) */}
      {freeDriftingTokens.map((tok, idx) => {
        const seedA = hash01(`${cell.id}-${tok.id}-${step}-a`);
        const seedR = hash01(`${cell.id}-${tok.id}-${step}-r`);
        const angle = seedA * Math.PI * 2;
        const dist = (0.12 + seedR * 0.56) * r;
        const tx = Math.cos(angle) * dist;
        const ty = Math.sin(angle) * dist - r * 0.08;
        const color =
          tok.kind === 'div_select' ? '#38bdf8' :
          tok.kind === 'div_count' ? '#34d399' :
          tok.kind === 'eval' ? '#facc15' :
          tok.kind === 'weight' ? '#fb923c' :
          tok.kind === 'ion' ? '#f43f5e' :
          '#a78bfa';
        const showHook = tok.kind === 'div_select';
        return (
          <g key={`${tok.id}-${idx}`} transform={`translate(${tx}, ${ty})`}>
            <circle
              r={showHook ? tokenR * 1.25 : tokenR}
              fill={color}
              stroke="#0f172a"
              strokeWidth={0.6}
            />
            {showHook && (
              <path
                d={`M ${tokenR * 1.1} 0 A ${tokenR * 0.9} ${tokenR * 0.9} 0 1 1 ${tokenR * 0.2} ${-tokenR * 1.4}`}
                fill="none"
                stroke="#bae6fd"
                strokeWidth={Math.max(0.8, tokenR * 0.35)}
              />
            )}
            <title>{tok.id}</title>
          </g>
        );
      })}
    </g>
  );
};

const EnzymeNode: React.FC<{
  cx: number;
  cy: number;
  r: number;
  color: string;
  boundColor: string;
  label: string;
  boundCount: number;
  capacity: number;
  showLabel: boolean;
}> = ({ cx, cy, r, color, boundColor, label, boundCount, capacity, showLabel }) => {
  return (
    <g transform={`translate(${cx}, ${cy})`}>
      <circle
        r={r}
        fill={color}
        fillOpacity={0.22}
        stroke={color}
        strokeWidth={1.6}
      />
      {/* Receptor slots around the enzyme perimeter */}
      {Array.from({ length: capacity }).map((_, idx) => {
        const angle = -Math.PI / 2 + (idx * Math.PI * 2) / Math.max(1, capacity);
        const rx = Math.cos(angle) * r * 0.72;
        const ry = Math.sin(angle) * r * 0.72;
        const isBound = idx < boundCount;
        return (
          <circle
            key={idx}
            cx={rx}
            cy={ry}
            r={Math.max(1.3, r * 0.19)}
            fill={isBound ? boundColor : '#0f172a'}
            stroke={isBound ? '#ffffff' : color}
            strokeWidth={0.7}
          />
        );
      })}
      {showLabel && (
        <text
          y={r + Math.max(5.5, r * 0.55)}
          textAnchor="middle"
          fill="#cbd5e1"
          fontSize={Math.max(4, Math.min(9.5, r * 0.55))}
          fontFamily="Consolas, monospace"
        >
          {label} ({boundCount}/{capacity})
        </text>
      )}
    </g>
  );
};
