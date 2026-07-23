/**
 * Persistent last-N player actions with parameters.
 */

const ACTION_LOG_KEY = "diag_action_log_v1";
const MAX_ACTIONS = 20;

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/**
 * @param {{ onChange?: (actions: object[]) => void }} [opts]
 */
export function createActionLog(opts = {}) {
  /** @type {{ t: number, type: string, params: Record<string, unknown> }[]} */
  let actions = loadJson(ACTION_LOG_KEY, []);
  if (!Array.isArray(actions)) actions = [];
  actions = actions.slice(-MAX_ACTIONS);

  function save() {
    try {
      localStorage.setItem(ACTION_LOG_KEY, JSON.stringify(actions));
    } catch {
      /* ignore quota */
    }
  }

  function notify() {
    if (opts.onChange) opts.onChange(actions);
  }

  // Hydrate UI once
  notify();

  return {
    logAction(type, params = {}) {
      const entry = {
        t: Date.now(),
        type,
        params: { ...params },
      };
      actions.push(entry);
      if (actions.length > MAX_ACTIONS) {
        actions = actions.slice(-MAX_ACTIONS);
      }
      save();
      notify();
      return entry;
    },

    getActions() {
      return actions.slice();
    },

    clear() {
      actions = [];
      save();
      notify();
    },
  };
}
