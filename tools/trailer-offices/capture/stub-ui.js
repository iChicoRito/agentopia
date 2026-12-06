// Stands in for the Tauri backend while the 03b app-UI footage is recorded: one office as the live office plus a
// fixed set of synthetic demo agents, events and sessions. Never shipped. Same method as the approved office
// screenshots; adds the Activity feed events and the History sessions the panels need.
(cfg) => {
  let nextId = 1;
  if (cfg.tourSeen) localStorage.setItem("myoffice.tourSeen", "1");
  const callbacks = {};
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } },
    transformCallback(cb) {
      const id = nextId++;
      callbacks[id] = cb;
      return id;
    },
    unregisterCallback(id) {
      delete callbacks[id];
    },
    convertFileSrc: (p) => p,
    async invoke(cmd, args) {
      switch (cmd) {
        case "get_settings":
          return { autostart: false, retentionDays: 30, notifyPermission: false, notifyError: false, notifyCompleted: false, layout: cfg.layout };
        case "save_settings":
          cfg.layout = args.settings.layout;
          return args.settings;
        case "read_office":
          if (args && cfg.offices[args.name] !== undefined) return cfg.offices[args.name];
          throw new Error(`no office ${args && args.name}`);
        case "save_office":
          cfg.offices[args.name] = args.text;
          return args.name;
        case "delete_office":
          delete cfg.offices[args.name];
          return null;
        case "rename_office":
          cfg.offices[args.to] = cfg.offices[args.from];
          delete cfg.offices[args.from];
          return null;
        case "list_offices":
          return Object.keys(cfg.offices);
        case "list_layouts":
          return [];
        case "get_snapshot":
          return { seq: 1, agents: cfg.agents, identities: [] };
        case "get_recent_events":
          return cfg.events;
        case "list_sessions":
          return args && args.workspace
            ? cfg.sessions.filter((s) => s.workspace === args.workspace)
            : cfg.sessions;
        case "get_monitor_status":
          return {
            configDirs: [], watchedRoots: cfg.roots ?? [], liveProcesses: cfg.agents.length,
            integrations: [], products: [], errors: [], startedAtMs: 0,
          };
        case "plugin:window|is_visible":
          return true;
        case "plugin:window|is_minimized":
          return false;
        case "plugin:event|listen":
          return nextId++;
        default:
          return null;
      }
    },
  };
}
