import test from 'node:test';
import assert from 'node:assert/strict';
import {configureSession} from '../session-model.js';

function fixture(modern) {
  const calls = [];
  const current = {provider:'local', model:'old'};
  const select = value => calls.push(value);
  const agent = modern ? {model:{current:() => current, select}} : {};
  const resolveAgent = async id => {
    assert.equal(id, 'owned');
    return {agent};
  };
  const services = {
    desktopWorkbenchOwnership: {read:async () => ({
      sessionBindings:{owned:'gjz18342624299-arch/dsh-seo-geo-workbench'}
    })},
    modelController: modern ? {catalog:() => 'modern'} : undefined
  };
  const ctx = {
    get: name => services[name],
    llm: {resolveCallConfig:async value => value},
    sessionController: modern ? {resolveAgent} : {
      modelCatalog:() => 'legacy',
      agents:{resolveAgent, selectionFor:() => ({current}), selectForNextRequest:(_, value) => select(value)}
    }
  };
  return {ctx, calls, services};
}

for (const modern of [false,true]) {
  test('catalog and session selection on ' + (modern ? '0.16' : 'legacy') + ' host', async () => {
    const {ctx,calls} = fixture(modern);
    assert.equal(await configureSession(ctx,{catalog:true}), modern ? 'modern' : 'legacy');
    const result = await configureSession(ctx,{sessionId:'owned', reasoningEffort:'high'});
    assert.deepEqual(result,{provider:'local',model:'old',reasoningEffort:'high'});
    await configureSession(ctx,{sessionId:'owned',provider:'other',model:'new'});
    assert.deepEqual(calls,[result,{provider:'other',model:'new'}]);
  });
}

test('foreign sessions and unavailable ownership cannot change selection', async () => {
  const {ctx,calls,services} = fixture(true);
  await assert.rejects(configureSession(ctx,{sessionId:'foreign'}), /不属于/);
  delete services.desktopWorkbenchOwnership;
  await assert.rejects(configureSession(ctx,{sessionId:'owned'}), /会话归属/);
  assert.deepEqual(calls,[]);
});

test('a rejected catalog lookup is not retried via legacy API', async () => {
  const {ctx,services} = fixture(false);
  services.modelController = {catalog:async () => { throw Error('denied'); }};
  await assert.rejects(configureSession(ctx,{catalog:true}), /denied/);
});
