import ReactDOM from "react-dom/client";
import App from "./App";

import "@xterm/xterm/css/xterm.css";
import "./styles/tokens.css";
import "./styles/components.css";

// No StrictMode: it double-invokes effects in dev, which would spawn (and
// immediately kill) a second PTY per terminal.
ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(<App />);
