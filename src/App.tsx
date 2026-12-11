import './app.css';
import { useEffect, useMemo, useState } from 'react';
import { createInstance, Membrane } from './model/Membrane';
import { BindingReference } from './model/SimObject';
import { Token } from './model/Token';
import { createEnzyme } from './simulation/counterEnzyme';
import {
  ARTICLE_KNAPSACK_CONFIG,
  DEFAULT_KNAPSACK_CONFIG,
  generateSimulationTimeline,
  KnapsackConfig
} from './simulation/knapsackSimulation';
import { MembraneSvgVisualizer } from './components/MembraneSvgVisualizer';
import { StepScrubber } from './components/StepScrubber';
import { AcidityChartModal } from './components/AcidityChartModal';

function App() {
  if (window.location.pathname.replace(/\/$/, '') === '/sandbox') {
    return <SandboxPage />;
  }

  return <MembraneApp />;
}

function MembraneApp() {
  const [config, setConfig] = useState<KnapsackConfig>(DEFAULT_KNAPSACK_CONFIG);
  const timeline = useMemo(() => generateSimulationTimeline(config), [config]);
  const [step, setStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedCellId, setSelectedCellId] = useState<string | null>(null);
  const [showLegend, setShowLegend] = useState(true);
  const [showConfig, setShowConfig] = useState(false);
  const [showJsonModal, setShowJsonModal] = useState(false);
  const [showChartModal, setShowChartModal] = useState(false);

  const maxStep = timeline.steps.length - 1;
  const clampedStep = Math.max(0, Math.min(maxStep, step));
  const snapshot = timeline.steps[clampedStep];

  useEffect(() => {
    if (!isPlaying) return;
    if (clampedStep >= maxStep) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setStep(prev => {
        if (prev >= maxStep) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 650);
    return () => window.clearInterval(timer);
  }, [isPlaying, clampedStep, maxStep]);

  const handleStepChange = (next: number) => {
    setIsPlaying(false);
    setStep(Math.max(0, Math.min(maxStep, next)));
  };

  const handleRerollBrownian = () => {
    setIsPlaying(false);
    setStep(0);
    setSelectedCellId(null);
    setConfig(prev => ({ ...prev, seed: (prev.seed * 1664525 + 1013904223) >>> 0 }));
  };

  const applyPreset = (preset: KnapsackConfig) => {
    setIsPlaying(false);
    setStep(0);
    setSelectedCellId(null);
    setConfig({ ...preset, seed: config.seed });
  };

  const updateItemField = (index: number, field: 'weight' | 'value', rawValue: number) => {
    const safeValue = Math.max(1, Math.min(12, Math.round(rawValue || 1)));
    setIsPlaying(false);
    setConfig(prev => ({
      ...prev,
      items: prev.items.map((item, i) => (i === index ? { ...item, [field]: safeValue } : item))
    }));
  };

  const topWinner = snapshot.stats.winningCombos[0];

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-brand">
          <h1>Sistem Membranar · Rucsac 0/1</h1>
          <span className="header-sub">
            Max W = {config.maxWeight} · {config.items.map(i => `${i.label}(w=${i.weight},v=${i.value})`).join(' · ')}
          </span>
        </div>

        <div className="header-stats">
          <span className="stat-pill">Celule vii: <b>{snapshot.stats.activeCells}</b></span>
          <span className="stat-pill">Diviziune: <b>{snapshot.stats.dividingCells}</b></span>
          <span className="stat-pill">Evaluare: <b>{snapshot.stats.evaluatingCells}</b></span>
          <span className="stat-pill stat-danger">Apoptoză: <b>{snapshot.stats.apoptosisEvents}</b></span>
          <span className="stat-pill stat-compound">
            PC_val: <b>{snapshot.stats.activeCompounds}</b>
            {snapshot.stats.destabilizedCompounds > 0 && ` (-${snapshot.stats.destabilizedCompounds})`}
          </span>
          {snapshot.skinAcidity > 0 && (
            <span className="stat-pill">
              Aciditate skin: <b>{snapshot.skinAcidity.toFixed(2)}</b>
            </span>
          )}
          {topWinner && (
            <span className="stat-pill stat-winner">
              Dominant: <b>{topWinner.comboLabel}</b> (V={topWinner.value}, Rez={topWinner.chemicalResistance})
            </span>
          )}
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="header-btn"
            onClick={handleRerollBrownian}
            title="Generează o nouă ordine browniană"
          >
            Seed nou
          </button>
          <button
            type="button"
            className={`header-btn${showConfig ? ' is-active' : ''}`}
            onClick={() => setShowConfig(v => !v)}
          >
            Parametri
          </button>
          <button
            type="button"
            className={`header-btn${showLegend ? ' is-active' : ''}`}
            onClick={() => setShowLegend(v => !v)}
          >
            Legendă
          </button>
          <button
            type="button"
            className="header-btn"
            onClick={() => setShowChartModal(true)}
          >
            Grafic a_s
          </button>
          <button
            type="button"
            className="header-btn"
            onClick={() => setShowJsonModal(true)}
          >
            JSON
          </button>
        </div>
      </header>

      <main className="app-main">
        <MembraneSvgVisualizer
          snapshot={snapshot}
          config={config}
          selectedCellId={selectedCellId}
          onSelectCell={setSelectedCellId}
        />

        {/* Compact floating legend */}
        {showLegend && (
          <aside className="floating-legend" aria-label="Legendă obiecte">
            <div className="legend-section-title">Membrane / Celule</div>
            <div className="legend-row"><span className="dot dot-ring" style={{ borderColor: '#38bdf8' }} /> Diviziune</div>
            <div className="legend-row"><span className="dot dot-ring" style={{ borderColor: '#facc15' }} /> T_eval / Dizolvare</div>
            <div className="legend-row"><span className="dot dot-ring" style={{ borderColor: '#fb923c' }} /> Filtrare greutate</div>
            <div className="legend-row"><span className="dot dot-ring" style={{ borderColor: '#ef4444' }} /> Apoptoză</div>
            <div className="legend-row"><span className="dot dot-ring" style={{ borderColor: '#34d399' }} /> Evaluare valoare</div>

            <div className="legend-section-title">Enzime &amp; Compuși (mari)</div>
            <div className="legend-row"><span className="dot dot-lg" style={{ background: '#06b6d4' }} /> E_div_count</div>
            <div className="legend-row"><span className="dot dot-lg" style={{ background: '#f59e0b' }} /> E_weight_count</div>
            <div className="legend-row"><span className="dot dot-lg" style={{ background: '#ec4899' }} /> E_val_factory</div>
            <div className="legend-row"><span className="dot dot-lg" style={{ background: '#14b8a6', border: '1px solid #f8fafc' }} /> Senzor aciditate</div>
            <div className="legend-row"><span className="dot dot-lg" style={{ background: '#10b981' }} /> PC_val</div>

            <div className="legend-section-title">Tokeni &amp; Ioni (mici)</div>
            <div className="legend-row"><span className="dot dot-sm" style={{ background: '#38bdf8' }} /> T_div_select (hook)</div>
            <div className="legend-row"><span className="dot dot-sm" style={{ background: '#34d399' }} /> T_div_count</div>
            <div className="legend-row"><span className="dot dot-sm" style={{ background: '#facc15' }} /> T_eval</div>
            <div className="legend-row"><span className="dot dot-sm" style={{ background: '#fb923c' }} /> T_weight</div>
            <div className="legend-row"><span className="dot dot-sm" style={{ background: '#f43f5e' }} /> T_ion (aciditate H⁺)</div>
            <div className="legend-row"><span className="dot dot-sm" style={{ background: '#a78bfa' }} /> T_DNA_&lt;obiect&gt;</div>
          </aside>
        )}

        {/* Optional Knapsack Config Popover */}
        {showConfig && (
          <aside className="config-popover" aria-label="Configurare rucsac">
            <div className="config-header">
              <strong>Parametri problemă</strong>
              <button className="cell-callout-close" onClick={() => setShowConfig(false)}>×</button>
            </div>
            <div className="config-presets">
              <button
                type="button"
                className="toolbar-btn"
                onClick={() => applyPreset(DEFAULT_KNAPSACK_CONFIG)}
              >
                Implicit (2/3, 3/2, 1/2)
              </button>
              <button
                type="button"
                className="toolbar-btn"
                onClick={() => applyPreset(ARTICLE_KNAPSACK_CONFIG)}
              >
                Articol (4/6, 3/5, 2/3)
              </button>
            </div>
            <div className="config-grid">
              <label>
                Greutate max (W)
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={config.maxWeight}
                  onChange={e =>
                    setConfig(prev => ({
                      ...prev,
                      maxWeight: Math.max(1, Math.min(15, Number(e.target.value) || 1))
                    }))
                  }
                />
              </label>
              <label>
                Limită pași
                <input
                  type="number"
                  min={20}
                  max={80}
                  value={config.maxSteps}
                  onChange={e =>
                    setConfig(prev => ({
                      ...prev,
                      maxSteps: Math.max(20, Math.min(80, Number(e.target.value) || 40))
                    }))
                  }
                />
              </label>
            </div>
            <div className="config-items">
              {config.items.map((item, idx) => (
                <div key={item.name} className="config-item-row">
                  <span>{item.label}</span>
                  <label>
                    w
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={item.weight}
                      onChange={e => updateItemField(idx, 'weight', Number(e.target.value))}
                    />
                  </label>
                  <label>
                    v
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={item.value}
                      onChange={e => updateItemField(idx, 'value', Number(e.target.value))}
                    />
                  </label>
                </div>
              ))}
            </div>
          </aside>
        )}

        {/* Global Step Scrubber Bar */}
        <div className="scrubber-dock">
          <StepScrubber
            step={clampedStep}
            maxStep={maxStep}
            isPlaying={isPlaying}
            onStepChange={handleStepChange}
            onTogglePlay={() => {
              if (clampedStep >= maxStep) setStep(0);
              setIsPlaying(p => !p);
            }}
            onReset={() => {
              setIsPlaying(false);
              setStep(0);
            }}
          />
        </div>
      </main>

      {/* Acidity & Resistance Step Chart Modal */}
      {showChartModal && (
        <AcidityChartModal
          steps={timeline.steps}
          currentStep={clampedStep}
          onSelectStep={handleStepChange}
          onClose={() => setShowChartModal(false)}
        />
      )}

      {/* Raw JSON Tree Inspector Modal */}
      {showJsonModal && (
        <div
          className="cell-modal-backdrop"
          onMouseDown={e => e.target === e.currentTarget && setShowJsonModal(false)}
        >
          <section className="cell-modal" role="dialog" aria-modal="true" aria-label="Snapshot JSON">
            <header className="cell-modal-header">
              <h2>Snapshot arbore membrane · Pas {snapshot.step}</h2>
              <button className="cell-modal-close" onClick={() => setShowJsonModal(false)}>×</button>
            </header>
            <div className="cell-modal-content">
              <pre className="json-raw-pre">{JSON.stringify(snapshot.tree, null, 2)}</pre>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function SandboxPage() {
  const [skin] = useState(() => {
    const skinObjects: Record<string, any> = {
      E_cell: createEnzyme([{ type: Token, name: 'cell', quantity: 1 }], 'E_cell'),
      T_cell_1: createInstance('T_cell_1', { bind_to: { type: 'E', name: 'cell' } })
    };
    return new Membrane('Cell_skin', skinObjects);
  });
  const [, setRenderVersion] = useState(0);

  function bindAllTokens() {
    const objects = Object.values(skin.objects);
    for (const object of objects) {
      if (object instanceof Token) object.findAndBind(objects);
    }
    setRenderVersion(version => version + 1);
  }

  return (
    <main className="sandbox-page">
      <button className="sandbox-bind-button" onClick={bindAllTokens}>Leagă toți tokenii</button>
      <pre>{formatDisplayEntries(skin.objects, 0).join('\n')}</pre>
    </main>
  );
}

function formatDisplayEntries(value: any, depth: number): string[] {
  if (!value || typeof value !== 'object') return [];
  const indent = '  '.repeat(depth);
  return Object.entries(value).filter(([key]) => key !== 'id').flatMap(([key, child], index) => {
    const spacing = depth === 0 && index > 0 ? [''] : [];
    if (child instanceof BindingReference) {
      return [...spacing, `${indent}${key}: ${child.toString()}`];
    }
    if (child && typeof child === 'object') {
      return [...spacing, `${indent}${key}:`, ...formatDisplayEntries(child, depth + 1)];
    }
    return [...spacing, `${indent}${key}: ${String(child)}`];
  });
}

export default App;
