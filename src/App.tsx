import './app.css';
import { useState } from 'react';
import JsonStepViewer from './components/JsonStepViewer';
import { createInstance, Membrane } from './model/Membrane';
import { BindingReference } from './model/SimObject';
import { Token } from './model/Token';
import { createEnzyme } from './simulation/counterEnzyme';

function App() {
  if (window.location.pathname.replace(/\/$/, '') === '/sandbox') {
    return <SandboxPage />;
  }

  return <JsonStepViewer />;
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
