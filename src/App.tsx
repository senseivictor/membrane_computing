import './app.css';
import { useState } from 'react';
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
  const [skin] = useState(() => {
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
    return new Membrane('Cell_skin', skinObjects);
  });
  const [, setBindingVersion] = useState(0);

  function bindMatchingObjects() {
    const objects = Object.values(skin.objects) as any[];
    for (const token of objects) {
      const target = token.bind_to && objects.find(object =>
        object.id.startsWith(`${token.bind_to.type}_`) &&
        object.id.slice(token.bind_to.type.length + 1) === token.bind_to.name
      );
      if (!target || !token.id.startsWith('T_')) continue;

      const site = Object.keys(target).filter(key => key.startsWith('binding_site_'))
        .sort((a, b) => Number(a.slice('binding_site_'.length)) - Number(b.slice('binding_site_'.length)))
        .find(key => target[key] === 'unbound');
      if (!site) continue;

      const hookNames = Object.keys(token).filter(key => key.startsWith('binding_hook_'))
        .sort((a, b) => Number(a.slice('binding_hook_'.length)) - Number(b.slice('binding_hook_'.length)));
      let hook = hookNames.find(key => token[key] === 'unbound');
      if (!hook) {
        let next = 1;
        while (`binding_hook_${next}` in token) next++;
        hook = `binding_hook_${next}`;
        token[hook] = 'unbound';
      }
      target[site] = new BindingReference(token, hook);
      token[hook] = new BindingReference(target, site);
    }
    setBindingVersion(version => version + 1);
  }

  return (
    <main className="sandbox-page">
      <button className="sandbox-bind-button" onClick={bindMatchingObjects}>Unește obiectele compatibile</button>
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
