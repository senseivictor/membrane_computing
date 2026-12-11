import React, { useMemo } from 'react';
import { SimulationStepSnapshot } from '../simulation/knapsackSimulation';

interface AcidityChartModalProps {
  steps: SimulationStepSnapshot[];
  currentStep: number;
  onSelectStep: (step: number) => void;
  onClose: () => void;
}

interface AdmissibleCellSeries {
  id: string;
  dnaMask: string;
  resistance: number;
  stoppedSteps: number[];
  dissolvedStep: number | null;
}

const LINE_COLORS = ['#38bdf8', '#a78bfa', '#facc15', '#fb923c', '#f472b6', '#34d399', '#94a3b8'];

export const AcidityChartModal: React.FC<AcidityChartModalProps> = ({
  steps,
  currentStep,
  onSelectStep,
  onClose
}) => {
  const { maxStep, maxY, admissibleCells, acidityPath } = useMemo(() => {
    const cellMap = new Map<string, AdmissibleCellSeries>();

    for (const snap of steps) {
      for (const cell of snap.cells) {
        if (!cell.hasAciditySensor && cell.phase !== 'acid_dissolving') continue;
        let entry = cellMap.get(cell.id);
        if (!entry) {
          entry = {
            id: cell.id,
            dnaMask: cell.dnaMask,
            resistance: cell.chemicalResistance,
            stoppedSteps: [],
            dissolvedStep: null
          };
          cellMap.set(cell.id, entry);
        }
        if (cell.phase === 'value_equilibrium') {
          if (entry.stoppedSteps.length === 0 || entry.stoppedSteps[entry.stoppedSteps.length - 1] !== snap.step - 1) {
            entry.stoppedSteps.push(snap.step);
          }
        }
        if (cell.phase === 'acid_dissolving' && entry.dissolvedStep === null) {
          entry.dissolvedStep = snap.step;
        }
      }
    }

    const cells = Array.from(cellMap.values()).sort((a, b) => b.resistance - a.resistance);
    const highestR = Math.max(
      1,
      ...cells.map(c => c.resistance),
      ...steps.map(s => s.skinAcidity)
    );
    const totalSteps = Math.max(1, steps.length - 1);

    return {
      maxStep: totalSteps,
      maxY: Math.ceil(highestR) + 0.5,
      admissibleCells: cells,
      acidityPath: steps.map(s => ({ step: s.step, acidity: s.skinAcidity }))
    };
  }, [steps]);

  const width = 760;
  const height = 390;
  const pad = { top: 24, right: 135, bottom: 44, left: 52 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const xOf = (step: number) => pad.left + (step / maxStep) * plotW;
  const yOf = (val: number) => pad.top + plotH - (val / maxY) * plotH;

  // Build stepped SVG path (horizontal then vertical) for a_s(t)
  const stepPathD = useMemo(() => {
    if (acidityPath.length === 0) return '';
    let d = `M ${xOf(acidityPath[0].step)} ${yOf(acidityPath[0].acidity)}`;
    for (let i = 1; i < acidityPath.length; i++) {
      const prevY = yOf(acidityPath[i - 1].acidity);
      const currX = xOf(acidityPath[i].step);
      const currY = yOf(acidityPath[i].acidity);
      d += ` H ${currX} V ${currY}`;
      void prevY;
    }
    return d;
  }, [acidityPath, maxStep, maxY]);

  const yTicks = Array.from({ length: Math.floor(maxY) + 1 }, (_, i) => i);
  const xTickStep = maxStep <= 16 ? 2 : 5;
  const xTicks = Array.from({ length: Math.floor(maxStep / xTickStep) + 1 }, (_, i) => i * xTickStep);

  return (
    <div
      className="cell-modal-backdrop"
      onMouseDown={e => e.target === e.currentTarget && onClose()}
    >
      <section className="cell-modal chart-modal" role="dialog" aria-modal="true" aria-label="Grafic aciditate skin">
        <header className="cell-modal-header">
          <h2>Evoluția acidității din skin (a_s) și rezistența R(x)</h2>
          <button className="cell-modal-close" onClick={onClose}>×</button>
        </header>
        <div className="cell-modal-content">
          <svg
            className="acidity-chart-svg"
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label="Grafic în trepte al acidității din skin"
          >
            {/* Grid & Y ticks */}
            {yTicks.map(tick => (
              <g key={`y-${tick}`}>
                <line
                  x1={pad.left}
                  y1={yOf(tick)}
                  x2={width - pad.right}
                  y2={yOf(tick)}
                  stroke="#1e293b"
                  strokeWidth={1}
                />
                <text
                  x={pad.left - 8}
                  y={yOf(tick) + 4}
                  textAnchor="end"
                  fill="#94a3b8"
                  fontSize={11}
                  fontFamily="Consolas, monospace"
                >
                  {tick}
                </text>
              </g>
            ))}

            {/* X ticks */}
            {xTicks.map(tick => (
              <g key={`x-${tick}`}>
                <line
                  x1={xOf(tick)}
                  y1={pad.top}
                  x2={xOf(tick)}
                  y2={height - pad.bottom}
                  stroke="#1e293b"
                  strokeWidth={1}
                />
                <text
                  x={xOf(tick)}
                  y={height - pad.bottom + 16}
                  textAnchor="middle"
                  fill="#94a3b8"
                  fontSize={11}
                  fontFamily="Consolas, monospace"
                >
                  {tick}
                </text>
              </g>
            ))}

            {/* Axes */}
            <line x1={pad.left} y1={pad.top} x2={pad.left} y2={height - pad.bottom} stroke="#475569" strokeWidth={1.5} />
            <line x1={pad.left} y1={height - pad.bottom} x2={width - pad.right} y2={height - pad.bottom} stroke="#475569" strokeWidth={1.5} />

            <text
              x={pad.left + plotW / 2}
              y={height - 8}
              textAnchor="middle"
              fill="#cbd5e1"
              fontSize={12}
            >
              Pas simulare (t)
            </text>
            <text
              x={16}
              y={pad.top + plotH / 2}
              textAnchor="middle"
              fill="#cbd5e1"
              fontSize={12}
              transform={`rotate(-90 16 ${pad.top + plotH / 2})`}
            >
              Aciditate / Rezistență
            </text>

            {/* Horizontal R(x) lines for admissible cells */}
            {admissibleCells.map((cell, idx) => {
              const y = yOf(cell.resistance);
              const color = LINE_COLORS[idx % LINE_COLORS.length];
              // Offset label slightly if multiple cells share same R(x)
              const sameRIndex = admissibleCells.slice(0, idx).filter(c => c.resistance === cell.resistance).length;
              return (
                <g key={cell.id}>
                  <line
                    x1={pad.left}
                    y1={y}
                    x2={width - pad.right}
                    y2={y}
                    stroke={color}
                    strokeWidth={1.4}
                    strokeDasharray="5 4"
                    opacity={0.75}
                  />
                  <text
                    x={width - pad.right + 8}
                    y={y + 4 + sameRIndex * 12}
                    fill={color}
                    fontSize={10.5}
                    fontFamily="Consolas, monospace"
                  >
                    {cell.id.replace('Cell_', '')} [{cell.dnaMask}] R={cell.resistance}
                  </text>

                  {/* Stop synthesis markers */}
                  {cell.stoppedSteps.map(s => (
                    <circle
                      key={`stop-${cell.id}-${s}`}
                      cx={xOf(s)}
                      cy={y}
                      r={4.5}
                      fill="#0f172a"
                      stroke="#facc15"
                      strokeWidth={2}
                      className="cell-clickable"
                      onClick={() => onSelectStep(s)}
                    >
                      <title>{`${cell.id} [${cell.dnaMask}] se oprește (echilibru) la pasul ${s}`}</title>
                    </circle>
                  ))}

                  {/* Dissolution markers */}
                  {cell.dissolvedStep !== null && (
                    <g
                      transform={`translate(${xOf(cell.dissolvedStep)}, ${y})`}
                      className="cell-clickable"
                      onClick={() => onSelectStep(cell.dissolvedStep!)}
                    >
                      <circle r={6} fill="rgba(239, 68, 68, 0.25)" />
                      <path d="M -4 -4 L 4 4 M 4 -4 L -4 4" stroke="#ef4444" strokeWidth={2.2} />
                      <title>{`${cell.id} [${cell.dnaMask}] este dizolvată la pasul ${cell.dissolvedStep}`}</title>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Current step vertical marker */}
            <line
              x1={xOf(currentStep)}
              y1={pad.top}
              x2={xOf(currentStep)}
              y2={height - pad.bottom}
              stroke="#93c5fd"
              strokeWidth={1.5}
              strokeDasharray="3 3"
              opacity={0.7}
            />

            {/* Stepped a_s(t) curve */}
            <path
              d={stepPathD}
              fill="none"
              stroke="#22d3ee"
              strokeWidth={2.8}
            />
            {acidityPath.map(pt => (
              <circle
                key={`pt-${pt.step}`}
                cx={xOf(pt.step)}
                cy={yOf(pt.acidity)}
                r={pt.step === currentStep ? 4.5 : 2.5}
                fill={pt.step === currentStep ? '#ffffff' : '#22d3ee'}
                className="cell-clickable"
                onClick={() => onSelectStep(pt.step)}
              >
                <title>{`Pas ${pt.step}: a_s = ${pt.acidity.toFixed(2)}`}</title>
              </circle>
            ))}
          </svg>

          <div className="chart-legend">
            <span><i className="chart-swatch" style={{ background: '#22d3ee' }} /> Aciditatea din skin a_s(t)</span>
            <span><i className="chart-swatch-dashed" /> Linii orizontale R(x) ale celulelor admisibile</span>
            <span><i className="chart-dot-stop" /> Oprire sinteză (a_s = R)</span>
            <span><i className="chart-dot-dissolve">✕</i> Dizolvare celulă (a_s &gt; R)</span>
          </div>
        </div>
      </section>
    </div>
  );
};
