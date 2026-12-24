// Desktop 0.16 moved catalog lookup and model selection to separate services.
// Choose by capability, never retry a rejected operation through the older API.
export async function configureSession(ctx, request) {
  const sessions = ctx.sessionController;
  if (request.catalog) {
    const models = ctx.get('modelController');
    if (typeof models?.catalog === 'function') return models.catalog();
    if (typeof sessions.modelCatalog === 'function') return sessions.modelCatalog();
    throw Error('当前 DSH Desktop 不支持读取模型目录');
  }

  const ownership = ctx.get('desktopWorkbenchOwnership');
  if (!ownership) throw Error('请使用支持正式工作台会话归属的 DSH Desktop');
  const owned = await ownership.read();
  if (owned.sessionBindings[request.sessionId] !== 'gjz18342624299-arch/dsh-seo-geo-workbench') {
    throw Error('不能配置不属于此工作台的会话');
  }

  const resolver = typeof sessions.resolveAgent === 'function' ? sessions : sessions.agents;
  const { agent, error } = await resolver.resolveAgent(request.sessionId);
  if (error) throw error;
  const modern = typeof agent.model?.select === 'function' && typeof agent.model.current === 'function';
  const { provider, model, reasoningEffort } = request;
  const defaults = provider && model ? { provider, model }
    : modern ? agent.model.current() : sessions.agents.selectionFor(agent).current;
  const selected = await ctx.llm.resolveCallConfig({
    ...defaults, ...(reasoningEffort ? { reasoningEffort } : {})
  });
  const selection = {
    provider: selected.provider, model: selected.model,
    ...(selected.reasoningEffort ? { reasoningEffort: selected.reasoningEffort } : {})
  };
  if (modern) await agent.model.select(selection);
  else await sessions.agents.selectForNextRequest(agent, selection);
  return { ...selection, reasoningEffort: selected.reasoningEffort || 'default' };
}
