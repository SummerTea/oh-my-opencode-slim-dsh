import { test } from 'node:test';
import assert from 'node:assert/strict';

import { patchRoleTool } from '../npm-package/preset/role-wording.js';
import {
  patchedContext,
  ROLE_LABEL_SEPARATOR,
  ROLE_TABLE,
  roleIdFromLabel,
} from '../npm-package/preset/roles.js';
import { ROLE_IDS } from '../npm-package/preset/role-ids.js';

test('patchRoleTool appends role profile while preserving host wording, parameters, guidance, and output', () => {
  const parameters = {
    prompt: { description: 'host prompt desc' },
    provider: { type: 'string' },
    model: { type: 'string' },
  };
  const guidance = { section: 'tool:subagent', text: () => 'host guidance' };
  const output = { render: (_args, value) => [{ type: 'text', text: `mode=${value.kind}` }] };
  const tool = {
    name: 'subagent_explorer',
    description: 'Host native subagent description.',
    parameters,
    guidance,
    output,
  };

  const patched = patchRoleTool(tool, {
    toolName: 'subagent_explorer',
    description: ROLE_TABLE.explorer.description,
  });

  assert.equal(
    patched.description,
    `Host native subagent description. Role profile: ${ROLE_TABLE.explorer.description}`,
  );
  assert.equal(patched.parameters, parameters);
  assert.equal(patched.guidance, guidance);
  assert.equal(patched.output, output);

  // Calling again does not duplicate the role profile suffix
  assert.equal(
    patchRoleTool(patched, {
      toolName: 'subagent_explorer',
      description: ROLE_TABLE.explorer.description,
    }),
    patched,
  );

  // Empty base description falls back cleanly to the profile text
  const emptyBase = patchRoleTool(
    { name: 'subagent_explorer', description: '   ' },
    { toolName: 'subagent_explorer', description: 'Specialist.' },
  );
  assert.equal(emptyBase.description, 'Specialist.');

  // Empty profile or unmatched tool name leaves the tool object untouched
  assert.equal(
    patchRoleTool(tool, { toolName: 'subagent_explorer', description: '   ' }),
    tool,
  );
  const other = { name: 'subagent_oracle', description: 'keep' };
  assert.equal(
    patchRoleTool(other, { toolName: 'subagent_explorer', description: 'ignore' }),
    other,
  );
});

test('patchedContext intercepts matching tool registration, prefixes labels, and leaves systemPrompt untouched', async () => {
  for (const roleId of ROLE_IDS) {
    assert.equal(roleIdFromLabel(`${roleId}${ROLE_LABEL_SEPARATOR}probe`), roleId);
  }
  assert.equal(roleIdFromLabel(`librarian${ROLE_LABEL_SEPARATOR}probe`), undefined);

  const registered = [];
  let executedArgs;
  const fakeRuntime = {
    register(def) {
      registered.push(def);
      return def;
    },
  };
  const fakePrompt = { section() {} };
  const fakeCtx = {
    tools: fakeRuntime,
    systemPrompt: fakePrompt,
    get(key) {
      if (key === 'tools') return fakeRuntime;
      if (key === 'systemPrompt') return fakePrompt;
      return undefined;
    },
  };

  const seen = { patched: false };
  const wrapped = patchedContext(fakeCtx, seen, {
    roleId: 'fast-generic',
    toolName: 'subagent_fast_generic',
    description: ROLE_TABLE['fast-generic'].description,
  });

  assert.equal(wrapped.systemPrompt, fakePrompt);
  assert.equal(wrapped.get('systemPrompt'), fakePrompt);

  wrapped.tools.register({
    name: 'unrelated_tool',
    description: 'unchanged',
    execute() {},
  });
  wrapped.tools.register({
    name: 'subagent_fast_generic',
    description: 'stock host description',
    parameters: { prompt: {} },
    execute(args) {
      executedArgs = args;
      return 'ok';
    },
  });

  assert.equal(seen.patched, true);
  assert.equal(registered[0].description, 'unchanged');
  assert.equal(
    registered[1].description,
    `stock host description Role profile: ${ROLE_TABLE['fast-generic'].description}`,
  );

  await registered[1].execute({ description: 'check git status', prompt: 'run' }, {});
  assert.equal(executedArgs.description, `fast-generic${ROLE_LABEL_SEPARATOR}check git status`);
});
