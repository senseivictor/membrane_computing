import './app.css';
import JsonStepViewer from './components/JsonStepViewer';
import { createInstance, Membrane } from './model/Membrane';
import { BindingReference } from './model/SimObject';
import { createEnzyme } from './simulation/counterEnzyme';

function App() {
  if (window.location.pathname.replace(/\/$/, '') === '/sandbox') {
    return <SandboxPage />;
  }

  return <JsonStepViewer />;
}

function SandboxPage() {
  const skinObjects: Record<string, any> = {
    E_sandbox: createEnzyme(4, 'E_sandbox')
  };
  for (let index = 1; index <= 5; index++) {
    const id = `T_sandbox_${index}`;
    skinObjects[id] = createInstance(id, { bind_to: { type: 'E', name: 'sandbox' } });
  }
  for (let index = 1; index <= 4; index++) {
    const id = `T_nosandbox_${index}`;
    skinObjects[id] = createInstance(id, { bind_to: { type: 'E', name: 'nosandbox' } });
  }
  const skin = new Membrane('Cell_skin', skinObjects);
  return (
    <main className="sandbox-page">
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
