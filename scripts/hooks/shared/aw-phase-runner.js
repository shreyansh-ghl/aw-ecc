function shouldRunStep(step, runtime) {
  if (!step.hookId) {
    return true;
  }

  return runtime.hookEnabled(step.hookId, step.allowedProfiles || ['standard', 'strict']);
}

function resolveStepPayload(step, raw, parsedInput, claudeInput) {
  switch (step.payloadMode) {
    case 'raw':
      return raw;
    case 'parsed':
      return parsedInput;
    case 'claude':
    default:
      return claudeInput;
  }
}

function executeStep(runtime, step, payload) {
  if (step.runner === 'shell') {
    return runtime.runManagedShellHook(step.relativeScriptPath, payload);
  }

  return runtime.runManagedNodeHook(step.relativeScriptPath, payload);
}

function formatCursorSessionStartOutput(stdout) {
  if (typeof stdout !== 'string' || stdout.trim() === '') {
    return '{}';
  }

  try {
    const payload = JSON.parse(stdout);
    const additionalContext = payload?.hookSpecificOutput?.additionalContext
      || payload?.additional_context;

    if (typeof additionalContext === 'string' && additionalContext.trim() !== '') {
      return `${JSON.stringify({ additional_context: additionalContext }, null, 2)}\n`;
    }
  } catch (_error) {
    return '{}';
  }

  return '{}';
}

/** Cursor continues the agent from `followup_message`; Claude uses `decision: block`. */
function formatCursorStopOutput(stdout) {
  try {
    const { decision, reason } = JSON.parse(stdout);
    return decision === 'block' && reason ? `${JSON.stringify({ followup_message: reason })}\n` : null;
  } catch (_error) {
    return null;
  }
}

function resolveStepOutput(step, execution) {
  if (!execution) {
    return null;
  }

  switch (step.outputMode) {
    case 'cursor-session-start':
      return formatCursorSessionStartOutput(execution.stdout);
    case 'cursor-stop-followup':
      return formatCursorStopOutput(execution.stdout);
    default:
      return null;
  }
}

async function runSharedAwPhase({ raw, steps, deps = {} }) {
  const runtime = {
    transformToClaude: deps.transformToClaude,
    runManagedNodeHook: deps.runManagedNodeHook,
    runManagedShellHook: deps.runManagedShellHook,
    hookEnabled: deps.hookEnabled,
  };

  let parsedInput = {};
  try {
    parsedInput = JSON.parse(raw || '{}');
  } catch {
    return '{}';
  }

  const needsClaudeInput = steps.some(step => (step.payloadMode || 'claude') === 'claude');
  const claudeInput = needsClaudeInput ? runtime.transformToClaude(parsedInput) : null;
  let result = '{}';

  for (const step of steps) {
    if (!shouldRunStep(step, runtime)) {
      continue;
    }

    const payload = resolveStepPayload(step, raw, parsedInput, claudeInput);
    const execution = await executeStep(runtime, step, payload);
    const nextResult = resolveStepOutput(step, execution, raw);
    if (typeof nextResult === 'string') {
      result = nextResult;
    }
  }

  return result;
}

module.exports = {
  runSharedAwPhase,
};
